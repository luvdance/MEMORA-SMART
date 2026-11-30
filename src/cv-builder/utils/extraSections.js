// ── LICENSES AND CUSTOM SECTIONS ──
// Both have the same shape as Achievements (a title, a date and a line of
// detail), so every template draws them with its own Achievements design and
// they always match the chosen template. Templates call achievementsView()
// where they draw Achievements; this file is the only place that knows how a
// licence or a custom item becomes such an entry.
import { CUSTOM_PREFIX, isCustomKey } from "./constants.js";

export const LICENSE_SHAPE = { name: "", issuer: "", number: "", issueDate: "", expiryDate: "", noExpiry: false };
export const CUSTOM_ITEM_SHAPE = { title: "", subtitle: "", date: "", description: "" };
export const LICENSES_TITLE = "Licenses";

const clean = (v) => String(v ?? "").trim();

export function newCustomSection(title) {
  const id = Math.random().toString(36).slice(2, 10);
  return { id, title: clean(title).slice(0, 60), items: [{ ...CUSTOM_ITEM_SHAPE }] };
}

export const customKey = (id) => CUSTOM_PREFIX + id;
export const customIdOf = (key) => (isCustomKey(key) ? key.slice(CUSTOM_PREFIX.length) : null);
export const customIds = (cv) => (Array.isArray(cv?.customSections) ? cv.customSections : []).map((s) => s.id).filter(Boolean);

/** "Jan 2021 – Jan 2026", "Issued Jan 2021", "No expiry"… */
export function licenseDates(l) {
  const from = clean(l.issueDate);
  const to = l.noExpiry ? "No expiry" : clean(l.expiryDate);
  if (from && to) return `${from} – ${to}`;
  if (from) return `Issued ${from}`;
  if (to) return l.noExpiry ? to : `Expires ${to}`;
  return "";
}

function licenseEntry(l) {
  const detail = [clean(l.issuer), clean(l.number) && `License no. ${clean(l.number)}`].filter(Boolean).join(" · ");
  return { title: clean(l.name), date: licenseDates(l), description: detail };
}

function customEntry(item) {
  const title = clean(item.title);
  const subtitle = clean(item.subtitle);
  const description = clean(item.description);
  // An entry needs a title line to show; fall back to its other text.
  if (!title && !subtitle) return { title: description, date: clean(item.date), description: "" };
  return {
    title: title || subtitle,
    date: clean(item.date),
    // Templates show this line as plain text, so join with a dash, not a line break.
    description: [title ? subtitle : "", description].filter(Boolean).join(" — "),
  };
}

/**
 * What a template's Achievements block should draw for `key`.
 * For "licenses" and "custom:<id>" it returns that section's entries and
 * heading (extra: true); for anything else, the real Achievements
 * (title: null, so the template keeps its own heading).
 */
export function achievementsView(key, cv) {
  if (key === "licenses") {
    const items = (Array.isArray(cv?.licenses) ? cv.licenses : []).filter((l) => clean(l.name)).map(licenseEntry);
    return { extra: true, key, title: LICENSES_TITLE, items };
  }
  const id = customIdOf(key);
  if (id) {
    const section = (cv?.customSections || []).find((s) => s.id === id);
    const items = (section?.items || []).map(customEntry).filter((e) => e.title);
    return { extra: true, key, title: clean(section?.title) || "Additional Information", items };
  }
  return { extra: false, key, title: null, items: cv?.achievements };
}

/** Labels for the reorder panel, including the person's own headings. */
export function sectionLabel(key, cv, builtIn) {
  if (key === "licenses") return LICENSES_TITLE;
  const id = customIdOf(key);
  if (id) return clean((cv?.customSections || []).find((s) => s.id === id)?.title) || "Untitled section";
  return builtIn[key] || key;
}

/** Plain text for ATS checks and the CV-to-text helpers. */
export function extraSectionsText(cv) {
  const parts = [];
  const lic = (cv?.licenses || []).filter((l) => clean(l.name));
  if (lic.length) {
    parts.push(`${LICENSES_TITLE.toUpperCase()}\n${lic.map((l) => {
      const e = licenseEntry(l);
      return [e.title, e.description, e.date].filter(Boolean).join(" | ");
    }).join("\n")}`);
  }
  for (const s of cv?.customSections || []) {
    const items = (s.items || []).map(customEntry).filter((e) => e.title);
    if (!items.length) continue;
    parts.push(`${(clean(s.title) || "Additional Information").toUpperCase()}\n${items.map((e) =>
      [e.title, e.date, e.description].filter(Boolean).join(" | ")).join("\n")}`);
  }
  return parts.join("\n\n");
}
