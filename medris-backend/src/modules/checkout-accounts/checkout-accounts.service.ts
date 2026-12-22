import type { DataContext, Identity } from "../../database/context.js";
import { AccessRepository } from "../../database/repositories/access.repository.js";
import { NotificationWriter } from "../../database/repositories/notification-writer.repository.js";
import { CheckoutAccountsRepository } from "../../database/repositories/checkout-accounts.repository.js";
import { badRequest, forbidden, notReadyIfMissing } from "../../shared/errors/app-error.js";

/** The apps Levromart's checkout can take payments for (migration 0088). */
export const CHECKOUT_APPS: Record<string, string> = { xenia_sprint: "Xenia Sprint" };

function need(me: Identity | null): Identity {
  if (!me) throw forbidden("Please sign in.");
  return me;
}

/**
 * Checkout accounts: the Paystack sub-account an outside app's payments are paid into (for Xenia Sprint, the money goes
 * straight to that sub-account's bank, Levromart keeps nothing). Admins can see them; only a super admin can change them.
 * No secret is stored: only the sub-account code (ACCT_...).
 */
export class CheckoutAccountsService {
  constructor(private readonly db: () => DataContext) {}

  async list(me: Identity | null) {
    const user = need(me);
    return this.ready(() =>
      this.db().asService(async (tx) => {
        if (!(await new AccessRepository(tx).isAdmin(user.userId))) throw forbidden("Admin access required.");
        const accounts = await new CheckoutAccountsRepository(tx).list();
        return { accounts, apps: Object.entries(CHECKOUT_APPS).map(([app_key, label]) => ({ app_key, label })) };
      }),
    );
  }

  async set(me: Identity | null, input: { appKey: string | null; subaccountCode: string | null; active: boolean | null }) {
    const user = need(me);
    const appKey = String(input.appKey ?? "").trim();
    const code = String(input.subaccountCode ?? "").trim();
    const label = CHECKOUT_APPS[appKey];
    if (!label) throw badRequest("Choose the app.");
    if (!/^ACCT_[A-Za-z0-9]{6,40}$/.test(code)) throw badRequest("A sub-account code looks like ACCT_xxxxxxxxxxxx. Copy it from Paystack > Settings > Subaccounts.");
    const active = input.active !== false;
    return this.ready(() =>
      this.db().asService(async (tx) => {
        const access = new AccessRepository(tx);
        if (!(await access.isSuperAdmin(user.userId))) throw forbidden("Only the super admin can change checkout accounts.");
        const repo = new CheckoutAccountsRepository(tx);
        const before = await repo.codeOf(appKey);
        await repo.save(appKey, label, code, active, user.userId);
        const what = before ? (before === code ? (active ? "switched on" : "switched off") : "changed") : "added";
        await new NotificationWriter(tx).notifyAdmins("Checkout account " + what, `${label}: checkout account ${what} (ends ${code.slice(-4)}).`, "adminPayments", null, user.userId);
        return { ok: true, app_key: appKey, label, subaccount_code: code, active };
      }),
    );
  }

  private async ready<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (err) {
      throw notReadyIfMissing(err, "Checkout accounts");
    }
  }
}
