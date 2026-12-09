# Handoff for the engineer: what changed, and how to build Rewards (coupons)

Written 9 Dec 2026. Part 1 is what already shipped. Part 2 is the Rewards (coupons) backend: **everything in Part 2 is a
proposal**, nothing exists yet except the admin-only preview screens. Names of tables and functions are suggestions.

---

## Part 1. What changed since the last handoff

### Live on `main` (front-end only, asset version 697 -> 703)

| Change | Where |
|---|---|
| Home carousel: outline "Add to cart" and hero buttons; shop cards show shop name + "price . product", no "View shop" button | `14-motion.js`, end of `05-overrides.css` |
| Vendor application: five tap-to-open sections (accordion), hero character beside the title, ticks and one-line summaries. Same element ids and `submitVendorApply()` | end of `14-motion.js` (wraps `renderVendorApply`), `05-overrides.css` |
| WhatsApp number marked required on the vendor application (the form already refused to submit without it) | `09-part.js` |
| Rewards preview page (sample data, admin-only, `LV_REWARDS_LIVE=false`), route `rewards`, menu rows | end of `14-motion.js`, `30-navigation.js`, `22-auth.js`, `24-my-details...js` |
| "Vendor of the Week" slide decluttered (no thumbnails, no shield) | `14-motion.js` (`slideHtml`) |
| Orders: one tap = one action (see below) | end of `14-motion.js` |
| Shop banner bell / "..." buttons lowered so the Android top bar does not clip them | end of `05-overrides.css` |

**Orders guard (read this one).** `sb.rpc` is wrapped for `transition_order_status`, `buyer_confirm_received`,
`vendor_confirm_reported_payment`, `vendor_dispute_reported_payment`, `record_offline_payment`,
`buyer_report_manual_payment`: an identical call made while the first is still in flight returns the first call's
promise; a duplicate-key / unique-constraint error is checked against the order's real status (already at the requested
status = success), otherwise a plain message; order lists are re-read after every action. This hides the symptom. The
**cause of the "duplicate key" error on Mark handed over is not found**: the update in
`OrderActionsRepository.setStatus` fires triggers that live in the production database (not in
`medris-backend/src/database/migrations`). Please read the production Postgres logs for the exact constraint name when it
next happens, and make that trigger idempotent (`on conflict do nothing`).

### Open, needs a backend change (a pull request, never straight to `main`)

1. **Migration 0083 on branch `fix/allow-shared-phone-numbers`** (not merged, not applied). Drops `users_phone_key`, adds a
   plain index; `accounts.service.ts` no longer returns 409 for a used phone; friendly message when the hidden sign-in alias
   `p<digits>@accounts.levromart.app` already exists. Needs a rebase onto `main` and an asset version bump (`main` is at 703).
2. **Refunds show slowly.** `RefundsService.refundOrder` only queues a row; the credit to the buyer's wallet (`refund_in`)
   happens when `every("refunds", 120_000, ...)` in `server.ts` runs, so up to 2 minutes later. Proposal: after the admin's
   transaction commits, call `run(1)` (the claim uses `for update skip locked`, safe with the timer). Also write a
   `refund_out` line for the shop when the refund is taken before its earnings reached the wallet (today only
   `takeRefundFromShopWallet` writes it, for the `to_wallet` case).
3. **Shop sees "No active orders" while money waits for a buyer.** By design `vendorEffectiveStatus` treats an order
   awaiting the buyer's confirmation as Completed for the shop. Front-end only fix: an "Awaiting buyer" group.
4. **Wallet card flicker (balance jumps between two values).** Several refresh loops overlap in `14-motion.js`
   (`lvWallet` at ~2087-2135 and `lvW3` at ~4099-4153, plus optimistic `bumpBal`). Needs a runtime reproduction.

### Check the migrations ledger before anything else

Run the dry run against production (`npm run db:migrate -w medris-backend`, no `--apply`) and list what is pending. Files up
to `0082_campus_reps_stock_log.sql` are in the repo; confirm each one is in `medris_migrations.applied`.

---

## Part 2. Rewards v2: architecture for the backend

Source of truth for behaviour: `Levromart-Referral-Rewards-v2.pdf` (design, 8 Dec 2026). Summary: people complete tasks to
earn **coupons that only Levromart creates**; a coupon buys **Levromart's own (house) products only**, is paid **from the
wallet only**, lasts **14 days from the moment it is earned**, one coupon per order. Following Levromart is required for any
coupon to activate. A coupon has no cash value and cannot be withdrawn, sold or transferred.

### 2.1 Flow

