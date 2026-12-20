import { PaymentsAdminService } from "./modules/payments-admin/payments-admin.service.js";
import { VendorFeesService } from "./modules/vendor-fees/vendor-fees.service.js";
import { RefundsService } from "./modules/refunds/refunds.service.js";
import { VendorPayoutsService } from "./modules/vendor-payouts/vendor-payouts.service.js";
import { CancellationsService } from "./modules/cancellations/cancellations.service.js";
import { BuyerWalletService } from "./modules/buyer-wallet/buyer-wallet.service.js";
import { WalletService } from "./modules/wallet/wallet.service.js";
import { WalletPinService } from "./modules/wallet/wallet-pin.service.js";
import { CheckoutAccountsService } from "./modules/checkout-accounts/checkout-accounts.service.js";
import { PlatformWalletService } from "./modules/platform-wallet/platform-wallet.service.js";
import { ProductSuspensionService } from "./modules/setup-status/product-suspension.service.js";
import { SetupStatusService } from "./modules/setup-status/setup-status.service.js";
import { WithdrawalsService } from "./modules/withdrawals/withdrawals.service.js";
import { loadConfig, type AppConfig } from "./config/app-config.js";
import type { DataContext } from "./database/context.js";
import { getDataContext } from "./database/index.js";
import { createLogger, type Logger } from "./lib/logger.js";
import { RateLimiter, RedisRateLimitStore } from "./lib/rate-limit.js";
import { ResponseCache, TieredCache, type CacheStore } from "./lib/response-cache.js";
import { RedisLink, type RedisLike } from "./integrations/redis.js";
import { SupabaseAccessTokenVerifier, type AccessTokenVerifier } from "./modules/auth/access-token.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { createGoogleSignIn, type GoogleSignIn } from "./modules/auth/google-oidc.js";
import { createSessionService, type SessionService } from "./modules/auth/session.service.js";
import { CartService } from "./modules/cart/cart.service.js";
import { CatalogueService } from "./modules/catalogue/catalogue.service.js";
import { FavoritesService } from "./modules/favorites/favorites.service.js";
import { FollowsService } from "./modules/follows/follows.service.js";
import { HealthService } from "./modules/health/health.service.js";
import { NotificationsService } from "./modules/notifications/notifications.service.js";
import { UsersService } from "./modules/users/users.service.js";
import { FilesService } from "./modules/files/files.service.js";
import { LiveService } from "./modules/live/live.service.js";
import { ListingsService } from "./modules/listings/listings.service.js";
import { RequestsService } from "./modules/requests/requests.service.js";
import { CarouselService } from "./modules/carousel/carousel.service.js";
import { SupportService } from "./modules/support/support.service.js";
import { AdminDashboardService } from "./modules/admin-dashboard/admin-dashboard.service.js";
import { BlocksService } from "./modules/blocks/blocks.service.js";
import { ScheduledJobsService } from "./modules/scheduled-jobs/scheduled-jobs.service.js";
import { PayoutAccountsService } from "./modules/payout-accounts/payout-accounts.service.js";
import { PaystackCheckoutService } from "./modules/paystack-checkout/paystack-checkout.service.js";
import { PaystackWebhookService } from "./modules/paystack-webhook/paystack-webhook.service.js";
import { CommissionService } from "./modules/commission/commission.service.js";
import { PaymentClaimsService } from "./modules/payment-claims/payment-claims.service.js";
import { CheckoutService } from "./modules/checkout/checkout.service.js";
import { OrderActionsService } from "./modules/order-actions/order-actions.service.js";
import { CampusService } from "./modules/campus/campus.service.js";
import { AdminVendorsService } from "./modules/admin-vendors/admin-vendors.service.js";
import { ShopsService } from "./modules/shops/shops.service.js";
import { ServiceOffersService } from "./modules/service-offers/service-offers.service.js";
import { PointsService } from "./modules/points/points.service.js";
import { PresenceService } from "./modules/presence/presence.service.js";
import { CallsService } from "./modules/calls/calls.service.js";
import { ConversationsService } from "./modules/conversations/conversations.service.js";
import { ProductsService } from "./modules/products/products.service.js";
import { AdminUsersService } from "./modules/admin-users/admin-users.service.js";
import { AccountService } from "./modules/account/account.service.js";
import { AssistantService } from "./modules/assistant/assistant.service.js";
import { SuggestionsService } from "./modules/suggestions/suggestions.service.js";
import { EngagementService } from "./modules/engagement/engagement.service.js";
import type { DataApiUpstream } from "./modules/data-api/data-api.proxy.js";

