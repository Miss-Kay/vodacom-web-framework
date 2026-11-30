/**
 * SITE PROFILE — every site-specific value lives in this one object.
 *
 * Adopting the framework for another operator (or another Vodacom market)
 * means writing a new profile plus page objects for that site's shop;
 * nothing else in the framework references Vodacom South Africa directly.
 */
export interface SiteProfile {
  /** Human name — used in logs, reports, and test titles. */
  name: string;
  /** Default base URL; the BASE_URL env var overrides it. */
  baseUrl: string;
  /** Entry path the journey launches from. */
  entryPath: string;
  /** Browser locale for the test context. */
  locale: string;
  /** Currency symbol prices are quoted in, used by the price assertions. */
  currencySymbol: string;

  /**
   * The shop is a Magento/Hyvä storefront mounted at /shop, while account,
   * login and eSIM live in a separate application at /cloud, and marketing
   * content sits at /vodacom. A customer crosses all three in one purchase,
   * so the paths are named here rather than scattered through page objects.
   */
  paths: {
    shop: string;
    dealBuilderLanding: string;
    dealBuilder: string;
    upgrade: string;
    cart: string;
    checkout: string;
    login: string;
  };

  /**
   * The deal builder keeps its entire state in the query string, e.g.
   *   ?connection=mobile&type=device&contract=new&step=plan&device=100021503
   * That makes every step addressable and assertable, which is what these
   * patterns are for.
   */
  dealBuilder: {
    /** Proves we reached the device step. */
    deviceStepPattern: RegExp;
    /** Proves we reached the plan step. */
    planStepPattern: RegExp;
    /** Proves we reached the add-ons step. */
    addOnStepPattern: RegExp;
  };

  /** Proves the checkout application gate was reached (see CheckoutPage). */
  checkoutUrlPattern: RegExp;

  /**
   * Query parameters that change between page loads without changing where
   * the link goes, stripped when computing a link's baseline identity.
   *
   * Without this the link baseline churns on every run and its failures stop
   * meaning anything. The header "Log in" link is the clearest case: it
   * carries `vod-web-redirect`, a base64 copy of the page you came from, so
   * the same control produces a different URL on every page and the diff
   * reports it as one journey lost and one journey gained, every time.
   * The campaign parameters do the same thing more quietly.
   *
   * Only the baseline KEY is normalised. Links are still fetched at their
   * full URL, so a redirect that only breaks with the campaign parameter
   * attached is still caught.
   */
  volatileQueryParams: string[];

  /**
   * Links whose PRESENCE is merchandising rather than structure.
   *
   * volatileQueryParams above fixes links that change identity between runs.
   * This fixes the other half: links that legitimately come and go. The shop
   * home is mostly a campaign surface — promo tiles, "Save up to R2,700"
   * banners, hero cards pointing at whichever deal is running this week — and
   * the baseline cannot tell "the campaign ended" from "a journey was lost".
   *
   * It called every rotation a lost journey, so the suite went red on 28
   * September, 1 October and 4 October with 11 missing links that were all
   * expired promotions and retired deal SKUs. Nothing was broken. A check
   * that cries wolf on every campaign change is a check nobody reads, and
   * the real regression it exists to catch would have scrolled past with it.
   *
   * A link matching one of these is reported when it disappears, never
   * failed. Everything else — the nav, the footer, the category pages, the
   * account and login paths, the deal builder — is structure, and its
   * disappearance still fails the run.
   */
  volatileLinkPatterns: RegExp[];

  /**
   * Signatures of the site's bot-protection / "access restricted"
   * interstitial — the URL it redirects to, and text unique to the page.
   * When a request is served this page, the test skips rather than
   * false-failing. See BasePage.isBotBlocked().
   *
   * NB: unverified. Vodacom served an automated browser normally from a
   * residential IP during development, so no real block page has been
   * observed. The generic pattern below is a safety net for datacenter CI
   * runners; replace it with the real signature the first time a run is
   * blocked, and delete it if Vodacom never blocks.
   */
  botBlockUrlPattern?: RegExp;
  botBlockPattern?: RegExp;
}

/**
 * Vodacom South Africa — the active target.
 *
 * Every journey in this suite is READ-ONLY. It browses the public shop and
 * stops at the first gate that would take personal data or send an SMS:
 *   - the checkout stops at the "Start your application" form and never
 *     enters an ID number (CheckoutPage refuses to, by design)
 *   - the upgrade flow stops at the eligibility form and never submits a
 *     cellphone number, so no customer is ever sent an OTP
 * It never signs in, never adds a payment method, and never places an order.
 */
export const vodacomSA: SiteProfile = {
  name: 'Vodacom SA',
  baseUrl: 'https://www.vodacom.co.za',
  entryPath: '/shop/',
  locale: 'en-ZA',
  currencySymbol: 'R',

  paths: {
    shop: '/shop/',
    dealBuilderLanding: '/shop/deal-builder/landing',
    dealBuilder: '/shop/deal-builder',
    upgrade: '/shop/upgrade',
    cart: '/shop/checkout/cart/index/',
    checkout: '/shop/checkout',
    login: '/cloud/digital/login',
  },

  dealBuilder: {
    deviceStepPattern: /[?&]step=device\b/i,
    planStepPattern: /[?&]step=plan\b/i,
    addOnStepPattern: /[?&]step=addOn\b/i,
  },

  checkoutUrlPattern: /\/shop\/checkout(\?|$|\/)/i,

  volatileQueryParams: ['vod-web-redirect', 'icmp', 'linkpos', 'cid', 'cmp'],

  volatileLinkPatterns: [
    // A product or deal DETAIL page: one path segment under /shop/ that is
    // not one of the shop's own sections. That one rule covers all three
    // shapes the catalogue uses — numeric catalogue IDs (/shop/100021503),
    // deal codes (/shop/DV6ID09175) and readable slugs
    // (/shop/honor-x6d-4-256gb-5g) — and campaign landing pages like
    // /shop/device-fest, which end with their campaign.
    //
    // The negative lookahead is what keeps the check meaningful: section
    // listings (/shop/all-products/audio, /shop/all-deals/double-deals),
    // the deal builder, upgrade and checkout all stay structural, so a nav
    // entry disappearing still fails the run.
    //
    // Matching on `price_type=` instead would have been wrong: category
    // listings carry it too (/shop/all-products/audio?price_type=once-off),
    // so it would have silently unguarded the whole category nav.
    /\/shop\/(?!(?:all-products|all-deals|deal-builder|upgrade|homeinternet|online-exclusives|checkout|customer|hyva)(?:\/|\?|$))[a-z0-9][a-z0-9-]*(?:\?|$)/i,
    // A listing filtered to one campaign. The listing itself is structure and
    // is covered separately; the campaign filter on it is not.
    /[?&]promotion_tag=/i,
  ],

  botBlockUrlPattern: undefined,
  botBlockPattern: /access denied|request blocked|unusual traffic|are you a robot/i,
};

/** The profile the suite runs against. */
export const site: SiteProfile = vodacomSA;
