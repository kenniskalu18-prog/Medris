-- Migration:  0087_coupon_spending
-- Why:        A buyer can spend an active Levromart coupon when paying a Levromart-shop order from the wallet. The buyer's
--             wallet is charged less; the shop still receives the full price; Levromart pays the difference.
-- Changes:    user_coupons            + discount_naira (what the coupon took off the order it was used on)
--             platform_wallet_entries new kind 'coupon_discount' (a negative line: Levromart's cost of the discount)
-- Needs:      0083 and 0084 (rewards tables) applied first.
-- Applying:   run once by the engineer on production after review. Safe to re-run.
--             Rollback: delete from public.platform_wallet_entries where kind = 'coupon_discount';
--             alter table public.user_coupons drop column if exists discount_naira;
--             then put the kind check back without 'coupon_discount'.

alter table public.user_coupons add column if not exists discount_naira numeric(12, 2);

alter table public.platform_wallet_entries drop constraint if exists platform_wallet_entries_kind_check;
alter table public.platform_wallet_entries add constraint platform_wallet_entries_kind_check
  check (kind in ('commission', 'commission_reversed', 'withdrawal', 'withdrawal_return', 'listing_fee', 'transaction_fee', 'transaction_fee_return', 'coupon_discount'));
