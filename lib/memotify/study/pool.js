/**
 * THE STUDY POOL. SERVER ONLY.
 *
 * Same idea as the job pool in ../feed.js: fetch every source, keep what
 * passes, store one gzipped blob, and let page views read only that. The study
 * pool is small (a few hundred items), so it fits in one document.
 *
 * Refreshed by the daily cron and, between crons, by the first visitor who
 * finds it older than STALE_MS. A lease makes sure only one refresh runs.
 */
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { SCHOLARSHIP_FEEDS, NEWS_FEEDS, readAll } from "./sources.js";
import {
  readDeadline, openToNigerians, classify, fundingOf, placeOf, asksForFee, summaryOf, titleKey, splitHeadline,
  STALE_NEWS_MS,
} from "./screen.js";

export const STUDY_STALE_MS = 6 * 60 * 60 * 1000;
const LEASE_MS = 5 * 60 * 1000;
const MEMORY_MS = 5 * 60 * 1000;
const DAY = 86400000;
/** A call with no stated deadline stays this long after it was posted. */
const UNDATED_DAYS = 45;
const MAX_NEWS = 240;

const COL = "memotifyStudy";

const idOf = (text) => createHash("sha1").update(text).digest("base64url").slice(0, 14);

/**
 * Raw scholarship items in, the board out. Pure: selfTest runs it on fixtures.
 */
export function screenScholarships(raw, { now = Date.now(), firstSeen = {} } = {}) {
  const counts = { seen: raw.length, duplicate: 0, notStudy: 0, closedToNigeria: 0, expired: 0 };
  const firstRun = Object.keys(firstSeen).length === 0;
  const byKey = new Map();
  const items = [];

  // Newest first, so the copy we keep is the freshest write-up.
  const ordered = [...raw].sort((a, b) => (b.postedAt || 0) - (a.postedAt || 0));
  for (const post of ordered) {
    if (!post.title || !/^https?:\/\//i.test(post.link || "")) continue;
    const key = titleKey(post.title);
    if (!key || byKey.has(key)) {
      counts.duplicate += 1;
      continue;
    }
    byKey.set(key, true);

    const { kind, levels } = classify(post);
    if (!kind) {
      counts.notStudy += 1;
      continue;
    }
    if (!openToNigerians(post)) {
      counts.closedToNigeria += 1;
      continue;
    }
    const { deadline, open } = readDeadline(post.text);
    const age = post.postedAt ? (now - post.postedAt) / DAY : 0;
    if ((deadline && deadline < now) || (!deadline && age > UNDATED_DAYS)) {
      counts.expired += 1;
      continue;
    }
    // A date years away is a misread, not a deadline.
    const sane = deadline && deadline - now < 730 * DAY ? deadline : null;

    const id = `sc-${idOf(post.guid || post.link)}`;
    items.push({
      id,
      kind,
      title: post.title.trim(),
      levels,
      funding: fundingOf(`${post.title} ${post.text}`),
      place: placeOf(post),
      deadline: sane,
      open: sane ? null : open,
      fee: asksForFee(post.text),
      summary: summaryOf(post.text),
      url: post.link,
      site: post.feed?.name || "",
      postedAt: post.postedAt || null,
      firstSeen: firstSeen[id] || (firstRun ? post.postedAt || now : now),
    });
  }
  return { items, counts };
}

/** A Google News search also returns loose matches; each topic must show in the headline. */
const ON_TOPIC = {
  rankings: /rank|league table|best universit|top universit|varsit|universit/i,
  recognition: /degree|certificate|credential|accredit|recogni|\bnuc\b|blacklist|verif|equivalen/i,
  admissions: /jamb|utme|admission|screening|cut-?off|matric|direct entry|universit|polytechnic|college|resumption|academic calendar/i,
  visas: /visa|permit|immigra|embassy|consulate|travel ban|restriction|stud(?:y|ent)|graduate route|deport/i,
  funding: /scholarship|loan|nelfund|bursar|grant|tuition|school fees|sponsor|award/i,
  abroad: /./,
};

/** Raw news items in, the news board out. Pure. */
export function screenNews(raw, { now = Date.now() } = {}) {
  const seen = new Map();
  for (const post of raw) {
    if (!post.title || !/^https?:\/\//i.test(post.link || "")) continue;
    if (post.postedAt && now - post.postedAt > STALE_NEWS_MS) continue;
    if (post.feed?.nigeria && !/jamb|utme|admission|post-utme|screening|matriculat|resumption|calendar|cut-?off|direct entry|scholarship|nelfund|loan|ranking/i.test(`${post.title} ${post.categories.join(" ")}`)) {
      continue;
    }
    const { headline, publisher } = post.feed?.id?.startsWith("g-")
      ? splitHeadline(post.title)
      : { headline: post.title, publisher: post.feed?.id === "icef" ? "ICEF Monitor" : post.feed?.id === "pie" ? "The PIE News" : "MySchoolGist" };
    if (!ON_TOPIC[post.feed.topic].test(headline)) continue;
    const key = headline.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 90);
    const held = seen.get(key);
    if (held) {
      if (!held.topics.includes(post.feed.topic)) held.topics.push(post.feed.topic);
      continue;
    }
    seen.set(key, {
      id: `nw-${idOf(post.link)}`,
      headline,
      publisher: publisher || post.source || "",
      url: post.link,
      postedAt: post.postedAt || now,
      topics: [post.feed.topic],
    });
  }
  return [...seen.values()].sort((a, b) => b.postedAt - a.postedAt).slice(0, MAX_NEWS);
}

/* ── Storage ─────────────────────────────────────────────────────────── */

let memory = { at: 0, pool: null };

export function clearStudyMemory() {
  memory = { at: 0, pool: null };
}

/** { scholarships, news, meta } or an empty pool before the first refresh. */
export async function loadStudy(db) {
  const now = Date.now();
  if (memory.pool && now - memory.at < MEMORY_MS) return memory.pool;
  const snap = await db.collection(COL).doc("pool").get();
  if (!snap.exists) return { scholarships: [], news: [], meta: null };
  const data = snap.data();
  const pool = { ...JSON.parse(gunzipSync(Buffer.from(data.blob)).toString()), meta: data.meta };
  memory = { at: now, pool };
  return pool;
}

async function takeLease(db, now) {
  const ref = db.collection(COL).doc("lease");
  return db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    if (snap.exists && snap.data().until > now) return false;
    t.set(ref, { until: now + LEASE_MS });
    return true;
  });
}

