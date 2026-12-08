// Font metrics for the layout estimate.
//
// Advance widths (per 1000 units of the font size) for printable ASCII,
// from the standard Times and Helvetica metrics. Times New Roman matches
// Times, and Arial matches Helvetica, glyph for glyph. Other fonts are
// scaled from the closest of the two. Fixed tables (rather than the
// device's fonts) make the estimate the same on every phone and laptop.

const TIMES = "250 333 408 500 500 833 778 333 333 333 500 564 250 333 250 278 500 500 500 500 500 500 500 500 500 500 278 278 564 564 564 444 921 722 667 667 722 611 556 722 722 333 389 722 611 889 722 722 556 722 667 556 611 722 722 944 722 722 611 333 278 333 469 500 333 444 500 444 500 444 333 500 500 278 278 500 278 778 500 500 500 500 333 389 278 500 500 722 500 500 444 480 200 480 541";
const TIMES_BOLD = "250 333 555 500 500 1000 833 333 333 333 500 570 250 333 250 278 500 500 500 500 500 500 500 500 500 500 333 333 570 570 570 500 930 722 667 722 722 667 611 778 778 389 500 778 667 944 722 778 611 778 722 556 667 722 722 1000 722 722 667 333 278 333 581 500 333 500 556 444 556 444 333 500 556 278 333 556 278 833 556 500 556 556 444 389 333 556 500 722 500 500 444 394 220 394 520";
const HELV = "278 278 355 556 556 889 667 222 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 222 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584";
const HELV_BOLD = "278 333 474 556 556 889 722 278 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 278 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584";

const parse = (s) => s.split(" ").map(Number);
const TABLES = {
  times: { regular: parse(TIMES), bold: parse(TIMES_BOLD), avg: 470 },
  helv: { regular: parse(HELV), bold: parse(HELV_BOLD), avg: 530 },
};

// family -> base table, width scale, single line height as a multiple of size
const FAMILIES = {
  "times new roman": ["times", 1, 1.15],
  times: ["times", 1, 1.15],
  arial: ["helv", 1, 1.15],
  helvetica: ["helv", 1, 1.15],
  calibri: ["helv", 0.9, 1.22],
  cambria: ["times", 1.07, 1.17],
  georgia: ["times", 1.12, 1.14],
  "book antiqua": ["times", 1.06, 1.17],
  garamond: ["times", 0.96, 1.13],
  "century gothic": ["helv", 1.1, 1.22],
  tahoma: ["helv", 0.98, 1.21],
  verdana: ["helv", 1.12, 1.22],
};

const EXTRA = {
  "‘": 333, "’": 333, "“": 444, "”": 444, "–": 500, "—": 1000,
  "•": 350, "…": 1000, " ": 250, "°": 400, "©": 760, "™": 980,
};

export function fontMetrics(family) {
  const f = FAMILIES[(family || "").toLowerCase()] || FAMILIES["times new roman"];
  const table = TABLES[f[0]];
  return { table, scale: f[1], lineFactor: f[2] };
}

/** Width in points of `text` at `size` pt. */
export function textWidth(text, size, bold, metrics) {
  const t = metrics.table;
  const widths = bold ? t.bold : t.regular;
  let units = 0;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 32 && code <= 126) units += widths[code - 32];
    else if (EXTRA[ch]) units += EXTRA[ch];
    else if (/\p{Lu}/u.test(ch)) units += 700;
    else units += t.avg;
  }
  return (units * metrics.scale * size) / 1000;
}
