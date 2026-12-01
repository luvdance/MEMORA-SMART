/**
 * STUDY SCREENING. Pure functions, run by selfTest on text copied from the live
 * feeds (2026-12-01).
 *
 * Scholarship sites write in a loose house style: "Deadline: 13 January 2027",
 * "applications close on 4 January 2027", "Deadline: January 15, 2027",
 * "Deadline: December4, 2026". Every reader here was written against those.
 */

const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY = 86400000;

const monthIndex = (word) => MONTHS[word.toLowerCase().slice(0, word.toLowerCase().startsWith("sept") ? 4 : 3)];

function toTime(day, month, year) {
  const m = monthIndex(month);
  const d = Number(day);
  const y = Number(year);
  if (m === undefined || !(d >= 1 && d <= 31) || !(y >= 2020 && y <= 2100)) return null;
  return Date.UTC(y, m, d, 23, 59);
}

/** The first full date in a stretch of text: "13 January 2027", "Jan 15, 2027", "December4, 2026". */
export function firstDate(text) {
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?\\s*${MONTH}[a-z]*(?:/[a-z]+)?,?\\s+(\\d{4})`, "i");
  const monthFirst = new RegExp(`\\b${MONTH}[a-z]*\\s*(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, "i");
  const a = dayFirst.exec(text);
  const b = monthFirst.exec(text);
  const pick = a && (!b || a.index <= b.index) ? toTime(a[1], a[2], a[3]) : b ? toTime(b[2], b[1], b[3]) : null;
  return pick;
}

const MARKER = /(deadline|closing date|applications? (?:will )?close|apply (?:by|before)|due date|submit (?:by|before)|closes? on)/gi;
const NO_DATE = /^\W*(?:is\s*)?(ongoing|rolling|varies|vary|unspecified|not specified|open until filled|tba|tbc)/i;

/**
 * The application deadline in a call, or a reason there is none.
 *
 * @returns {{deadline: number|null, open: "rolling"|"varies"|null}}
 */
export function readDeadline(text = "") {
  const plain = String(text).replace(/\s+/g, " ");
  let open = null;
  for (const hit of plain.matchAll(MARKER)) {
    const after = plain.slice(hit.index + hit[0].length, hit.index + hit[0].length + 120);
    if (NO_DATE.test(after.replace(/^[^a-z0-9]*(?:for [^:]{0,40}:)?/i, ""))) {
      open = /varies|vary/i.test(after) ? "varies" : "rolling";
      continue;
    }
    const when = firstDate(after);
    if (when) return { deadline: when, open: null };
  }
  return { deadline: null, open };
}

/* ── Who can apply ─────────────────────────────────────────────────── */

const NATIONS =
  "south africans?|southern africans?|kenyans?|ghanaians?|ugandans?|rwandans?|tanzanians?|zambians?|zimbabweans?|ethiopians?|egyptians?|indians?|pakistanis?|bangladeshis?|filipinos?|indonesians?|vietnamese|americans?|canadians?|australians?|eu citizens|european students|uk students|us citizens";

const CLOSED = [
  new RegExp(`\\bfor (?:young |talented |deserving )?(?:${NATIONS})\\b`, "i"),
  new RegExp(`\\b(?:${NATIONS}) (?:students|citizens|nationals|youth|graduates) only\\b`, "i"),
  new RegExp(`\\bopen (?:only )?to (?:${NATIONS})\\b`, "i"),
  /\b(?:young |unemployed )?south african (?:students|youth|citizens|graduates)\b/i,
  /\bsouth africa(?:n)? bursar/i,
  /\bbursary programme 20\d\d\b.*\bsouth africa/i,
  /\brefugees? (?:students|only)\b/i,
];

/** Rules out calls written for another country's citizens. Reads title and the opening lines only. */
export function openToNigerians({ title = "", text = "", categories = [] }) {
  const head = `${title} ${text.slice(0, 600)}`;
  if (categories.some((c) => /^south africa$/i.test(c))) return false;
  if (/\bnigeria/i.test(head)) return true;
  return !CLOSED.some((rule) => rule.test(head));
}

/* ── What kind of call ─────────────────────────────────────────────── */

const NOT_STUDY = /\b(job|vacanc|internship|learnership|recruitment|hiring|young professionals? program|graduate trainee|competition|award for|prize|grant for (?:startups|businesses)|accelerator|startups?|incubat\w*|entrepreneur\w*|bootcamp|emerging talent)\b/i;

/** "Top 15+ UK Scholarships", "Weekly Roundup": lists of other calls, not a call. */
const ROUNDUP = /^(top \d+|\d+\+?\s|new scholarships (?:at|in|for)|list of)|weekly roundup/i;

/** Travel grants to an event, not funding for a course. */
const EVENT = /\b(conference|summit|festival|forum|to attend|to cover|cannes lions|media scholarship)\b/i;

/**
 * Levels a call is for, and whether it is a study scholarship at all.
 * @returns {{kind: "scholarship"|"programme"|null, levels: string[]}}
 */
