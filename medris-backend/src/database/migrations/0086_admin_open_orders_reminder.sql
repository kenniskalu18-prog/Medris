-- =============================================================================
-- 0086  Remind every admin, every 15 minutes, while orders are not completed
-- Why:        The founder wants admins to be reminded for as long as any order is unfinished (pending, accepted,
--             out for delivery, payment check, disputed), not only when the app is open. The app already shows a red
--             number on Orders and a pop-up every 15 minutes while it is open (front end, already live).
-- Changes:    adds public.remind_admins_open_orders(): ONE notification per admin per run (a digest with the count,
--             not one per order, so it cannot overload Vercel like the per-order reminders paused in 0012), and
--             schedules it with pg_cron every 15 minutes. Orders older than 30 days are ignored so very old test
--             orders do not nag forever.
-- Roll back:  select cron.unschedule('remind-admins-open-orders'); drop function public.remind_admins_open_orders();
-- Approved:   NOT YET. Needs the founder's approval before it is applied to production
--             (docs/DATABASE.md section 3: npm run db:migrate -w medris-backend -- --apply --confirm <host> --only 0086).
-- Engineer:   check that users.role = 'admin' is how admins are identified (it is in the app: profile.role) and that
--             one push per admin every 15 minutes is acceptable for the notify function.
--
-- Runs in one transaction with its tracking row. Do not add BEGIN/COMMIT.
-- Once merged, never edit this file: put further changes in a new migration.
-- =============================================================================

create or replace function public.remind_admins_open_orders() returns integer
language plpgsql security definer
set search_path to 'public'
as $$
declare
  v_open integer; v_waiting integer; a record; n integer := 0;
begin
  select count(*), count(*) filter (where status = 'pending')
    into v_open, v_waiting
  from public.orders
  where status in ('pending', 'confirmed', 'handed_over', 'payment_unresolved', 'disputed')
    and created_at > now() - interval '30 days';
  if v_open = 0 then return 0; end if;

  for a in select id from public.users where role = 'admin' loop
    perform public.create_notification(
      a.id, 'admin_open_orders',
      v_open || (case when v_open = 1 then ' order is' else ' orders are' end) || ' not completed yet',
      case when v_waiting > 0 then v_waiting || ' still waiting for the shop to answer. ' else '' end
        || 'Open Orders to follow them up.',
      'adminOrders', '{}'::jsonb, null);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.remind_admins_open_orders() from public;
grant execute on function public.remind_admins_open_orders() to service_role;

do $$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    if exists (select 1 from cron.job where jobname = 'remind-admins-open-orders') then
      perform cron.unschedule('remind-admins-open-orders');
    end if;
    perform cron.schedule('remind-admins-open-orders', '*/15 * * * *', 'select public.remind_admins_open_orders();');
  end if;
end $$;