/**
 * The application's services, created once per process and handed to every
 * request (res.locals.services). Tests pass overrides - a PGlite-backed
 * DataContext, a fixed token verifier - instead of reaching for globals.
 *
 * Layers: controllers (HTTP) -> services (rules, which role a query runs as)
 * -> repositories (SQL). Feature services below are built from the
 * infrastructure above them, so an overridden `data` reaches all of them.
 */
export interface AppServices {
  config: AppConfig;
  logger: Logger;
  /** The database. Throws a 503 error when DATABASE_URL is not configured. */
  data(): DataContext;
  accessTokens: AccessTokenVerifier;
  sessions: SessionService;
  google: GoogleSignIn | null;
  rateLimiter: RateLimiter;
  /** Public answers kept for a few seconds (RESPONSE_CACHE_ENABLED): memory, then Redis when configured; null when off. */
  responseCache: CacheStore | null;
  /** Redis (REDIS_URL / REDISCLOUD_URL), or null when not configured. Never required: everything falls back to memory. */
  redis: RedisLike | null;

  // Feature services (/api/v1)
  health: HealthService;
  auth: AuthService;
  users: UsersService;
  catalogue: CatalogueService;
  cart: CartService;
  favorites: FavoritesService;
  follows: FollowsService;
  notifications: NotificationsService;
  files: FilesService;
  live: LiveService;
  listings: ListingsService;
  requests: RequestsService;
  carousel: CarouselService;
  support: SupportService;
  adminDashboard: AdminDashboardService;
  blocks: BlocksService;
  scheduledJobs: ScheduledJobsService;
  paystackWebhook: PaystackWebhookService;
  payoutAccounts: PayoutAccountsService;
  vendorPayouts: VendorPayoutsService;
  withdrawals: WithdrawalsService;
  setupStatus: SetupStatusService;
  productSuspension: ProductSuspensionService;
  buyerWallet: BuyerWalletService;
  wallet: WalletService;
  walletPin: WalletPinService;
  platformWallet: PlatformWalletService;
  checkoutAccounts: CheckoutAccountsService;
  cancellations: CancellationsService;
  refunds: RefundsService;
  vendorFees: VendorFeesService;
  paymentsAdmin: PaymentsAdminService;
  paystackCheckout: PaystackCheckoutService;
  commission: CommissionService;
  paymentClaims: PaymentClaimsService;
  checkout: CheckoutService;
  orderActions: OrderActionsService;
  campus: CampusService;
  adminVendors: AdminVendorsService;
  shops: ShopsService;
  serviceOffers: ServiceOffersService;
  points: PointsService;
  presence: PresenceService;
  calls: CallsService;
  conversations: ConversationsService;
  products: ProductsService;
  adminUsers: AdminUsersService;
  account: AccountService;
  assistant: AssistantService;
  suggestions: SuggestionsService;
  engagement: EngagementService;
  /** The data API's PostgREST (/rest/v1), when this server runs one (server.ts). */
  dataApi: DataApiUpstream | null;
}

