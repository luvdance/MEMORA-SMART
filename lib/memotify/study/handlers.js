/**
 * /api/memotify/study* routes. SERVER ONLY. Merged into the route table in
 * ../handlers.js, so they share api/memotify.js and cost no extra function.
 */
import { store, whoIs } from "../store.js";
import { loadStudy, refreshStudy, STUDY_STALE_MS } from "./pool.js";
import { ADMISSIONS, RECURRING, windowStatus } from "../../../src/memotify/data/study.js";

const send = (res, status, payload) => res.status(status).json(payload);
const SAVES = "memotifyStudySaves";
const MAX_SAVES = 200;
const DAY = 86400000;

function bodyOf(req) {
  if (req.body && typeof req.body === "object") return req.body;
  try {
    return JSON.parse(req.body || "{}");
  } catch {
    return {};
  }
}

async function requireUser(req, res) {
  const who = await whoIs(req);
  if (who.uid) return who;
  if (who.error === "not_configured") {
    send(res, 503, { error: "The server is not configured yet.", reason: "server_config" });
    return null;
  }
  send(res, 401, { error: "Please sign in to continue.", reason: "auth_required" });
  return null;
}

function metaOf(meta) {
  if (!meta) return { checkedAt: null, stale: true, counts: null };
  return { checkedAt: meta.checkedAt, stale: Date.now() - meta.checkedAt > STUDY_STALE_MS, counts: meta.counts };
}

/** Soonest deadline first; calls with no stated deadline go last, newest first. */
const byDeadline = (a, b) =>
  (a.deadline || Infinity) - (b.deadline || Infinity) || (b.postedAt || 0) - (a.postedAt || 0);

/** Drop anything that closed since the last refresh. */
const stillOpen = (now) => (item) => !item.deadline || item.deadline >= now;

function cacheFor(res, meta) {
  res.setHeader(
    "Cache-Control",
    meta.stale ? "no-store" : "public, max-age=120, s-maxage=600, stale-while-revalidate=1800"
  );
}

/** GET ?board=scholarships|news. The whole board: a few hundred rows, filtered in the browser. */
async function study(req, res) {
  const board = req.query?.board;
  const pool = await loadStudy(store());
  const meta = metaOf(pool.meta);
  const now = Date.now();
  cacheFor(res, meta);
  if (board === "news") return send(res, 200, { items: pool.news || [], meta });
  if (board === "scholarships") {
    return send(res, 200, { items: (pool.scholarships || []).filter(stillOpen(now)).sort(byDeadline), meta });
  }
  return send(res, 400, { error: "Unknown board." });
}

/** The study desk summary, for the Study hub and the Memotify landing page. */
async function studyHome(req, res) {
  const pool = await loadStudy(store());
  const meta = metaOf(pool.meta);
  const now = Date.now();
  const open = (pool.scholarships || []).filter(stillOpen(now));
  const scholarshipsOnly = open.filter((item) => item.kind === "scholarship");
  const levelCount = (level) => open.filter((item) => item.levels.includes(level)).length;
  const windows = ADMISSIONS.map((w) => ({ id: w.id, ...windowStatus(w, now) }));

  cacheFor(res, meta);
  return send(res, 200, {
    scholarships: {
      total: open.length,
      fullyFunded: open.filter((item) => item.funding === "full").length,
      closingWeek: open.filter((item) => item.deadline && item.deadline - now <= 7 * DAY).length,
      newToday: open.filter((item) => now - item.firstSeen < DAY).length,
      levels: {
        postgraduate: levelCount("postgraduate"),
        undergraduate: levelCount("undergraduate"),
        secondary: levelCount("secondary"),
        programme: levelCount("programme"),
      },
      closingSoon: scholarshipsOnly.filter((item) => item.deadline).sort(byDeadline).slice(0, 5),
    },
    admissions: {
      open: windows.filter((w) => w.state === "open").length,
      soon: windows.filter((w) => w.state === "soon").length,
    },
    news: (pool.news || []).slice(0, 6),
    meta,
  });
}

async function studyRefresh(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  return send(res, 200, await refreshStudy(store()));
}

/* ── Saved deadlines (shown in the Tracker) ───────────────────────── */

const saveId = (uid, id) => `${uid}__${String(id).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80)}`;

/** What a save keeps, so the Tracker still works after the call leaves the board. */
async function snapshotOf(id) {
  if (id.startsWith("sc-")) {
    const pool = await loadStudy(store());
    const item = (pool.scholarships || []).find((s) => s.id === id);
    if (!item) return null;
    return { kind: "scholarship", title: item.title, deadline: item.deadline, place: item.place, url: item.url, levels: item.levels };
  }
  const window = ADMISSIONS.find((w) => w.id === id);
  if (window) {
    const status = windowStatus(window);
    return { kind: "admission", title: window.title, deadline: status.closes, place: window.country, url: window.url };
  }
  const programme = RECURRING.find((p) => p.id === id);
  if (programme) {
    const status = windowStatus(programme);
    return { kind: "recurring", title: programme.name, deadline: status.closes, place: programme.where, url: programme.url, usual: true };
  }
  return null;
}

async function studySaved(req, res) {
  const who = await requireUser(req, res);
  if (!who) return undefined;
  const snap = await store().collection(SAVES).where("uid", "==", who.uid).get();
  const items = snap.docs.map((d) => d.data()).sort((a, b) => (a.deadline || Infinity) - (b.deadline || Infinity));
  return send(res, 200, { items });
}

async function studySave(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const who = await requireUser(req, res);
  if (!who) return undefined;
  const { id, remove } = bodyOf(req);
  if (typeof id !== "string" || !id || id.length > 80) return send(res, 400, { error: "Unknown item." });
  const db = store();
  const ref = db.collection(SAVES).doc(saveId(who.uid, id));

  if (remove) {
    await ref.delete();
    return send(res, 200, { removed: true });
  }
  const existing = await db.collection(SAVES).where("uid", "==", who.uid).get();
  if (existing.size >= MAX_SAVES) return send(res, 400, { error: `You can save up to ${MAX_SAVES} deadlines.` });
  const shot = await snapshotOf(id);
  if (!shot) return send(res, 404, { error: "This item has closed or was removed." });
  const item = { uid: who.uid, id, ...shot, savedAt: Date.now() };
  await ref.set(item);
  return send(res, 200, { item });
}

export const studyRoutes = {
  study,
  "study-home": studyHome,
  "study-refresh": studyRefresh,
  "study-saved": studySaved,
  "study-save": studySave,
};
