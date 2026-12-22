import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router, type Request, type Response } from "express";

/**
 * GET /api/xenia-pay - Xenia Sprint's payments through Levromart's checkout. The logic is in api/xenia-pay.js (it has
 * the (req, res) shape Express already provides); this server runs that file, the same way it runs api/chat.js for Levi,
 * because the site no longer runs on Vercel.
 */

type Handler = (req: Request, res: Response) => Promise<void> | void;

function findFile(): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "..", "..", "..", "..", "api", "xenia-pay.js"), // medris-backend/{src,dist}/modules/xenia-pay -> repository root
    path.resolve(process.cwd(), "api", "xenia-pay.js"),
    path.resolve(process.cwd(), "..", "api", "xenia-pay.js"),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

export function xeniaPayRouter(): Router {
  const file = findFile();
  const handler = file ? (createRequire(file)(file) as Handler) : null;
  const router = Router();
  router.all("/xenia-pay", async (req, res) => {
    if (handler) return handler(req, res);
    res.status(503).json({ error: "Payments for this app are not switched on yet." });
  });
  return router;
}
