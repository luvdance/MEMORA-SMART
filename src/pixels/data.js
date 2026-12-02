/**
 * Sample account data so every screen can be reviewed before the backend
 * exists. Replace with Firestore reads (see the data model in api notes).
 */

export const ACCOUNT = {
  plan: "pro",
  credits: 150,
  renewsOn: "Dec 28, 2026",
  priority: true,
};

export const VIDEOS = [
  { id: "v1", title: "Modern City Vibes", kind: "city", length: 12, date: "Nov 28, 2026", res: "1080p", ratio: "16:9", status: "ready" },
  { id: "v2", title: "Beach Paradise", kind: "beach", length: 10, date: "Nov 27, 2026", res: "720p", ratio: "9:16", status: "ready" },
  { id: "v3", title: "Work Smart", kind: "desk", length: 15, date: "Nov 26, 2026", res: "1080p", ratio: "16:9", status: "ready" },
  { id: "v4", title: "Happy Moment", kind: "people", length: 14, date: "Nov 24, 2026", res: "720p", ratio: "1:1", status: "ready" },
  { id: "v5", title: "Third Mainland at Night", kind: "night", length: 10, date: "Nov 30, 2026", res: "480p", ratio: "9:16", status: "draft" },
  { id: "v6", title: "Headphones Launch Ad", kind: "studio", length: 8, date: "Dec 1, 2026", res: "1080p", ratio: "16:9", status: "rendering", progress: 64 },
];

export const TEMPLATES = [
  { id: "promo", title: "Marketing Promo", kind: "desk", icon: "Megaphone", prompt: "A bold 10-second promo for my product, fast cuts, upbeat feel" },
  { id: "product", title: "Product Showcase", kind: "studio", icon: "Cube", prompt: "A slow 360° turn of the product on a dark set with soft spotlight" },
  { id: "edu", title: "Educational Video", kind: "people", icon: "GraduationCap", prompt: "A friendly teacher explains one idea with simple on-screen labels" },
  { id: "reel", title: "Social Media Reel", kind: "beach", icon: "DeviceMobile", prompt: "A vertical reel with a hook in the first second, made for TikTok" },
  { id: "cine", title: "Cinematic Scene", kind: "mountains", icon: "FilmSlate", prompt: "A slow drone shot over misty mountains at golden hour" },
];

export const LEDGER = [
  { id: "l1", date: "Dec 1, 2026", label: "Headphones Launch Ad · 1080p · 8s", amount: -80 },
  { id: "l2", date: "Nov 30, 2026", label: "Third Mainland at Night · draft · 10s", amount: -20 },
  { id: "l3", date: "Nov 29, 2026", label: "Refund: render failed safety check", amount: 40, refund: true },
  { id: "l4", date: "Nov 29, 2026", label: "Cinematic Scene · 1080p · 4s", amount: -40 },
  { id: "l5", date: "Nov 28, 2026", label: "Modern City Vibes · finished from draft", amount: -96 },
  { id: "l6", date: "Nov 28, 2026", label: "Professional plan renewed", amount: 320, plan: true },
];

export const CAST = [
  { id: "c1", name: "Ada", role: "Brand presenter", kind: "people" },
  { id: "c2", name: "Kobo the robot", role: "Mascot", kind: "studio" },
];

export const LANGUAGES = ["English", "Nigerian Pidgin", "Yoruba", "Igbo", "Hausa"];

/** What Script Studio returns. The real one comes from /api/pixels?action=script. */
export function sampleScript(idea, scenes = 4) {
  const topic = idea.trim() || "a new small chops brand in Lagos";
  const beats = [
    { title: "Hook", shot: "Close-up, fast push-in", line: `Hungry? Wait until you see ${topic}.`, kind: "people" },
    { title: "Problem", shot: "Wide shot, busy street", line: "Long queues. Cold food. Nobody has time for that.", kind: "city" },
    { title: "Answer", shot: "Slow pan across the product", line: "Fresh, hot and at your door in thirty minutes.", kind: "studio" },
    { title: "Proof", shot: "Handheld, smiling customers", line: "Over two thousand happy orders this month.", kind: "beach" },
    { title: "Call to action", shot: "Logo end card", line: "Order today. Tap the link in our bio.", kind: "night" },
  ];
  return beats.slice(0, scenes).map((b, i) => ({ ...b, id: `s${i + 1}`, seconds: i === 0 ? 3 : 4 }));
}
