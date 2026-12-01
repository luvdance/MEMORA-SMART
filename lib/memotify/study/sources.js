/**
 * STUDY SOURCES. SERVER ONLY.
 *
 * Scholarships: public RSS feeds of the scholarship sites Nigerian students
 * already read, plus a second page of each so a slow news day still fills the
 * board. Each was checked on 2026-12-01 (live, recent, deadlines in the text).
 * Left out: youthopportunitieshub (almost all South African bursaries),
 * opportunitiesforyouth (refuses server requests), afterschoolafrica (feed broken), scholarshipregion and scholarshipsads (dead).
 *
 * News: Google News RSS searches (no key, no cost), the education sector's
 * trade press, and MySchoolGist for Nigerian admission notices. Only the
 * headline, publisher, date and link are kept: readers click through to the
 * publisher for the story.
 */
import { XMLParser } from "fast-xml-parser";
import { toText } from "../sources.js";

const UA = "Mozilla/5.0 (compatible; Memotify/1.0)";

export const SCHOLARSHIP_FEEDS = [
  { id: "s4d", name: "Scholars4Dev", url: "https://www.scholars4dev.com/feed/" },
  { id: "s4d-2", name: "Scholars4Dev", url: "https://www.scholars4dev.com/feed/?paged=2" },
  { id: "s4d-ug", name: "Scholars4Dev", url: "https://www.scholars4dev.com/category/level-of-study/undergraduate-scholarships/feed/" },
  { id: "s4d-phd", name: "Scholars4Dev", url: "https://www.scholars4dev.com/category/level-of-study/phd-scholarships/feed/" },
  { id: "ofa", name: "Opportunities for Africans", url: "https://opportunitiesforafricans.com/category/scholarships/feed/" },
  { id: "ofa-2", name: "Opportunities for Africans", url: "https://opportunitiesforafricans.com/category/scholarships/feed/?paged=2" },
  { id: "s4d-3", name: "Scholars4Dev", url: "https://www.scholars4dev.com/feed/?paged=3" },
  { id: "s4d-ma", name: "Scholars4Dev", url: "https://www.scholars4dev.com/category/level-of-study/masters-scholarships/feed/" },
  { id: "ofa-3", name: "Opportunities for Africans", url: "https://opportunitiesforafricans.com/category/scholarships/feed/?paged=3" },
  { id: "od", name: "Opportunity Desk", url: "https://opportunitydesk.org/feed/" },
  { id: "od-2", name: "Opportunity Desk", url: "https://opportunitydesk.org/feed/?paged=2" },
];

const google = (q) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-NG&gl=NG&ceid=NG:en`;

/** `topic` is the board's own label; a news item can be found by more than one search. */
export const NEWS_FEEDS = [
  { id: "g-rank", topic: "rankings", url: google('"Nigerian universities" ranking when:30d') },
  { id: "g-rank2", topic: "rankings", url: google("Nigerian university ranked Times Higher Education OR QS when:60d") },
  { id: "g-recog", topic: "recognition", url: google("Nigerian degrees recognised abroad OR NUC accreditation OR foreign degree verification when:30d") },
  { id: "g-adm", topic: "admissions", url: google("JAMB OR post-UTME OR admission list Nigeria university when:14d") },
  { id: "g-visa", topic: "visas", url: google("Nigerians student visa OR study permit when:14d") },
  { id: "g-visa2", topic: "visas", url: google("Nigeria visa policy UK OR Canada OR US students when:14d") },
  { id: "g-fund", topic: "funding", url: google("NELFUND OR \"student loan\" OR scholarship Nigerian students when:14d") },
  { id: "g-sec", topic: "funding", url: google("secondary school scholarship Nigeria when:30d") },
  { id: "icef", topic: "abroad", url: "https://monitor.icef.com/feed/" },
  { id: "pie", topic: "abroad", url: "https://thepienews.com/feed/" },
  { id: "msg", topic: "admissions", url: "https://www.myschoolgist.com/feed", nigeria: true },
];

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", textNodeName: "#text" });

const textOf = (value) => (value && typeof value === "object" ? value["#text"] ?? "" : value ?? "");

/** Fetch one RSS feed and return plain items. Throws on failure, so the report can say which source is down. */
export async function readFeed(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml" },
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const doc = parser.parse(await res.text());
  const items = [].concat(doc?.rss?.channel?.item || []);
  return items.map((item) => ({
    title: toText(String(textOf(item.title))),
    link: String(textOf(item.link)).trim(),
    guid: String(textOf(item.guid) || textOf(item.link)).trim(),
    postedAt: Date.parse(textOf(item.pubDate)) || null,
    categories: [].concat(item.category || []).map((c) => toText(String(textOf(c)))),
    text: toText(String(textOf(item["content:encoded"]) || textOf(item.description))),
    source: textOf(item.source) ? String(textOf(item.source)) : "",
  }));
}

/**
 * Every feed in a list, settled: a dead feed costs its items, not the refresh.
 * Feeds on the same site are read one after another, because Scholars4Dev
 * times out when it gets six requests at once. Different sites run in parallel.
 * After one timeout the rest of that site is skipped: a slow site (seen on
 * 2026-12-01, 200 OK but the body takes 25 s+) must not run the function past
 * its 120 s limit. The pool keeps yesterday's board if too many feeds fail.
 */
export async function readAll(feeds) {
  const byHost = new Map();
  feeds.forEach((feed, i) => {
    const host = new URL(feed.url).host;
    if (!byHost.has(host)) byHost.set(host, []);
    byHost.get(host).push(i);
  });
  const results = new Array(feeds.length);
  const once = (url) => readFeed(url).then((value) => ({ status: "fulfilled", value }), (reason) => ({ status: "rejected", reason }));
  await Promise.all(
    [...byHost.values()].map(async (indexes) => {
      let slow = false;
      for (const i of indexes) {
        if (slow) {
          results[i] = { status: "rejected", reason: "skipped: the site was too slow" };
          continue;
        }
        results[i] = await once(feeds[i].url);
        slow = results[i].status === "rejected" && /timeout|aborted/i.test(String(results[i].reason));
      }
    })
  );
  const report = [];
  const items = [];
  results.forEach((result, i) => {
    const feed = feeds[i];
    if (result.status === "fulfilled") {
      report.push({ id: feed.id, items: result.value.length });
      for (const item of result.value) items.push({ ...item, feed });
    } else {
      report.push({ id: feed.id, items: 0, error: String(result.reason?.message || result.reason).slice(0, 120) });
    }
  });
  return { items, report };
}