export function classify({ title = "", text = "", categories = [] }) {
  const cats = categories.join(" ").toLowerCase();
  const head = `${title} ${cats}`.toLowerCase();
  const body = `${head} ${text.slice(0, 1500).toLowerCase()}`;

  const isScholarship = /scholarship|bursar|studentship|fellowship|funded (?:master|phd|place)|tuition (?:waiver|award)|financial aid/.test(head);
  const isProgramme = /fellowship|summer school|residency|exchange program|leadership program/.test(head);
  if (ROUNDUP.test(title.trim()) || EVENT.test(title)) return { kind: null, levels: [] };
  if (NOT_STUDY.test(title) && !/scholarship|bursar/.test(head)) return { kind: null, levels: [] };
  if (!isScholarship && !isProgramme) return { kind: null, levels: [] };

  const levels = new Set();
  if (/\b(master'?s?|msc|m\.sc|mba|llm|mphil|ma\b|postgraduate|post-graduate|graduate stud|phd|ph\.d|doctoral|doctorate|studentships?)\b/.test(head)) {
    levels.add("postgraduate");
  }
  if (/\b(undergraduate|bachelor'?s?|bsc|b\.sc|first degree|freshers?|university entrance)\b/.test(head)) {
    levels.add("undergraduate");
  }
  if (/\b(secondary school|high school|senior secondary|junior secondary|sss ?[1-3]|ss ?[1-3]\b|jss|a-levels?|ib diploma|united world college|uwc\b|pupils)\b/.test(head)) {
    levels.add("secondary");
  }
  if (!levels.size) {
    // Fall back to the body, but only for clear wording, since descriptions name every level.
    if (/\b(master'?s degree|phd programme|doctoral programme|postgraduate stud)/.test(body)) levels.add("postgraduate");
    if (/\b(undergraduates?\b|bachelor'?s degree|first degree)/.test(body)) levels.add("undergraduate");
    if (/\b(secondary school students|high school students|senior secondary)/.test(body)) levels.add("secondary");
  }

  if (isProgramme && !isScholarship) return { kind: "programme", levels: ["programme"] };
  if (/fellowship/.test(head) && !levels.size) return { kind: "programme", levels: ["programme"] };
  // No level named anywhere: say nothing rather than guess. The row shows no level chip.
  return { kind: "scholarship", levels: [...levels] };
}

export function fundingOf(text = "") {
  const t = text.toLowerCase();
  if (/fully[- ]funded|full scholarship|full funding|full tuition and (?:living|a stipend)|covers? (?:all|full) (?:costs|tuition)|all expenses paid|full-cost/.test(t)) {
    return "full";
  }
  if (/partial(?:ly)? (?:funded|scholarship|tuition)|tuition (?:fee )?(?:waiver|discount|reduction)|\d{1,2}% (?:off|reduction|tuition)/.test(t)) {
    return "partial";
  }
  return "unknown";
}

const PLACES = [
  ["United Kingdom", /\b(uk|united kingdom|britain|england|scotland|wales|london|oxford|cambridge)\b/i],
  ["United States", /\b(usa|u\.s\.|united states|america(?:n)? universit)/i],
  ["Canada", /\bcanad/i],
  ["Germany", /\b(germany|german|daad)\b/i],
  ["Netherlands", /\b(netherlands|dutch|holland)\b/i],
  ["France", /\b(france|french|paris)\b/i],
  ["Ireland", /\bireland|irish\b/i],
  ["Australia", /\baustralia/i],
  ["Sweden", /\b(sweden|swedish|stockholm|gothenburg|lund)\b/i],
  ["Switzerland", /\b(switzerland|swiss|geneva|zurich|eth)\b/i],
  ["Belgium", /\b(belgium|flanders|ghent|leuven)\b/i],
  ["Italy", /\b(italy|italian)\b/i],
  ["Hungary", /\bhungar/i],
  ["Türkiye", /\b(turkey|türkiye|turkiye)\b/i],
  ["China", /\b(china|chinese)\b/i],
  ["Japan", /\b(japan|japanese|mext)\b/i],
  ["South Korea", /\b(korea|korean|kaist)\b/i],
  ["New Zealand", /\bnew zealand\b/i],
  ["Nigeria", /\bnigeria/i],
  ["Africa", /\b(africa|african)\b/i],
];

/** Where the study happens. Prefers the "Study in:" line scholars4dev prints. */
export function placeOf({ title = "", text = "" }) {
  const line = /study in:\s*([^.\n]{2,60}?)(?:\s+course starts|\s+brief|\.|\n|$)/i.exec(text);
  const from = line ? line[1] : title;
  for (const [name, rule] of PLACES) if (rule.test(from)) return name;
  if (line) return line[1].trim().replace(/,.*$/, "");
  return "";
}

const FEE = /\b(application|processing|registration|form) fee\b(?![^.]{0,40}\b(waived|no|not|free)\b)/i;

/** A scholarship that asks for money to apply gets a warning on its row. */
export const asksForFee = (text = "") => FEE.test(text) && !/\bno (?:application )?fee\b|\bfree to apply\b/i.test(text);

/** A short plain summary for the row's details. */
export function summaryOf(text = "") {
  const cleaned = String(text)
    .replace(/The post [\s\S]*?(?:first appeared|appeared first) on [\s\S]*$/i, "")
    .replace(/^\s*(?:application )?deadline:[^.]*?\d{4}(?:,?\s*\d{1,2}:\d{2}\s*[A-Z]{2,4})?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= 420) return cleaned;
  const cut = cleaned.slice(0, 420);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(". "), 260) + 1).trim()}`;
}

/** Same call, posted by two sites: compare titles without years, punctuation or filler. */
export function titleKey(title = "") {
  return String(title)
    .toLowerCase()
    .replace(/20\d\d(?:\/20?\d\d)?/g, " ")
    .replace(/\b(the|for|of|in|at|and|to|a|an|apply|now|open|applications?|fully|funded|international|students?|scholarships?|programme|program)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 8)
    .join(" ");
}

/* ── News ──────────────────────────────────────────────────────────── */

/** Google News titles end with " - Publisher". */
export function splitHeadline(title = "") {
  const at = title.lastIndexOf(" - ");
  if (at < 20) return { headline: title.trim(), publisher: "" };
  return { headline: title.slice(0, at).trim(), publisher: title.slice(at + 3).trim() };
}

export const STALE_NEWS_MS = 21 * DAY;