```
Buyer                         Backend (Heroku)                       Admin
-----                         ----------------                       -----
Follow Levromart  -------->   user_task_progress(follow) ---+
Do tasks (app events) ---->   rewards.recordEvent(user,key)  |  every 2 min: reconcile auto tasks
                              evaluate coupons -> all tasks done + followed?
                                 yes -> user_coupons(active, expires_at = now()+14d), notify
Open a house product ------>  get_gift_price(product) -> "pay X with your coupon"
Create order (normal) ----->  existing checkout (order for the house vendor)
Pay from wallet + coupon -->  wallet_pay_order(order, pin, coupon_id)
                                lock wallet + coupon + stock, set discount, charge (price - discount), ledger
Cancel before handover ---->  refund via existing path, coupon -> active again if not expired, stock +1
                                                                    Admin: Rewards settings page:
                                                                    tasks, coupons, gift products, limits, master switch
```

### 2.2 Data model (new migration `0084_rewards.sql`, then follow-ups; every statement idempotent, RLS on, reads via functions)

| Table | Purpose | Key columns |
|---|---|---|
| `rewards_settings` (one row) | master switch and limits | `enabled bool`, `coupon_days int default 14`, `max_coupons_per_user_month`, `max_friends_per_day`, `house_vendor_id uuid` |
| `reward_tasks` | the task library | `key text unique` (e.g. `first_order`, `invite_friends`), `group`, `title`, `check text ('auto'/'admin')`, `params jsonb` (e.g. `{"n":3}`), `active`, `sort` |
| `reward_coupons` | coupons Levromart creates | `name`, `value_kobo`, `count_past_tasks bool`, `active`, `max_per_user` |
| `reward_coupon_tasks` | which tasks a coupon needs | `(coupon_id, task_id)`, `n_override int null`. The follow task is added by code for every coupon |
| `reward_gift_products` | house products a coupon unlocks | `product_id unique`, `coupon_id`, `normal_price_kobo`, `coupon_price_kobo`, `stock int`, `active` |
| `user_task_progress` | what each person finished | `(user_id, task_id) unique`, `done_at`, `source_ref` |
| `task_proofs` | screenshots for "admin check" tasks | `user_id`, `task_id`, `file_path`, `status (pending/approved/rejected)`, `decided_by` |
| `user_coupons` | coupons earned | `user_id`, `coupon_id`, `status (active/reserved/used/expired)`, `earned_at`, `expires_at`, `order_id`, unique `(user_id, coupon_id)` unless repeatable |
| `coupon_redemptions` | audit and finance | `user_coupon_id unique`, `order_id unique`, `discount_kobo`, `created_at` |

Wallet ledger: do **not** add money to the wallet for a coupon. The discount is Levromart's cost, not a credit. The order is
priced at `max(normal - coupon_value, coupon_price)` and the wallet is charged that amount as a normal `order_payment`.
`coupon_redemptions.discount_kobo` records Levromart's cost for finance. The house vendor's commission must be 0 (set on the
vendor row or special-case in the commission code, flagged for review).

> The PDF's wording of the price rule is garbled ("the lower of ... and ... never less than"). The worked example
> (4,600 normal, 3,000 coupon, 1,600 price with coupon = pays 1,600) fits `max(normal - value, coupon_price)`. **Confirm with
> the founder.**

### 2.3 Backend modules and functions (follow the existing pattern: service + repository + `rpc.dispatch.ts`)

New module `medris-backend/src/modules/rewards/` (`rewards.service.ts`, repository, routes) and admin endpoints.

| RPC / endpoint | Who | Does |
|---|---|---|
| `get_rewards_state` | signed-in user | switch on/off, followed?, coupons in 3 groups with task progress, expiry |
| `get_gift_price(product_id)` | any | real price and price-with-coupon for the caller, if a usable coupon exists |
| `wallet_pay_order(order, pin, coupon_id?)` | buyer | **extend** `wallet.service.ts` `payOrder` (~line 270-300): validate the coupon is the caller's, `active`, not expired, the order is for the house vendor and a gift product tied to that coupon, stock > 0, follow task done; lock coupon and stock (`for update`), set `reserved`, write the redemption, charge the reduced amount; one transaction |
| `submit_task_proof(task, file)` | buyer | for admin-checked tasks |
| `admin_rewards_*` (settings, tasks, coupons, gift products, proofs, stats) | admins only | CRUD plus master switch; every change goes to `admin_actions` |
| `rewards.recordEvent(user, key)` (internal) | other services | called after order completed, wallet top-up, follow, profile saved, etc. Idempotent |

Concurrency rules (see `edge-case-concurrency-handler.md`): one coupon per order; a coupon is used once even on a double tap
(unique `coupon_redemptions.order_id` and `user_coupon_id`); stock decrement is `update ... set stock = stock - 1 where
stock > 0` and checks the row count; the wallet row is already locked by `repo.lock([userId])`.

