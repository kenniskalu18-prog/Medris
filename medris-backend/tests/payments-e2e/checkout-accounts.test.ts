import { describe, expect, it } from "vitest";
import { api, json, useWorld } from "./harness.js";

// Migration 0088: the Paystack sub-account an outside app's payments are paid into.
describe("checkout accounts", () => {
  const w = useWorld();
  const call = async (name: string, token: string, body: Record<string, unknown> = {}) => json(await api.post(w, `/rpc/${name}`, token, body));

  it("a super admin saves the sub-account code; an ordinary admin and a buyer cannot; bad codes are refused", async () => {
    await w.db.query(`update public.users set is_super_admin = true where id = $1`, [w.admin.id]);
    const bad = await call("admin_set_checkout_account", w.admin.token, { p_app_key: "xenia_sprint", p_subaccount_code: "not-a-code" });
    expect(bad.status).toBe(400);
    const unknown = await call("admin_set_checkout_account", w.admin.token, { p_app_key: "nope", p_subaccount_code: "ACCT_abcdef123456" });
    expect(unknown.status).toBe(400);
    expect((await call("admin_set_checkout_account", w.buyer.token, { p_app_key: "xenia_sprint", p_subaccount_code: "ACCT_abcdef123456" })).status).toBe(403);
    const ok = await call("admin_set_checkout_account", w.admin.token, { p_app_key: "xenia_sprint", p_subaccount_code: "ACCT_abcdef123456" });
    expect(ok.status).toBe(200);
    const list = await call("admin_list_checkout_accounts", w.admin.token);
    expect(list.data.accounts).toHaveLength(1);
    expect(list.data.accounts[0]).toMatchObject({ app_key: "xenia_sprint", subaccount_code: "ACCT_abcdef123456", active: true });
    expect((await call("admin_list_checkout_accounts", w.buyer.token)).status).toBe(403);
    // switch it off, change the code: still one row
    await call("admin_set_checkout_account", w.admin.token, { p_app_key: "xenia_sprint", p_subaccount_code: "ACCT_zzzzzz999999", p_active: false });
    const again = await call("admin_list_checkout_accounts", w.admin.token);
    expect(again.data.accounts).toHaveLength(1);
    expect(again.data.accounts[0]).toMatchObject({ subaccount_code: "ACCT_zzzzzz999999", active: false });
  });

  it("an admin who is not a super admin can look but not change", async () => {
    await w.db.query(`update public.users set is_super_admin = false where id = $1`, [w.admin.id]);
    expect((await call("admin_list_checkout_accounts", w.admin.token)).status).toBe(200);
    expect((await call("admin_set_checkout_account", w.admin.token, { p_app_key: "xenia_sprint", p_subaccount_code: "ACCT_abcdef123456" })).status).toBe(403);
  });
});