export async function refreshStudy(db, { force = false, now = Date.now(), read = readAll } = {}) {
  const existing = await loadStudy(db);
  if (!force && existing.meta && now - existing.meta.checkedAt < STUDY_STALE_MS) {
    return { refreshed: false, reason: "fresh" };
  }
  if (!(await takeLease(db, now))) return { refreshed: false, reason: "running" };
  const release = () => db.collection(COL).doc("lease").set({ until: 0 });

  try {
    const [sch, nws] = await Promise.all([read(SCHOLARSHIP_FEEDS), read(NEWS_FEEDS)]);
    const firstSeen = Object.fromEntries((existing.scholarships || []).map((item) => [item.id, item.firstSeen]));
    const { items: scholarships, counts } = screenScholarships(sch.items, { now, firstSeen });
    const news = screenNews(nws.items, { now });

    // Keep the old board when the sources are mostly down: it is more truthful than an empty one.
    const up = sch.report.filter((r) => !r.error).length;
    const keepOld = existing.scholarships?.length && (up < SCHOLARSHIP_FEEDS.length / 2 || scholarships.length < existing.scholarships.length / 3);
    const pool = {
      scholarships: keepOld ? existing.scholarships.filter((item) => !item.deadline || item.deadline > now) : scholarships,
      news: news.length >= 10 || !existing.news?.length ? news : existing.news,
    };
    const meta = {
      checkedAt: now,
      counts: keepOld ? existing.meta?.counts || counts : counts,
      report: [...sch.report, ...nws.report],
      kept: Boolean(keepOld),
    };
    const blob = gzipSync(Buffer.from(JSON.stringify(pool)));
    await db.collection(COL).doc("pool").set({ blob, meta });
    memory = { at: Date.now(), pool: { ...pool, meta } };
    return { refreshed: true, scholarships: pool.scholarships.length, news: pool.news.length, kept: meta.kept };
  } finally {
    await release();
  }
}
