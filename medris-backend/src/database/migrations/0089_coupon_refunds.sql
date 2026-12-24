-- Migration:  0089_coupon_refunds
-- Why:        An order paid from the wallet with a Levromart coupon records the full price as paid, but the buyer's wallet was
--             charged less. A cancelled order was refunded from the full price, so the buyer got back more than they paid.
-- Changes:    platform_wallet_entries          new kind 'coupon_return': the coupon's part of a refunded order goes back into
--                                              Levromart's own wallet (the shop is not paid for that order).
--             public.queue_paystack_refunds()  the buyer gets back their share of what was paid minus commission, in proportion
--                                              to what their wallet was charged (97% of it at 3% commission); the coupon's share
--                                              is returned to Levromart, once per payment, unless the shop's payout already left.
--             Payments without a coupon are refunded exactly as before.
-- Needs:      0087 (coupon spending). Apply right after it, BEFORE anybody can use a coupon.
-- Applying:   run once by the engineer on production after review. Safe to re-run.
-- Roll back:  restore queue_paystack_refunds() from 0039; delete from public.platform_wallet_entries where kind = 'coupon_return';
--             then put the kind check back without 'coupon_return'.

alter table public.platform_wallet_entries drop constraint if exists platform_wallet_entries_kind_check;
alter table public.platform_wallet_entries add constraint platform_wallet_entries_kind_check
  check (kind in ('commission', 'commission_reversed', 'withdrawal', 'withdrawal_return', 'listing_fee', 'transaction_fee', 'transaction_fee_return', 'coupon_discount', 'coupon_return'));

-- The same sums as PaystackRefundsRepository.paidPayments() in the backend: change them together.
create or replace function public.queue_paystack_refunds() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_buyer bigint;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    for r in
      select p.provider_reference as reference, round(p.amount * 100)::bigint as paid,
             round(p.amount * 100)::bigint
               - round(coalesce((select sum(c.amount) from public.commission_charges c where c.payment_id = p.id and c.status = 'paid'), 0) * 100)::bigint as net,
             coalesce((select -sum(e.amount_kobo) from public.platform_wallet_entries e
                        where e.kind = 'coupon_discount' and e.reference = 'coupon:' || p.provider_reference), 0)::bigint as coupon
        from public.payments p
        join public.paystack_transactions t on t.reference = p.provider_reference and t.status = 'success'
       where p.order_id = new.id and p.status = 'paid' and p.method = 'card' and p.provider_reference like 'lvm\_ord\_%'
         and p.amount > 0
       order by p.created_at, p.id
    loop
      continue when r.net <= 0;
      v_buyer := round(r.net::numeric * (r.paid - r.coupon) / r.paid)::bigint;

      if v_buyer > 0 and not exists (select 1 from public.paystack_refunds x
                                      where x.order_id = new.id and x.transaction_reference = r.reference and x.status <> 'failed') then
        insert into public.paystack_refunds (transaction_reference, order_id, attempt, amount_kobo, reason, source)
        values (r.reference, new.id, coalesce((select max(x.attempt) from public.paystack_refunds x where x.order_id = new.id), 0) + 1,
                v_buyer, 'Order cancelled', 'cancellation')
        on conflict (order_id, attempt) do nothing;
      end if;

      if r.net > v_buyer and not exists (select 1 from public.vendor_payouts vp
                                          where vp.order_id = new.id and vp.status in ('processing', 'success', 'paid_manually', 'to_wallet')) then
        insert into public.platform_wallet_entries (kind, amount_kobo, reference, note, vendor_id, order_id)
        values ('coupon_return', r.net - v_buyer, 'coupon_return:' || r.reference, 'Coupon on a refunded order', new.vendor_id, new.id)
        on conflict do nothing;
      end if;
    end loop;
  end if;
  return new;
end $$;
