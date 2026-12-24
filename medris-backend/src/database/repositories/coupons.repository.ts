import { sql, type SQL } from "drizzle-orm";
import type { Executor } from "../client.js";
import { jsonReturning, jsonRow } from "../json.js";

export interface UsableCoupon {
  user_coupon_id: string;
  name: string;
  discount_kobo: string;
}

/** What a Levromart coupon took off one payment (the buyer's wallet was charged that much less). In kobo. */
export const couponDiscountKobo = (paymentReference: SQL): SQL =>
  sql`coalesce((select -sum(e.amount_kobo) from public.platform_wallet_entries e where e.kind = 'coupon_discount' and e.reference = 'coupon:' || ${paymentReference}), 0)`;

/** The coupon money already returned to Levromart for an order (migration 0089): the shop is no longer paid it. In kobo. */
export const couponReturnedKobo = (orderId: SQL): SQL =>
  sql`coalesce((select sum(e.amount_kobo) from public.platform_wallet_entries e where e.order_id = ${orderId} and e.kind = 'coupon_return'), 0)`;

/**
 * Levromart coupons (migrations 0083, 0084, 0087). A coupon is spent only on the Levromart shop's own order, on the one
 * product it was made for, and never takes more than that product's line of the order.
 */
export class CouponsRepository {
  constructor(private readonly db: Executor) {}

  /**
   * The best active, unexpired coupon this buyer can use on this order, with the discount in kobo (capped at the product's
   * line total and at `capKobo`). Null when there is none.
   */
  usable(userId: string, orderId: string, capKobo: number): Promise<UsableCoupon | null> {
    return jsonRow<UsableCoupon>(
      this.db,
      sql`select uc.id as user_coupon_id, rc.name,
                 least(round(rc.value_naira * 100), round(oi.unit_price * oi.quantity * 100), ${capKobo}::numeric)::bigint::text as discount_kobo
            from public.user_coupons uc
            join public.reward_coupons rc on rc.id = uc.coupon_id
            join public.orders o on o.id = ${orderId}::uuid and o.buyer_id = uc.user_id
            join public.reward_settings rs on rs.id = 1 and rs.levromart_vendor_id is not null and rs.levromart_vendor_id = o.vendor_id
            join public.order_items oi on oi.order_id = o.id and oi.product_id = rc.product_id
           where uc.user_id = ${userId}::uuid and uc.status = 'active' and uc.expires_at > now()
             and least(round(rc.value_naira * 100), round(oi.unit_price * oi.quantity * 100), ${capKobo}::numeric) > 0
           order by least(round(rc.value_naira * 100), round(oi.unit_price * oi.quantity * 100), ${capKobo}::numeric) desc, uc.expires_at asc
           limit 1`,
    );
  }

  /** Marks the coupon used, once. False when somebody else (a second tap) got there first. */
  async claim(userCouponId: string, orderId: string, discountKobo: number): Promise<boolean> {
    const rows = await jsonReturning<{ id: string }>(
      this.db,
      sql`update public.user_coupons set status = 'used', used_order_id = ${orderId}::uuid, discount_naira = ${discountKobo}::numeric / 100
           where id = ${userCouponId}::uuid and status = 'active' and expires_at > now() returning id`,
    );
    return rows.length > 0;
  }

  /** Levromart pays the discount: a negative line in its own wallet (one per order). */
  async recordCost(f: { discountKobo: number; reference: string; note: string; vendorId: string | null; orderId: string }): Promise<void> {
    await this.db.execute(sql`
      insert into public.platform_wallet_entries (kind, amount_kobo, reference, note, vendor_id, order_id)
      values ('coupon_discount', ${-f.discountKobo}, ${f.reference}, ${f.note}, ${f.vendorId}::uuid, ${f.orderId}::uuid)
      on conflict do nothing`);
  }

  /**
   * The order was fully refunded, so the shop is not paid: the coupon's share goes back into Levromart's wallet, once per
   * payment. False when it was already returned.
   */
  async returnCost(f: { amountKobo: number; paymentReference: string; vendorId: string | null; orderId: string }): Promise<boolean> {
    const rows = await jsonReturning<{ id: string }>(
      this.db,
      sql`insert into public.platform_wallet_entries (kind, amount_kobo, reference, note, vendor_id, order_id)
          values ('coupon_return', ${f.amountKobo}, ${"coupon_return:" + f.paymentReference}, 'Coupon on a refunded order', ${f.vendorId}::uuid, ${f.orderId}::uuid)
          on conflict do nothing returning id`,
    );
    return rows.length > 0;
  }
}
