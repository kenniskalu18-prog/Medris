// Xenia Sprint payments through Levromart's checkout. ONE function (the deployment is limited to 12), two jobs:
//
//   START   GET /api/xenia-pay?ref=&amount=&item=&email=&return=&sig=            (the page levromart.com/xenia-pay calls it)
//           Checks the signature Xenia Sprint's server made, then starts a Paystack payment that is paid straight into
//           Xenia Sprint's own sub-account (so Levromart keeps nothing), and sends the player to Paystack's checkout.
//           With &json=1 it answers {"url": "..."} (the page follows it); without, it redirects.
//   STATUS  GET /api/xenia-pay?ref=&sig=                                          (Xenia Sprint's server asks this)
//           Asks Paystack what happened to that payment: {"status":"success"|"pending"|"failed","amount":<naira>}.
//
// Signatures: HMAC-SHA256, lowercase hex, with the shared secret XS_PAY_SHARED_SECRET (the same value on both servers).
//   start:  "ref|amount|item|email|return"        status: "ref"
// The sub-account code comes from the admin console (table external_checkout_accounts); XS_SUBACCOUNT_CODE is only a
// fallback. Nothing secret is ever sent in a link, logged, or stored in the database.
const crypto = require("crypto");

const APP_KEY = "xenia_sprint";
const REF = /^xs_[0-9a-f]{32}$/;
const ITEM = /^[a-z0-9_]{1,40}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const MIN_NAIRA = 100;
const MAX_NAIRA = 200000;

function hmacHex(text, secret) {
  return crypto.createHmac("sha256", secret).update(String(text), "utf8").digest("hex");
}
function sameSig(a, b) {
  const x = Buffer.from(String(a || ""), "utf8");
  const y = Buffer.from(String(b || ""), "utf8");
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function one(v) { return Array.isArray(v) ? v[0] : v; }

async function subaccountCode() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    try {
      const r = await fetch(`${url.replace(/\/$/, "")}/rest/v1/external_checkout_accounts?app_key=eq.${APP_KEY}&active=eq.true&select=subaccount_code&limit=1`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
      if (r.ok) {
        const rows = await r.json();
        if (rows && rows[0] && /^ACCT_[A-Za-z0-9]{6,40}$/.test(rows[0].subaccount_code)) return rows[0].subaccount_code;
      }
    } catch (_) { /* fall back below */ }
  }
  const fallback = String(process.env.XS_SUBACCOUNT_CODE || "").trim();
  return /^ACCT_[A-Za-z0-9]{6,40}$/.test(fallback) ? fallback : null;
}

