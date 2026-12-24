-- Migration:  0084_rewards_progress
-- Why:        Lets a buyer see their real coupon progress and have a coupon switch on when every task is done.
--             Nothing here moves money: spending a coupon at payment is a separate, reviewed change.
-- Changes:    public.reward_settings (one row: which shop account is "Levromart", the one buyers follow),
--             public.rewards_sync() (for the signed-in buyer: checks each task from real data, activates a coupon
--             for reward_coupons.valid_days when the follow gate and all its tasks are done, marks old ones expired,
--             and returns everything the Rewards page shows).
--             Tasks are checked in the database, so the app cannot fake them:
--               follow = follows the Levromart shop; first_order = has a non-cancelled order; review = has left a review;
--               fund_wallet = has topped up their wallet; set_wallet_pin = has a wallet PIN.
--               (invite_friends is not checkable yet and never counts as done, so the admin screen does not offer it.)
-- Applying:   run once by the engineer on production after 0083 and review. Safe to re-run.
--             Rollback: drop function public.rewards_sync(); drop table public.reward_settings.

create table if not exists public.reward_settings (
  id integer primary key default 1 check (id = 1),
  levromart_vendor_id uuid references public.vendors(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.reward_settings (id) values (1) on conflict do nothing;
-- The founder confirmed Levromart has its own shop account in the app. Link it automatically when exactly one shop is
-- named like Levromart (it can still be changed in the admin Rewards screen). Nothing is linked if there are none or several.
update public.reward_settings set levromart_vendor_id = (select v.id from public.vendors v where lower(v.business_name) ~ '^levro?mart|^lever?mart|^levelmat' limit 1)
 where id = 1 and levromart_vendor_id is null
   and (select count(*) from public.vendors v where lower(v.business_name) ~ '^levro?mart|^lever?mart|^levelmat') = 1;
alter table public.reward_settings enable row level security;
drop policy if exists reward_settings_read on public.reward_settings;
create policy reward_settings_read on public.reward_settings for select to authenticated using (true);
drop policy if exists reward_settings_admin_write on public.reward_settings;
create policy reward_settings_admin_write on public.reward_settings for all to authenticated
  using (exists (select 1 from public.users u where u.id = auth.uid() and u.is_super_admin))
  with check (exists (select 1 from public.users u where u.id = auth.uid() and u.is_super_admin));

create or replace function public.rewards_sync() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  lv uuid;
  followed boolean := false;
  c record; t record; uc record; p record;
  ok boolean; done int; total int;
  tasks jsonb; out_list jsonb := '[]'::jsonb; st text; exp timestamptz;
begin
  if uid is null then raise exception 'Please sign in first.'; end if;
  select levromart_vendor_id into lv from public.reward_settings where id = 1;
  if lv is not null then
    followed := exists (select 1 from public.vendor_follows f where f.follower_id = uid and f.vendor_id = lv);
  end if;

  for c in select * from public.reward_coupons where active order by created_at loop
    tasks := '[]'::jsonb; done := 0; total := 0;
    for t in select * from public.reward_coupon_tasks where coupon_id = c.id order by position loop
      total := total + 1;
      ok := case t.kind
        when 'follow' then followed
        when 'first_order' then exists (select 1 from public.orders o where o.buyer_id = uid and o.status <> 'cancelled')
        when 'review' then exists (select 1 from public.reviews r where r.buyer_id = uid)
        when 'fund_wallet' then exists (select 1 from public.wallet_entries w where w.user_id = uid and w.kind = 'topup')
        when 'set_wallet_pin' then exists (select 1 from public.wallet_pins w where w.user_id = uid)
        else false end;
      if ok then done := done + 1; end if;
      tasks := tasks || jsonb_build_array(jsonb_build_object('kind', t.kind, 'target', t.target, 'done', ok));
    end loop;

    select * into uc from public.user_coupons where user_id = uid and coupon_id = c.id;
    if uc.id is null and followed and done = total then
      insert into public.user_coupons (user_id, coupon_id, status, activated_at, expires_at)
        values (uid, c.id, 'active', now(), now() + make_interval(days => c.valid_days))
        on conflict (user_id, coupon_id) do nothing;
      select * into uc from public.user_coupons where user_id = uid and coupon_id = c.id;
    end if;
    if uc.id is not null and uc.status = 'active' and uc.expires_at is not null and uc.expires_at < now() then
      update public.user_coupons set status = 'expired' where id = uc.id;
      uc.status := 'expired';
    end if;

    select id, name, sale_price into p from public.products where id = c.product_id;
    st := coalesce(uc.status, 'earning'); exp := uc.expires_at;
    out_list := out_list || jsonb_build_array(jsonb_build_object(
      'id', c.id, 'name', c.name, 'value_naira', c.value_naira, 'valid_days', c.valid_days,
      'status', st, 'expires_at', exp, 'done', done, 'total', total, 'tasks', tasks,
      'product', case when p.id is null then null else jsonb_build_object('id', p.id, 'name', p.name, 'price', p.sale_price) end));
  end loop;

  return jsonb_build_object('following', followed, 'levromart_vendor_id', lv, 'coupons', out_list);
end $$;
revoke all on function public.rewards_sync() from public;
grant execute on function public.rewards_sync() to authenticated;
