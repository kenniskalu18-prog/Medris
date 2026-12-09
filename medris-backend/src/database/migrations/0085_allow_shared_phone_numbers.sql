-- Migration:  0085_allow_shared_phone_numbers
-- Why:        Saving a phone number that another account already uses fails with
--             'duplicate key value violates unique constraint "users_phone_key"'. Levromart wants the same number to be usable
--             on more than one account (family, friends, a shop and its owner, people who changed accounts).
-- Changes:    removes the one-account-per-number rule (the partial unique index users_phone_key from 0066) and keeps a normal,
--             non-unique index so lookups by phone stay fast.
-- Check first (engineer): anything that finds ONE account by phone number must now cope with several matches.
--             Known places: points.repository.ts (lookup by phone digits) and users.repository.ts (lookup by email or phone);
--             referrals.repository.ts treats "same phone as the shop owner" as a self-referral signal (still works, but a shared
--             number can now also be a harmless family member). Phone SIGN-IN uses the hidden email alias, not this column.
-- Applying:   run once by the engineer on production after review. Safe to re-run.
--             Rollback: create unique index users_phone_key on public.users (phone) where not is_business_account;
--             (only possible while no two ordinary accounts share a number).

drop index if exists public.users_phone_key;
alter table public.users drop constraint if exists users_phone_key;
create index if not exists users_phone_idx on public.users (phone);