Cancel / refund: hook into the cancellation and refund paths (`cancellations.service.ts`, `refunds.service.ts`): when an order
with a redemption is cancelled before handover, the refund goes back to the wallet as today (what was paid), the coupon
becomes `active` again if `expires_at` is in the future (otherwise `expired`), and stock is restored. Friend tasks stop
counting if the friend's first order is refunded or disputed.

### 2.4 Tasks engine

- Prefer a **reconciliation job** over hooks everywhere: every 2 minutes, for each active auto task, find users whose data
  satisfies it and insert `user_task_progress` with `on conflict do nothing`. Sources already in the database: orders,
  follows, wishlist, reviews, wallet entries (`topup`, `transfer_out`), PIN set, notifications permission, referral tables
  (migrations 0078/0079 for invites), profile fields, campus, vendor approval, products count.
- Hooks (`recordEvent`) only for the instant ones (follow, first order) so the coupon appears immediately.
- Friend tasks: count a friend only after their first completed order **plus a 24 hour hold**; if that order is refunded or
  disputed they stop counting. "Share on WhatsApp" is honour system (admin check). Max friends per day is a setting.
- Tasks done before a coupon existed count only when `count_past_tasks` is true.
- Expiry: the same job marks `user_coupons.status='expired'` when `expires_at < now()` and sends a "3 days left" notification
  (new notification types: `reward_task_done`, `reward_coupon_active`, `reward_coupon_expiring`). Notifications go through
  `NotificationWriter`.

### 2.5 Syncing with Heroku (checklist)

1. **Branch and pull request** (never `main`): `feat/rewards-backend`. Add tests under `medris-backend/tests/` (coupon used
   twice, stock at zero, expired coupon, cancel returns the coupon, follow gate, price rule) and run `npm test`.
2. **Migrations:** write `0084_rewards.sql` (after 0083 above). Try locally (`npm run db:migrate -w medris-backend -- --apply`
   against the Docker database), then production only after approval: dry run, then
   `npm run db:migrate -w medris-backend -- --apply --confirm aws-0-<region>.pooler.supabase.com` (see `docs/DATABASE.md`).
   **Apply the migration before deploying code that uses it.**
3. **Register the new RPC names in two places:** `medris-backend/src/modules/rpc/rpc.dispatch.ts` and
   `medris-frontend/src/services/api/rpc-functions.ts` (`RPC_READS` for reads, the backend list for writes). If a name is
   missing in the front-end list, the shim sends it to Supabase and it fails.
4. **Heroku config vars:** none are required for Rewards. The master switch and limits live in `rewards_settings`, so
   switching it on or off needs no redeploy. Optionally add `REWARDS_JOB_MS` for the job interval.
5. **Scheduled work:** add `every("rewards", 120_000, () => services.rewards.run())` next to the existing jobs at the bottom
   of `server.ts` (same pattern as refunds and payouts; rows claimed with `for update skip locked`). Also expose it in
   `scheduled-jobs.service.ts` so Heroku Scheduler can call `/api/v1/jobs` if wanted.
6. **Deploy:** Heroku -> Deploy -> branch -> Deploy Branch, or merge and let the connected `main` deploy run. Check
   `https://levromart-5212f03a7e44.herokuapp.com/api/v1/health/ready` and Swagger at `/api/v1/docs`. Roll back with
   Activity -> Roll back.
7. **Front-end switch:** replace `window.LV_REWARDS_LIVE=false` in the Rewards preview block (end of `14-motion.js`) with a
   value read from `get_rewards_state` and replace the `SAMPLE` data with the real response. Then build the missing screens:
   home "Earn coupons" card, coupon step in the wallet payment sheet (`lvW3ChoosePay` in `14-motion.js`), gift product price
   line on the product page, and the admin Rewards settings page. Bump the asset version, `legacy:rebaseline`.
8. **Legal pages (required by `AGENTS.md`):** this changes what the app does with accounts, money and notifications. Update
   `85-legal-pages.js` and its React copies in `medris-frontend/src/views/{terms,privacy,refund-policy}`, the "Last updated"
   date, run `node medris-frontend/scripts/build-public-legal-pages.mjs`, and say in the pull request that **a lawyer should
   review the wording** (coupon rules: no cash value, 14 days, one account, Levromart may change or stop it).
9. **Go live in steps:** deploy with `enabled=false`; test with an admin account; switch on for admins only; then everyone.

### 2.6 Questions for the founder before building

- Confirm the price rule (2.2) and whether a coupon can be earned more than once.
- Delivery fee: is it outside the coupon (the worked example says "plus delivery")?
- Photos or screenshots for admin-checked tasks: stored in R2 like other uploads? Retention period?
- Past tasks: count for every coupon, or chosen per coupon (the design says per coupon)?
- Max coupons per person per month and max friends per day: starting numbers?

### 2.7 Not built yet

Backend for all of Part 2; the home card, wallet coupon step, product page price line and admin settings page. Only the
admin-only preview page with sample data exists.
