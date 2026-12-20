import crypto from "node:crypto";
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// api/xenia-pay.js: a signed link starts a Paystack payment into Xenia Sprint's sub-account; a signed ref is asked about.
const require = createRequire(import.meta.url);
const handler = require("../../../api/xenia-pay.js");

const SECRET = "x".repeat(40);
const hmac = (t: string) => crypto.createHmac("sha256", SECRET).update(t, "utf8").digest("hex");
const REF = "xs_" + "ab12".repeat(8);
const RET = "https://xenia-sprint.vercel.app/shop/paid?ref=" + REF;

function res() {
  const r = { code: 0, headers: {} as Record<string, string>, body: undefined as unknown, status(c: number) { r.code = c; return r; }, setHeader(k: string, v: string) { r.headers[k.toLowerCase()] = v; }, json(v: unknown) { r.body = v; }, end() {} };
  return r;
}
const get = async (query: Record<string, string>, method = "GET") => { const r = res(); await handler({ method, query }, r); return r; };
const link = (over: Record<string, string> = {}) => {
  const p = { ref: REF, amount: "2050", item: "gems1200", email: "player@example.com", return: RET, ...over };
  return { ...p, sig: hmac(`${p.ref}|${p.amount}|${p.item}|${p.email}|${p.return}`) };
};

describe("xenia pay", () => {
  let paystackCalls: { url: string; body: Record<string, unknown> | null }[];
  let initAnswer: () => { status: number; body: unknown };
  let verifyAnswer: () => { status: number; body: unknown };
  beforeEach(() => {
    process.env.XS_PAY_SHARED_SECRET = SECRET;
    process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
    process.env.XS_SUBACCOUNT_CODE = "ACCT_abcdef123456";
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    paystackCalls = [];
    initAnswer = () => ({ status: 200, body: { status: true, data: { authorization_url: "https://checkout.paystack.com/abc" } } });
    verifyAnswer = () => ({ status: 200, body: { status: true, data: { status: "success", amount: 205000, currency: "NGN", metadata: { app: "xenia_sprint" } } } });
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { body?: string }) => {
      paystackCalls.push({ url, body: init?.body ? JSON.parse(init.body) : null });
      const a = String(url).includes("/initialize") ? initAnswer() : verifyAnswer();
      return new Response(JSON.stringify(a.body), { status: a.status });
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("a good link starts a payment into the sub-account, for the signed amount, and goes to Paystack", async () => {
    const r = await get({ ...link(), json: "1" });
    expect(r.code).toBe(200);
    expect(r.body).toEqual({ url: "https://checkout.paystack.com/abc" });
    const sent = paystackCalls[0]!.body as Record<string, unknown>;
    expect(sent).toMatchObject({ amount: 205000, currency: "NGN", reference: REF, subaccount: "ACCT_abcdef123456", bearer: "subaccount", callback_url: RET, email: "player@example.com" });
    expect(sent.transaction_charge).toBeUndefined(); // so the sub-account's own 0% charge applies: it gets everything
    const redirect = await get(link());
    expect(redirect.code).toBe(302);
    expect(redirect.headers.location).toBe("https://checkout.paystack.com/abc");
  });

  it("an edited amount, item, email or return address is refused and Paystack is never called", async () => {
    const good = link();
    for (const bad of [{ ...good, amount: "700" }, { ...good, item: "gems6500" }, { ...good, email: "other@example.com" }, { ...good, return: "https://evil.example/paid" }, { ...good, sig: "" }, { ...good, sig: "0".repeat(64) }]) {
      expect((await get(bad)).code).toBe(401);
    }
    expect(paystackCalls).toHaveLength(0);
  });

  it("refuses links that are not shaped right, even when signed", async () => {
    expect((await get(link({ ref: "xs_short" }))).code).toBe(400);
    expect((await get(link({ ref: "abc_" + "ab12".repeat(8) }))).code).toBe(400);
    expect((await get(link({ amount: "12.5" }))).code).toBe(400);
    expect((await get(link({ amount: "50" }))).code).toBe(400);
    expect((await get(link({ return: "http://xenia-sprint.vercel.app/paid" }))).code).toBe(400);
    expect((await get(link({ email: "nope" }))).code).toBe(400);
    expect(paystackCalls).toHaveLength(0);
  });

  it("is switched off without the shared secret or the sub-account", async () => {
    delete process.env.XS_SUB_ACCOUNT_CODE;
    delete process.env.XS_SUBACCOUNT_CODE;
    expect((await get(link())).code).toBe(503);
    process.env.XS_SUBACCOUNT_CODE = "ACCT_abcdef123456";
    process.env.XS_PAY_SHARED_SECRET = "short";
    expect((await get(link())).code).toBe(503);
    expect(paystackCalls).toHaveLength(0);
  });

  it("the same reference twice: paid already goes back to the app, otherwise a clear message, never a second charge", async () => {
    initAnswer = () => ({ status: 400, body: { status: false, message: "Duplicate Transaction Reference" } });
    const paid = await get({ ...link(), json: "1" });
    expect(paid.body).toEqual({ url: RET });
    verifyAnswer = () => ({ status: 200, body: { status: true, data: { status: "abandoned", amount: 205000, currency: "NGN" } } });
    expect((await get({ ...link(), json: "1" })).code).toBe(409);
  });

  it("status: success only for a Xenia Sprint payment, with the amount Paystack charged; signature required", async () => {
    const sig = hmac(REF);
    const ok = await get({ ref: REF, sig });
    expect(ok.code).toBe(200);
    expect(ok.body).toEqual({ status: "success", amount: 2050 });
    expect(await get({ ref: REF, sig: hmac("other") })).toMatchObject({ code: 401 });
    expect(await get({ ref: "xs_nope", sig })).toMatchObject({ code: 401 });
    verifyAnswer = () => ({ status: 200, body: { status: true, data: { status: "success", amount: 205000, currency: "NGN", metadata: { app: "levromart" } } } });
    expect((await get({ ref: REF, sig })).body).toEqual({ status: "failed", amount: 2050 });
    verifyAnswer = () => ({ status: 200, body: { status: true, data: { status: "abandoned", amount: 205000 } } });
    expect((await get({ ref: REF, sig })).body).toEqual({ status: "pending", amount: 2050 });
    verifyAnswer = () => ({ status: 200, body: { status: true, data: { status: "failed", amount: 205000 } } });
    expect((await get({ ref: REF, sig })).body).toEqual({ status: "failed", amount: 2050 });
    verifyAnswer = () => ({ status: 404, body: { status: false, message: "Transaction reference not found" } });
    expect((await get({ ref: REF, sig })).body).toEqual({ status: "pending", amount: 0 });
    verifyAnswer = () => ({ status: 500, body: null });
    expect((await get({ ref: REF, sig })).code).toBe(503); // a problem on Paystack's side is "check again later", never "failed"
  });

  it("only GET is allowed", async () => {
    expect((await get(link(), "POST")).code).toBe(405);
  });
});
