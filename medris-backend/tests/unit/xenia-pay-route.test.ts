import express from "express";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { legacyApi } from "../../src/routes/legacy.js";

// The backend serves GET /api/xenia-pay (api/xenia-pay.js has no other host).
describe("GET /api/xenia-pay on the backend", () => {
  afterEach(() => {
    delete process.env.XS_PAY_SHARED_SECRET;
  });

  it("reaches the payment handler", async () => {
    process.env.XS_PAY_SHARED_SECRET = "x".repeat(40);
    const app = express().use("/api", legacyApi());
    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const r = await fetch(`http://127.0.0.1:${port}/api/xenia-pay?ref=nope&sig=nope`);
      expect(r.status).toBe(401);
      expect(await r.json()).toEqual({ error: "Bad signature." });
    } finally {
      server.close();
    }
  });
});
