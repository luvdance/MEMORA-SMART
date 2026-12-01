/**
 * Self-test for the Study desk. Run by ../selfTest.mjs, which passes its test
 * runner, database and route caller so the study routes are tested against the
 * same in-memory backend. Feed text below is copied from the live feeds on
 * 2026-12-01.
 */
import assert from "node:assert/strict";
import { readDeadline, openToNigerians, classify, fundingOf, placeOf, titleKey, splitHeadline } from "./screen.js";
import { screenScholarships, screenNews, refreshStudy, clearStudyMemory } from "./pool.js";
import { ADMISSIONS, windowStatus } from "../../../src/memotify/data/study.js";

const T = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 23, 59);
};

export async function studyTests({ test, db, call }) {
  await test("deadlines read the way each site writes them", () => {
    const cases = [
      ["Deadline: 13 January 2027, 15:00 UTC Applications are now open", "2027-01-13"],
      ["Deadline: January 15, 2027 Applications are now open for the 2027 ICMA", "2027-01-15"],
      ["Deadline: December4, 2026 Applications are invited", "2026-12-04"],
      ["Deadline: 15 Jan/Apr 2027 (annual) Study in: Sweden", "2027-01-15"],
      ["Applications close on 4 January 2027", "2027-01-04"],
      ["the deadline to submit a pre-application is 13 December 2026 at 12:00 PM", "2026-12-13"],
    ];
    for (const [text, iso] of cases) assert.equal(readDeadline(text).deadline, T(iso), text);
  });

  await test("no-date deadlines say why", () => {
    assert.deepEqual(readDeadline("Deadline: Ongoing The Oxford Said scholarships"), { deadline: null, open: "rolling" });
    assert.deepEqual(readDeadline("Deadline: Varies by Course Applications are now open"), { deadline: null, open: "varies" });
    assert.deepEqual(readDeadline("No dates in this one."), { deadline: null, open: null });
  });

  await test("calls for other nationals are dropped, Nigerian calls kept", () => {
    assert.equal(openToNigerians({ title: "Funza Lushaka Bursary Programme 2027 for young South Africans" }), false);
    assert.equal(openToNigerians({ title: "Ruth First Scholarship for Southern Africans at Durham University" }), false);
    assert.equal(openToNigerians({ title: "The PPS Foundation’s Bursary Programme 2027 for young South African students." }), false);
    assert.equal(openToNigerians({ title: "A bursary", categories: ["Scholarships", "South Africa"] }), false);
    assert.equal(openToNigerians({ title: "Queen Elizabeth Commonwealth Scholarships 2027" }), true);
    assert.equal(openToNigerians({ title: "NNPC/TotalEnergies scholarship for Nigerian students" }), true);
  });

  await test("classification: levels, fellowships, and what is not a study award", () => {
    assert.deepEqual(classify({ title: "LSE PhD Studentships for International Students" }).levels, ["postgraduate"]);
    assert.deepEqual(classify({ title: "Carleton Prestige Scholarships", categories: ["Bachelor"] }).levels, ["undergraduate"]);
    assert.equal(classify({ title: "CDC Evaluation Fellowship Program Class of 2027" }).kind, "programme");
    assert.equal(classify({ title: "SAP Young Professionals Program 2027" }).kind, null);
    assert.equal(classify({ title: "FATE Foundation Youth Entrepreneurship Incubation Programme (YEIP) 2027" }).kind, null);
    assert.equal(classify({ title: "Top 15+ UK Scholarships for International Students" }).kind, null);
    assert.deepEqual(classify({ title: "Shell secondary school scholarship for SS1 pupils" }).levels, ["secondary"]);
  });

  await test("funding, place and duplicate titles", () => {
    assert.equal(fundingOf("A fully funded master's"), "full");
    assert.equal(fundingOf("a 50% tuition reduction"), "partial");
    assert.equal(fundingOf("A scholarship"), "unknown");
    assert.equal(placeOf({ title: "x", text: "Deadline: 1 Mar 2027 (annual) Study in: UK Course starts September" }), "United Kingdom");
    assert.equal(placeOf({ title: "Stockholm University Scholarships" }), "Sweden");
    assert.equal(
      titleKey("Queen Elizabeth Commonwealth Scholarships 2027 (Fully-funded)"),
      titleKey("The Queen Elizabeth Commonwealth Scholarships 2027/2028")
    );
    assert.deepEqual(splitHeadline("UI tops Nigerian universities in 2027 rankings - Punch Newspapers"), {
      headline: "UI tops Nigerian universities in 2027 rankings",
      publisher: "Punch Newspapers",
    });
  });

  const NOW = T("2026-12-01");
  const item = (title, text, extra = {}) => ({
    title,
    text,
    link: `https://example.org/${encodeURIComponent(title)}`,
    guid: title,
    postedAt: NOW - 86400000,
    categories: [],
    feed: { id: "s4d", name: "Scholars4Dev" },
    ...extra,
  });
  const RAW = [
    item("Chevening style Masters Scholarship 2027", "Deadline: 13 January 2027. Fully funded master's."),
    item("Chevening style Masters Scholarship 2027 (Fully Funded)", "Deadline: 13 January 2027."),
    item("Old PhD Scholarship", "Deadline: 1 November 2026"),
    item("Funza Lushaka Bursary 2027 for young South Africans", "Deadline: 1 January 2027"),
    item("Graduate trainee job at a bank", "Deadline: 1 January 2027"),
    item("Undated undergraduate scholarship", "No date"),
    item("Stale undated PhD scholarship", "No date", { postedAt: NOW - 90 * 86400000 }),
  ];

  await test("the scholarship board keeps only open calls for Nigerians", () => {
    const { items, counts } = screenScholarships(RAW, { now: NOW });
    assert.deepEqual(items.map((i) => i.title).sort(), ["Chevening style Masters Scholarship 2027", "Undated undergraduate scholarship"]);
    assert.deepEqual(counts, { seen: 7, duplicate: 1, notStudy: 1, closedToNigeria: 1, expired: 2 });
    assert.equal(items.find((i) => i.deadline).funding, "full");
  });

  await test("news keeps on-topic headlines once, with every topic", () => {
    const n = (title, topic, extra = {}) => ({
      title, link: `https://news.example/${title.length}${topic}`, postedAt: NOW, categories: [], feed: { id: `g-${topic}`, topic }, ...extra,
    });
    const news = screenNews(
      [
        n("UI tops Nigerian universities in 2027 rankings - Punch", "rankings"),
        n("UI tops Nigerian universities in 2027 rankings - Punch", "admissions"),
        n("Idoma carnival returns to Otukpo - Daily Post", "visas"),
        n("Old story about a university ranking - Vanguard", "rankings", { postedAt: NOW - 40 * 86400000 }),
      ],
      { now: NOW }
    );
    assert.equal(news.length, 1);
    assert.deepEqual(news[0].topics, ["rankings", "admissions"]);
    assert.equal(news[0].publisher, "Punch");
  });

  await test("admission windows: exact, repeating and across the new year", () => {
    const ucas = ADMISSIONS.find((w) => w.id === "uk-ucas-2027");
    const open = windowStatus(ucas, NOW);
    assert.equal(open.state, "open");
    assert.equal(open.days, 43);
    assert.equal(windowStatus(ucas, T("2027-02-01")).state, "closed");
    const hungary = { usual: ["11-01", "01-15"] };
    assert.equal(windowStatus(hungary, NOW).state, "open");
    assert.equal(windowStatus(hungary, NOW).closes, T("2027-01-15"));
    assert.equal(windowStatus(hungary, T("2027-03-01")).state, "later");
    assert.equal(windowStatus({ usual: ["01-10", "02-20"] }, NOW).state, "soon");
  });

  await test("study refresh stores the pool, and a broken run keeps the old one", async () => {
    clearStudyMemory();
    const good = async (feeds) => ({
      items: feeds[0].topic ? [] : RAW.map((raw) => ({ ...raw, feed: feeds[0] })),
      report: feeds.map((f) => ({ id: f.id, items: 3 })),
    });
    const first = await refreshStudy(db, { force: true, now: NOW, read: good });
    assert.equal(first.scholarships, 2);
    const broken = async (feeds) => ({ items: [], report: feeds.map((f) => ({ id: f.id, items: 0, error: "down" })) });
    const second = await refreshStudy(db, { force: true, now: NOW + 1000, read: broken });
    assert.equal(second.kept, true);
    assert.equal(second.scholarships, 2);
    const home = await call("study-home");
    assert.equal(typeof home.admissions.open, "number");
    assert.ok(Array.isArray(home.news));
  });

  await test("saving a deadline needs sign-in and lands in the tracker list", async () => {
    assert.equal((await call("study-save", { body: { id: "uk-ucas-2027" } })).code, 401);
    const saved = await call("study-save", { as: "ada", body: { id: "uk-ucas-2027" } });
    assert.equal(saved.item.kind, "admission");
    assert.equal((await call("study-save", { as: "ada", body: { id: "nope" } })).code, 404);
    assert.deepEqual((await call("study-saved", { as: "ada" })).items.map((i) => i.id), ["uk-ucas-2027"]);
    assert.equal((await call("study-saved", { as: "rival" })).items.length, 0);
    await call("study-save", { as: "ada", body: { id: "uk-ucas-2027", remove: true } });
    assert.equal((await call("study-saved", { as: "ada" })).items.length, 0);
    assert.equal((await call("study", { query: { board: "nope" } })).code, 400);
  });
}
