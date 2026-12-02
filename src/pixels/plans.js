/**
 * Memora Pixels pricing: the one place credits, plans and costs are defined.
 *
 * The UI reads this file, and the server must read the same numbers when it
 * charges for a render, so a price shown is always the price paid.
 *
 * COST BASIS (checked 2026-12-01, comparison sites quoting BytePlus ModelArk
 * list prices for Seedance 2.5, text/image input, no reference video):
 *   480p  $0.1028 per second
 *   720p  $0.2311 per second
 *   1080p $0.5686 per second
 * BytePlus bills per token; these per-second figures assume 24 fps. Re-check
 * the BytePlus console before launch and whenever they change prices.
 */

export const USD_TO_NGN = 1550; // Planning rate. Review monthly; reprice if it moves >8%.
export const VAT = 0.075; // Nigerian VAT, included in every naira price shown.

export const SEEDANCE_USD_PER_SEC = { draft: 0.1028, hd: 0.2311, fhd: 0.5686 };

/**
 * Credits per second of video. Chosen so one credit never costs us more than
 * about $0.058 at any quality, which keeps every plan's worst-case margin
 * (all credits spent at the most expensive rate) above 40%.
 */
export const QUALITY = {
  draft: { id: "draft", label: "Draft", res: "480p", creditsPerSec: 2, note: "Cheap preview to test your idea" },
  hd: { id: "hd", label: "HD", res: "720p", creditsPerSec: 4, note: "Good for WhatsApp and TikTok" },
  fhd: { id: "fhd", label: "Full HD", res: "1080p", creditsPerSec: 10, note: "Best for ads and YouTube" },
};

/** Finishing a draft reuses its seed and prompt, so you pay only the difference. */
export function creditCost({ quality = "draft", seconds = 5, finishingDraftOf = null }) {
  const full = QUALITY[quality].creditsPerSec * seconds;
  if (!finishingDraftOf) return full;
  return Math.max(0, full - QUALITY[finishingDraftOf].creditsPerSec * seconds);
}

export const PLANS = [
  {
    id: "free",
    name: "Free",
    priceNgn: 0,
    credits: 10,
    oneOff: true,
    tagline: "Try it once",
    perks: ["10 credits once (5 seconds of draft)", "480p drafts with watermark", "Script Studio: 3 scripts a day"],
  },
  {
    id: "starter",
    name: "Starter",
    priceNgn: 9900,
    credits: 50,
    tagline: "For your first videos",
    perks: ["50 credits every month", "Up to 720p, no watermark", "Script Studio: 20 scripts a day", "2 saved Cast characters"],
  },
  {
    id: "creator",
    name: "Creator",
    priceNgn: 24900,
    credits: 135,
    popular: true,
    tagline: "For weekly posting",
    perks: ["135 credits every month", "Up to 1080p", "Unlimited scripts and storyboards", "Voice-over in 5 languages", "Brand kit and end cards"],
  },
  {
    id: "pro",
    name: "Professional",
    priceNgn: 59000,
    credits: 320,
    tagline: "For businesses and agencies",
    perks: ["320 credits every month", "Priority queue", "10 Cast characters", "Fix one shot without redoing the video", "Unused credits roll over 1 month"],
  },
  {
    id: "studio",
    name: "Studio",
    priceNgn: 149000,
    credits: 820,
    tagline: "For teams",
    perks: ["820 credits every month", "3 team seats", "Shared Cast and brand kits", "API access", "Dedicated support"],
  },
];

export const TOP_UPS = [
  { id: "t20", credits: 20, priceNgn: 4900 },
  { id: "t60", credits: 60, priceNgn: 13900 },
  { id: "t150", credits: 150, priceNgn: 32000 },
];

/** Paystack local card fee: 1.5% + N100 (N100 waived under N2,500), capped at N2,000. */
export function paystackFee(ngn) {
  if (!ngn) return 0;
  const fee = ngn * 0.015 + (ngn >= 2500 ? 100 : 0);
  return Math.min(fee, 2000);
}

/** Worst case: every credit spent at the costliest per-credit rate. */
export const WORST_USD_PER_CREDIT = Math.max(
  ...Object.entries(QUALITY).map(([k, q]) => SEEDANCE_USD_PER_SEC[k] / q.creditsPerSec)
);

/** Storage, delivery (R2), script-writing model calls and database, per paid credit. */
export const OVERHEAD_NGN_PER_CREDIT = 4;

export function planMargin(plan) {
  const net = plan.priceNgn / (1 + VAT);
  const generation = plan.credits * WORST_USD_PER_CREDIT * USD_TO_NGN;
  const cost = generation + paystackFee(plan.priceNgn) + plan.credits * OVERHEAD_NGN_PER_CREDIT;
  return { net, cost, profit: net - cost, margin: net ? (net - cost) / net : 0 };
}

export const naira = (n) => "₦" + Math.round(n).toLocaleString("en-NG");
