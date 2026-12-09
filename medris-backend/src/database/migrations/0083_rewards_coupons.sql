-- Migration:  0083_rewards_coupons
-- Why:        Levromart (and only Levromart) creates coupons that buyers earn by finishing tasks, then spend on a Levromart
--             product when paying from their wallet. This adds the tables behind the admin "Rewards" screen.
-- Changes:    public.reward_coupons (the coupon types an admin creates), public.reward_coupon_tasks (what a buyer must do),
--             public.user_coupons (who earned which coupon, its state and expiry).
--             Only super admins can create or change coupon types and tasks (RLS). Buyers can read active coupon types and
--             only their own earned coupons. Buyers can NOT insert or change user_coupons: earning, activating and spending
--             a coupon will be done by server functions in a later migration (money is involved, so it is reviewed separately).
-- Applying:   run once by the engineer on production after review. Safe to re-run.
--             Rollback: drop table public.user_coupons, public.reward_coupon_tasks, public.reward_coupons.

create table if not exists public.reward_coupons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  value_naira numeric(12, 2) not null check (value_naira > 0 and value_naira <= 1000000),
  product_id uuid references public.products(id) on delete set null,   -- the Levromart product it works on
  valid_days integer not null default 14 check (valid_days between 1 and 365),
  active boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.reward_coupon_tasks (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.reward_coupons(id) on delete cascade,
  kind text not null check (kind in ('follow', 'first_order', 'review', 'invite_friends', 'fund_wallet', 'set_wallet_pin')),
  target integer not null default 1 check (target between 1 and 50),
  position integer not null default 0,
  unique (coupon_id, kind)
);
create index if not exists reward_coupon_tasks_coupon_idx on public.reward_coupon_tasks (coupon_id, position);

create table if not exists public.user_coupons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  coupon_id uuid not null references public.reward_coupons(id) on delete cascade,
  status text not null default 'earning' check (status in ('earning', 'active', 'used', 'expired')),
  progress jsonb not null default '{}'::jsonb,
  activated_at timestamptz,
  expires_at timestamptz,
  used_order_id uuid references public.orders(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, coupon_id)
);
create index if not exists user_coupons_user_idx on public.user_coupons (user_id, status);

alter table public.reward_coupons enable row level security;
alter table public.reward_coupon_tasks enable row level security;
alter table public.user_coupons enable row level security;

drop policy if exists reward_coupons_read on public.reward_coupons;
create policy reward_coupons_read on public.reward_coupons for select to authenticated
  using (active or exists (select 1 from public.users u where u.id = auth.uid() and u.is_super_admin));
drop policy if exists reward_coupons_admin_write on public.reward_coupons;
create policy reward_coupons_admin_write on public.reward_coupons for all to authenticated
  using (exists (select 1 from public.users u where u.id = auth.uid() and u.is_super_admin))
  with check (exists (select 1 from public.users u where u.id = auth.uid() and u.is_super_admin));

drop policy if exists reward_coupon_tasks_read on public.reward_coupon_tasks;
create policy reward_coupon_tasks_read on public.reward_coupon_tasks for select to authenticated using (true);
drop policy if exists reward_coupon_tasks_admin_write on public.reward_coupon_tasks;
create policy reward_coupon_tasks_admin_write on public.reward_coupon_tasks for all to authenticated
  using (exists (select 1 from public.users u where u.id = auth.uid() and u.is_super_admin))
  with check (exists (select 1 from public.users u where u.id = auth.uid() and u.is_super_admin));

drop policy if exists user_coupons_read on public.user_coupons;
create policy user_coupons_read on public.user_coupons for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.users u where u.id = auth.uid() and u.is_super_admin));
-- no insert/update/delete policy on purpose: only server functions (a later migration) change user_coupons
