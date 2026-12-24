/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are checked field by field */
import { beforeEach, describe, expect, it } from "vitest";
import { api, handOver, json, newOrder, rowOf, rpcWithPin, runJob, shopRefunds, useWorld } from "./harness.js";

// Migrations 0087 and 0089: an order paid with a Levromart coupon. The order costs 5,000; the coupon takes 2,500 off (the
// product's line), so the buyer's wallet is charged 2,500. Levromart's 3% is 150. The buyer can get back 97% of 2,500 = 2,425.
describe("refunding an order that was paid with a coupon", () => {
  const w = useWorld();
  const call = rpcWithPin(w);
  const START = 1_000_000;
  const balance = async (token = w.buyer.token) => Number((await call("get_levro_wallet", token)).data.balance_kobo);
  const ledger = async (orderId: string, kind: string) => Number((await rowOf<any>(w, `select coalesce(sum(amount_kobo), 0)::text as k from public.platform_wallet_entries where order_id = $1 and kind = $2`, [orderId, kind])).k);
  const platformNet = async (orderId: string) => Number((await rowOf<any>(w, `select coalesce(sum(amount_kobo), 0)::text as k from public.platform_wallet_entries where order_id = $1`, [orderId])).k);
  const refund = async (orderId: string, body: Record<string, unknown> = {}) => json(await api.post(w, `/admin/orders/${orderId}/refund`, w.admin.token, { reason: "Dispute settled", ...body }));
  const received = async (orderId: string) => {
    await handOver(w, orderId);
    expect((await json(await api.post(w, `/orders/${orderId}/received`, w.buyer.token))).status).toBe(200);
  };
  const waiting = async () => (await call("get_withdrawal_summary", w.vendor.token)).data;

  beforeEach(async () => {
    await runJob(w, "paystack-refunds"); // nothing left over from the test before
    await w.db.query(`delete from public.wallet_entries where user_id = $1`, [w.buyer.id]); // so every payment here is one of the 3 free ones
    await call("get_levro_wallet", w.buyer.token);
    await w.db.query(`update public.wallet_accounts set balance_kobo = $2 where user_id = $1`, [w.buyer.id, START]);
    await w.db.query(`update public.reward_settings set levromart_vendor_id = $1 where id = 1`, [w.vendor.shop]);
  });

  /** An order paid from the wallet with a fresh coupon worth `naira`. */
  const paidWithCoupon = async (naira = 3000) => {
    const orderId = await newOrder(w, 5000);
    const c = await rowOf<any>(w, `insert into public.reward_coupons (name, value_naira, product_id) values ('Welcome gift', $1, $2) returning id`, [naira, w.product]);
    await w.db.query(`insert into public.user_coupons (user_id, coupon_id, status, activated_at, expires_at) values ($1, $2, 'active', now(), now() + interval '5 days')`, [w.buyer.id, c.id]);
    const r = await call("wallet_pay_order", w.buyer.token, { p_order_id: orderId });
    expect(r.status).toBe(200);
    return { orderId, charged: Number(r.data.charged_kobo) };
  };

  it("paying: the wallet is charged the reduced price, and two taps use the coupon once", async () => {
    const orderId = await newOrder(w, 5000);
    const c = await rowOf<any>(w, `insert into public.reward_coupons (name, value_naira, product_id) values ('Once', 3000, $1) returning id`, [w.product]);
    await w.db.query(`insert into public.user_coupons (user_id, coupon_id, status, activated_at, expires_at) values ($1, $2, 'active', now(), now() + interval '5 days')`, [w.buyer.id, c.id]);
    await call("wallet_pay_order", w.buyer.token, { p_order_id: "00000000-0000-4000-8000-000000000000" }); // sets the PIN
    const taps = await Promise.all([1, 2].map(() => call("wallet_pay_order", w.buyer.token, { p_order_id: orderId })));
    expect(taps.filter((t) => t.status === 200)).toHaveLength(1);
    expect(await balance()).toBe(START - 250_000);
    expect(await ledger(orderId, "coupon_discount")).toBe(-250_000);
    expect(await rowOf(w, `select status from public.user_coupons where coupon_id = $1`, [c.id])).toMatchObject({ status: "used" });
  });

  it("a cancelled order gives back 97% of what the wallet was charged, never more than was paid", async () => {
    const { orderId, charged } = await paidWithCoupon();
    expect(charged).toBe(250_000);
    expect((await call("buyer_cancel_order", w.buyer.token, { p_order_id: orderId })).status).toBe(200);
    expect((await shopRefunds(w, orderId)).status).toBe(200);
    await runJob(w, "paystack-refunds");
    await runJob(w, "paystack-refunds");
    expect(await balance()).toBe(START - charged + 242_500);
    expect(await ledger(orderId, "coupon_return")).toBe(242_500);
    expect(await platformNet(orderId)).toBe(7_500); // Levromart is left with exactly what the buyer did not get back
  });

  it("an admin sees and refunds the same amount, and cannot refund more", async () => {
    const { orderId, charged } = await paidWithCoupon();
    const info = await call("admin_order_refund_info", w.admin.token, { p_order_id: orderId });
    expect(info.data).toMatchObject({ paid_kobo: "250000", refundable_kobo: "242500", refunded_kobo: "0", commission_kobo: "7500" });
    expect((await refund(orderId, { amountNaira: 2425.01 })).status).toBe(400);
    expect((await refund(orderId)).status).toBe(200);
    await runJob(w, "paystack-refunds");
    expect(await balance()).toBe(START - charged + 242_500);
    expect(await ledger(orderId, "coupon_return")).toBe(242_500);
    expect((await refund(orderId)).status).toBe(400); // nothing left
    await w.db.query(`update public.orders set status = 'cancelled' where id = $1`, [orderId]); // cancelled afterwards: nothing is given or returned twice
    await runJob(w, "paystack-refunds");
    expect(await balance()).toBe(START - charged + 242_500);
    expect(await ledger(orderId, "coupon_return")).toBe(242_500);
  });

  it("partial refunds: the coupon returns to Levromart only with the last of the buyer's money", async () => {
    const { orderId } = await paidWithCoupon();
    expect((await refund(orderId, { amountNaira: 1000 })).status).toBe(200);
    await runJob(w, "paystack-refunds");
    expect(await ledger(orderId, "coupon_return")).toBe(0);
    expect((await refund(orderId)).status).toBe(200);
    await runJob(w, "paystack-refunds");
    expect(await ledger(orderId, "coupon_return")).toBe(242_500);
    expect(await balance()).toBe(START - 250_000 + 242_500);
  });

  it("a fully refunded order that is later completed pays the shop nothing", async () => {
    const before = await waiting();
    const { orderId } = await paidWithCoupon();
    expect((await refund(orderId)).status).toBe(200);
    await runJob(w, "paystack-refunds");
    await received(orderId);
    const after = await waiting();
    expect(after.earnings.map((e: any) => e.order_id)).not.toContain(orderId);
    expect(after.approval_kobo).toBe(before.approval_kobo);
  });

  it("without a refund the shop earns the full 97%, coupon or not", async () => {
    const { orderId } = await paidWithCoupon();
    await received(orderId);
    expect((await waiting()).earnings).toEqual(expect.arrayContaining([expect.objectContaining({ order_id: orderId, net_kobo: 485_000 })]));
  });

  it("earnings already in the shop's wallet: a full refund takes back the buyer's part and the coupon's part", async () => {
    const { orderId } = await paidWithCoupon();
    await received(orderId);
    await w.db.query(`update public.payments set paid_at = now() - interval '2 days' where order_id = $1`, [orderId]);
    const moved = await call("request_withdrawal", w.vendor.token, { p_destination: "wallet" });
    expect(moved.status).toBe(200);
    expect(await rowOf(w, `select status from public.vendor_payouts where order_id = $1`, [orderId])).toMatchObject({ status: "to_wallet" });
    const shop = await balance(w.vendor.token);
    expect((await refund(orderId)).status).toBe(200);
    expect(await balance(w.vendor.token)).toBe(shop - 485_000);
  });

  it("a coupon worth almost the whole order still refunds only the little that was paid", async () => {
    const orderId = await newOrder(w, 2500); // the coupon leaves 1 naira to pay
    const c = await rowOf<any>(w, `insert into public.reward_coupons (name, value_naira, product_id) values ('Big', 9000, $1) returning id`, [w.product]);
    await w.db.query(`insert into public.user_coupons (user_id, coupon_id, status, activated_at, expires_at) values ($1, $2, 'active', now(), now() + interval '5 days')`, [w.buyer.id, c.id]);
    expect((await call("wallet_pay_order", w.buyer.token, { p_order_id: orderId })).data.charged_kobo).toBe("100");
    expect((await refund(orderId)).status).toBe(200);
    await runJob(w, "paystack-refunds");
    expect(await balance()).toBe(START - 100 + 97);
  });
});