export function createServices(overrides: Partial<AppServices> = {}): AppServices {
  const config = overrides.config ?? loadConfig();
  const logger = overrides.logger ?? createLogger({ level: config.logLevel, base: { service: "medris-backend" } });
  const defaultData = (() => getDataContext(config)) as (() => DataContext) & { isDefault?: boolean };
  defaultData.isDefault = true;
  const data = overrides.data ?? defaultData;
  const accessTokens =
    overrides.accessTokens ??
    new SupabaseAccessTokenVerifier({
      supabaseUrl: config.supabase.url,
      anonKey: config.supabase.anonKey,
      jwtSecret: config.supabase.jwtSecret,
      issuer: config.supabase.jwtIssuer,
      audience: config.supabase.jwtAudience,
    });
  const sessions = overrides.sessions ?? createSessionService(config, data);
  const google = overrides.google !== undefined ? overrides.google : createGoogleSignIn(config);
  // Not in tests: they must not depend on (or fill) a Redis that happens to be configured on the machine.
  const redis = overrides.redis !== undefined ? overrides.redis : config.redis.url && config.env !== "test" ? new RedisLink(config.redis.url, logger) : null;
  const rateLimiter = overrides.rateLimiter ?? new RateLimiter(redis ? new RedisRateLimitStore(redis) : undefined);
  const responseCache =
    overrides.responseCache !== undefined ? overrides.responseCache : config.responseCache.enabled ? (redis ? new TieredCache(redis) : new ResponseCache()) : null;

  const walletPin = overrides.walletPin ?? new WalletPinService(data);

  return {
    config,
    logger,
    data,
    accessTokens,
    sessions,
    google,
    rateLimiter,
    responseCache,
    redis,
    health: overrides.health ?? new HealthService(config, data, redis),
    auth: overrides.auth ?? new AuthService({ config, data, sessions, google, rateLimiter }),
    users: overrides.users ?? new UsersService(data),
    catalogue: overrides.catalogue ?? new CatalogueService(data),
    cart: overrides.cart ?? new CartService(data),
    favorites: overrides.favorites ?? new FavoritesService(data),
    follows: overrides.follows ?? new FollowsService(data),
    notifications: overrides.notifications ?? new NotificationsService(data),
    files: overrides.files ?? new FilesService(data),
    live: overrides.live ?? new LiveService(data, (token) => accessTokens.verify(token)),
    listings: overrides.listings ?? new ListingsService(data),
    requests: overrides.requests ?? new RequestsService(data),
    carousel: overrides.carousel ?? new CarouselService(data),
    support: overrides.support ?? new SupportService(data),
    adminDashboard: overrides.adminDashboard ?? new AdminDashboardService(data),
    blocks: overrides.blocks ?? new BlocksService(data),
    scheduledJobs: overrides.scheduledJobs ?? new ScheduledJobsService(data),
    paystackWebhook: overrides.paystackWebhook ?? new PaystackWebhookService(data),
    payoutAccounts: overrides.payoutAccounts ?? new PayoutAccountsService(data),
    vendorPayouts: overrides.vendorPayouts ?? new VendorPayoutsService(data),
    withdrawals: overrides.withdrawals ?? new WithdrawalsService(data, walletPin),
    setupStatus: overrides.setupStatus ?? new SetupStatusService(data),
    productSuspension: overrides.productSuspension ?? new ProductSuspensionService(data),
    buyerWallet: overrides.buyerWallet ?? new BuyerWalletService(data),
    wallet: overrides.wallet ?? new WalletService(data, config.paystack.checkoutEnabled, walletPin),
    walletPin,
    platformWallet: overrides.platformWallet ?? new PlatformWalletService(data),
    checkoutAccounts: overrides.checkoutAccounts ?? new CheckoutAccountsService(data),
    refunds: overrides.refunds ?? new RefundsService(data),
    cancellations: overrides.cancellations ?? new CancellationsService(data),
    paymentsAdmin: overrides.paymentsAdmin ?? new PaymentsAdminService(data),
    vendorFees: overrides.vendorFees ?? new VendorFeesService(data, config.paystack.checkoutEnabled),
    paystackCheckout: overrides.paystackCheckout ?? new PaystackCheckoutService(data, config.paystack.checkoutEnabled),
    commission: overrides.commission ?? new CommissionService(data),
    paymentClaims: overrides.paymentClaims ?? new PaymentClaimsService(data),
    checkout: overrides.checkout ?? new CheckoutService(data, config.payAfterDelivery),
    orderActions: overrides.orderActions ?? new OrderActionsService(data),
    campus: overrides.campus ?? new CampusService(data),
    adminVendors: overrides.adminVendors ?? new AdminVendorsService(data),
    shops: overrides.shops ?? new ShopsService(data),
    serviceOffers: overrides.serviceOffers ?? new ServiceOffersService(data),
    points: overrides.points ?? new PointsService(data),
    presence: overrides.presence ?? new PresenceService(data),
    calls: overrides.calls ?? new CallsService(data),
    conversations: overrides.conversations ?? new ConversationsService(data),
    products: overrides.products ?? new ProductsService(data),
    adminUsers: overrides.adminUsers ?? new AdminUsersService(data),
    account: overrides.account ?? new AccountService(data),
    assistant: overrides.assistant ?? new AssistantService(data),
    suggestions: overrides.suggestions ?? new SuggestionsService(data),
    engagement: overrides.engagement ?? new EngagementService(data),
    dataApi: overrides.dataApi ?? null,
  };
}
