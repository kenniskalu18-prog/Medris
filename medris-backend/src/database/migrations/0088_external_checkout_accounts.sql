-- Migration:  0088_external_checkout_accounts
-- Why:        Levromart's checkout can take payments for another app (Xenia Sprint) and send the money straight to that
--             app's own Paystack sub-account (ACCT_...). The super admin adds or changes that sub-account code in the
--             admin console instead of it being hidden in a server setting.
-- Changes:    public.external_checkout_accounts (one row per app: app_key, a label, the sub-account code, on/off).
--             Admins can read it; only the backend (service role) writes it, and only for a super admin.
--             A sub-account code is a public-style identifier, not a secret: no key or password is stored here.
-- Applying:   run once by the engineer on production after review. Safe to re-run. Rollback: drop table public.external_checkout_accounts;

create table if not exists public.external_checkout_accounts (
  app_key         text primary key check (app_key ~ '^[a-z][a-z0-9_]{1,39}$'),
  label           text not null check (char_length(btrim(label)) between 1 and 80),
  subaccount_code text not null check (subaccount_code ~ '^ACCT_[A-Za-z0-9]{6,40}$'),
  active          boolean not null default true,
  set_by          uuid references public.users (id) on delete set null,
  changed_at      timestamptz not null default now()
);

alter table public.external_checkout_accounts enable row level security;

drop policy if exists external_checkout_accounts_select on public.external_checkout_accounts;
create policy external_checkout_accounts_select on public.external_checkout_accounts for select to authenticated using ((select public.is_admin()));

revoke all on public.external_checkout_accounts from anon;
revoke insert, update, delete on public.external_checkout_accounts from authenticated;
grant select on public.external_checkout_accounts to authenticated;
grant all on public.external_checkout_accounts to service_role;
