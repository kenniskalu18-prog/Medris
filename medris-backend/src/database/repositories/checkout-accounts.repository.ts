import { sql } from "drizzle-orm";
import type { Executor } from "../client.js";
import { jsonRow, jsonRows } from "../json.js";

export interface CheckoutAccount {
  app_key: string;
  label: string;
  subaccount_code: string;
  active: boolean;
  changed_at: string;
}

/** The Paystack sub-account an outside app's payments are paid into (migration 0083). */
export class CheckoutAccountsRepository {
  constructor(private readonly db: Executor) {}

  list(): Promise<CheckoutAccount[]> {
    return jsonRows<CheckoutAccount>(this.db, sql`select app_key, label, subaccount_code, active, changed_at from public.external_checkout_accounts order by label`);
  }

  async codeOf(appKey: string): Promise<string | null> {
    const r = await jsonRow<{ subaccount_code: string }>(this.db, sql`select subaccount_code from public.external_checkout_accounts where app_key = ${appKey}`);
    return r?.subaccount_code ?? null;
  }

  async save(appKey: string, label: string, code: string, active: boolean, userId: string): Promise<void> {
    await this.db.execute(sql`
      insert into public.external_checkout_accounts (app_key, label, subaccount_code, active, set_by, changed_at)
      values (${appKey}, ${label}, ${code}, ${active}, ${userId}, now())
      on conflict (app_key) do update set subaccount_code = excluded.subaccount_code, active = excluded.active, set_by = excluded.set_by, changed_at = now()`);
  }
}