async function paystack(path, init) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not configured on this deployment.");
  const r = await fetch("https://api.paystack.co" + path, { ...init, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" } });
  let body = null;
  try { body = await r.json(); } catch (_) { /* not json */ }
  return { http: r.status, body };
}

function fail(res, code, message) { res.status(code).json({ error: message }); }

async function status(req, res, secret) {
  const ref = String(one(req.query.ref) || "");
  if (!REF.test(ref) || !sameSig(one(req.query.sig), hmacHex(ref, secret))) return fail(res, 401, "Bad signature.");
  let out;
  try { out = await paystack(`/transaction/verify/${encodeURIComponent(ref)}`, { method: "GET" }); }
  catch (err) { console.error("[xenia-pay] status:", err && err.message); return fail(res, 503, "Could not check the payment."); }
  if (out.http === 404 || !out.body || !out.body.data) {
    // Paystack does not know the payment (the player has not reached the checkout yet), or answered something unusable
    if (out.http === 404 || (out.body && out.body.status === false && /not found/i.test(String(out.body.message || "")))) return res.status(200).json({ status: "pending", amount: 0 });
    return fail(res, 503, "Could not check the payment.");
  }
  const d = out.body.data;
  const amount = Math.round(Number(d.amount || 0)) / 100;
  const meta = d.metadata && typeof d.metadata === "object" ? d.metadata : {};
  if (d.status === "success") {
    // only a payment that was started for Xenia Sprint, in naira, counts
    if (meta.app !== APP_KEY || String(d.currency || "NGN") !== "NGN") return res.status(200).json({ status: "failed", amount });
    return res.status(200).json({ status: "success", amount });
  }
  if (d.status === "failed" || d.status === "reversed") return res.status(200).json({ status: "failed", amount });
  return res.status(200).json({ status: "pending", amount });
}

async function start(req, res, secret) {
  const q = req.query;
  const ref = String(one(q.ref) || ""), item = String(one(q.item) || ""), email = String(one(q.email) || ""), ret = String(one(q.return) || "");
  const amount = Number(one(q.amount));
  if (!REF.test(ref) || !ITEM.test(item) || !EMAIL.test(email) || !Number.isInteger(amount) || amount < MIN_NAIRA || amount > MAX_NAIRA) return fail(res, 400, "This payment link is not valid.");
  let returnUrl;
  try { returnUrl = new URL(ret); } catch (_) { return fail(res, 400, "This payment link is not valid."); }
  if (returnUrl.protocol !== "https:" || ret.length > 500) return fail(res, 400, "This payment link is not valid.");
  const expected = hmacHex(`${ref}|${amount}|${item}|${email}|${ret}`, secret);
  if (!sameSig(one(q.sig), expected)) return fail(res, 401, "This payment link is not valid. Please go back to the app and try again.");

  const code = await subaccountCode();
  if (!code) return fail(res, 503, "Payments for this app are not switched on yet.");

  let out;
  try {
    out = await paystack("/transaction/initialize", {
      method: "POST",
      body: JSON.stringify({
        email, amount: amount * 100, currency: "NGN", reference: ref, callback_url: returnUrl.toString(),
        subaccount: code,      // the money is paid into this sub-account's bank
        bearer: "subaccount",  // and Paystack's fee is taken from that same money, not from Levromart
        metadata: { app: APP_KEY, item },
      }),
    });
  } catch (err) { console.error("[xenia-pay] start:", err && err.message); return fail(res, 503, "Could not start the payment. Please try again."); }

  const data = out.body && out.body.data;
  if (out.http === 200 && data && data.authorization_url) {
    if (String(one(q.json)) === "1") return res.status(200).json({ url: data.authorization_url });
    res.setHeader("Location", data.authorization_url); return res.status(302).end();
  }
  // the same reference twice is the same purchase, never a second charge: if it was already paid, just go back to the app
  if (/duplicate/i.test(String(out.body && out.body.message || ""))) {
    try {
      const v = await paystack(`/transaction/verify/${encodeURIComponent(ref)}`, { method: "GET" });
      if (v.body && v.body.data && v.body.data.status === "success") {
        if (String(one(q.json)) === "1") return res.status(200).json({ url: returnUrl.toString() });
        res.setHeader("Location", returnUrl.toString()); return res.status(302).end();
      }
    } catch (_) { /* fall through */ }
    return fail(res, 409, "This purchase was already started. Please go back to the app and tap Buy again.");
  }
  console.error("[xenia-pay] Paystack refused to start the payment:", out.http, out.body && out.body.message);
  return fail(res, 502, "Could not start the payment. Please try again.");
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.method !== "GET") { res.status(405).end(); return; }
  const secret = process.env.XS_PAY_SHARED_SECRET;
  if (!secret || secret.length < 32) return fail(res, 503, "Payments for this app are not switched on yet.");
  try {
    // a status check carries only ref + sig; a start carries the whole purchase
    if (req.query.amount === undefined && req.query.item === undefined) return await status(req, res, secret);
    return await start(req, res, secret);
  } catch (err) {
    console.error("[xenia-pay]", err && err.message);
    return fail(res, 500, "Something went wrong.");
  }
};
