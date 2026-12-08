-- Migration:  0083_phone_numbers_can_be_shared
-- Why:        People use the same phone / WhatsApp number on more than one Levromart account (their own shop, a friend's shop,
--             a second business, Instagram or WhatsApp shops). Until now users_phone_key refused a second account with a number
--             that was already saved ("duplicate key value violates unique constraint"). The founder wants no limit.
-- Changes:    removes the uniqueness rule on public.users.phone (migration 0066 had already exempted "Add business" accounts)
--             and keeps a plain, non-unique index so looking a number up stays fast.
--             The private sign-in address of a phone-only account (p<digits>@accounts.levromart.app) is NOT affected: it lives in
--             Supabase Auth and stays unique, so only one phone-only account per number can sign in with that number; any other
--             account that uses the same number signs in with its email.
-- Applying:   run once by the engineer on production after review. Safe to re-run.
--             Rollback: drop index users_phone_idx and create the unique index again - only possible while no two ordinary
--             accounts share a number (create unique index users_phone_key on public.users (phone) where not is_business_account).

alter table public.users drop constraint if exists users_phone_key;
drop index if exists public.users_phone_key;
create index if not exists users_phone_idx on public.users (phone);
