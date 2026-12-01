/**
 * MEMOTIFY STUDY: the facts we keep by hand.
 *
 * The live boards (scholarships, news) come from feeds every day. What is here
 * changes a few times a year: admission calendars, visa rules, ranking tables.
 * Each entry carries the official page and the date we last checked it, and the
 * page shows both, because a wrong visa fee costs a student real money.
 *
 * WHEN YOU EDIT THIS FILE
 * - Change CHECKED_ON to the day you re-read the official pages.
 * - A window with exact dates (`opens`/`closes` as YYYY-MM-DD) belongs to one
 *   cycle: replace it when the next cycle is announced. A window with `usual`
 *   month-day pairs repeats every year and is labelled "usual window".
 *
 * Shared by the browser and by lib/memotify/study, so keep it plain data plus
 * pure functions.
 */

export const CHECKED_ON = "2026-12-01";

const DAY = 86400000;

/* ── Levels and topics ─────────────────────────────────────────────── */

export const STUDY_LEVELS = {
  postgraduate: { label: "Postgraduate", short: "Masters / PhD" },
  undergraduate: { label: "Undergraduate", short: "Bachelor's" },
  secondary: { label: "Secondary school", short: "Secondary" },
  programme: { label: "Fellowships and programmes", short: "Fellowship" },
};

export const FUNDING = {
  full: { label: "Fully funded" },
  partial: { label: "Partial funding" },
  unknown: { label: "Funding in the call" },
};

export const NEWS_TOPICS = {
  rankings: { label: "Rankings" },
  recognition: { label: "Degrees abroad" },
  admissions: { label: "Admissions" },
  visas: { label: "Visas" },
  funding: { label: "Loans and funding" },
  abroad: { label: "Study abroad" },
};

/* ── Windows ───────────────────────────────────────────────────────── */

const at = (iso) => new Date(`${iso}T23:59:00Z`).getTime();

/** Next occurrence of a "MM-DD" pair on or after `from`'s year. */
function onOrAfter(monthDay, year) {
  return new Date(`${year}-${monthDay}T23:59:00Z`).getTime();
}

/**
 * Where a window stands today.
 *
 * @returns {{state: "open"|"soon"|"closed"|"later", opens: number, closes: number, days: number}}
 *   `days` counts to the close when open, to the opening otherwise.
 */
export function windowStatus(window, now = Date.now()) {
  let opens;
  let closes;
  if (window.closes) {
    opens = window.opens ? at(window.opens) - DAY + 60000 : null;
    closes = at(window.closes);
  } else {
    // A repeating window: find the cycle that has not closed yet.
    const year = new Date(now).getUTCFullYear();
    const [open, close] = window.usual;
    for (const y of [year - 1, year, year + 1]) {
      const o = onOrAfter(open, y) - DAY + 60000;
      let c = onOrAfter(close, y);
      if (c < o) c = onOrAfter(close, y + 1);
      if (c >= now) {
        opens = o;
        closes = c;
        break;
      }
    }
  }

  if (closes < now) return { state: "closed", opens, closes, days: 0 };
  if (!opens || opens <= now) return { state: "open", opens, closes, days: Math.ceil((closes - now) / DAY) };
  const days = Math.ceil((opens - now) / DAY);
  return { state: days <= 60 ? "soon" : "later", opens, closes, days };
}

export const shortDate = (time) =>
  new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export const fullDate = (time) =>
  new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Days left until a deadline, for a list row. Null when no deadline. */
export function daysLeft(deadline, now = Date.now()) {
  if (!deadline) return null;
  return Math.max(0, Math.ceil((deadline - now) / DAY));
}

/* ── Admission calendars ───────────────────────────────────────────── */

/**
 * level: ug (undergraduate), pg (postgraduate), both.
 * `alert` is a fact that changes the decision, shown above everything else.
 */
export const ADMISSIONS = [
  {
    id: "ng-utme-2027",
    country: "Nigeria",
    code: "NG",
    title: "JAMB UTME 2027 registration",
    body: "Joint Admissions and Matriculation Board (JAMB)",
    level: "ug",
    opens: "2026-12-07",
    closes: "2027-01-15",
    note: "PINs go on sale on 3 December. The main examination runs from 15 to 25 March 2027. Check that your National Identification Number (NIN) details match your documents before you register.",
    url: "https://www.jamb.gov.ng",
  },
  {
    id: "ng-de-2027",
    country: "Nigeria",
    code: "NG",
    title: "JAMB Direct Entry 2027 registration",
    body: "JAMB",
    level: "ug",
    opens: "2027-01-18",
    closes: "2027-03-10",
    note: "For holders of ND, NCE, IJMB, JUPEB or A-level results who want to enter at 200 level.",
    url: "https://www.jamb.gov.ng",
  },
  {
    id: "ng-postutme",
    country: "Nigeria",
    code: "NG",
    title: "Post-UTME screening",
    body: "Each university",
    level: "ug",
    usual: ["06-15", "09-15"],
    note: "Every university sets its own dates. Most open after the UTME results and before the new session. Watch the news board for your school.",
    url: "https://www.jamb.gov.ng",
  },
  {
    id: "uk-ucas-2027",
    country: "United Kingdom",
    code: "UK",
    title: "UCAS undergraduate, 2027 entry",
    body: "UCAS",
    level: "ug",
    opens: "2026-09-02",
    closes: "2027-01-13",
    note: "Equal-consideration deadline is 18:00 UK time on 13 January 2027. Medicine, dentistry, veterinary science, Oxford and Cambridge closed on 15 October 2026. You can still apply after January, but universities do not have to consider you.",
    url: "https://www.ucas.com/undergraduate/applying-to-university/when-to-apply-and-deadlines",
  },
  {
    id: "uk-pgt",
    country: "United Kingdom",
    code: "UK",
    title: "Taught master's, September intake",
    body: "Each university",
    level: "pg",
    usual: ["10-01", "06-30"],
    note: "Most courses accept applications on a rolling basis and fill up early. Apply by January if you also want a university scholarship, since most of those close between January and March.",
    url: "https://www.ucas.com/postgraduate",
  },
  {
    id: "us-common-app",
    country: "United States",
    code: "US",
    title: "Common App, regular decision",
    body: "Common App",
    level: "ug",
    usual: ["08-01", "01-15"],
    note: "Most colleges close between 1 and 15 January. Some colleges give full financial aid to international students.",
    alert: "New US student visas for Nigerians are paused. Read the Visas board before you pay any application fee.",
    url: "https://www.commonapp.org",
  },
  {
    id: "us-grad",
    country: "United States",
    code: "US",
    title: "PhD and master's, fall intake",
    body: "Each university",
    level: "pg",
    usual: ["09-01", "01-15"],
    note: "Funded PhD places mostly close between 1 December and 15 January.",
    alert: "New US student visas for Nigerians are paused. Read the Visas board before you pay any application fee.",
    url: "https://educationusa.state.gov",
  },
  {
    id: "ca-ouac",
    country: "Canada",
    code: "CA",
    title: "Ontario universities, undergraduate",
    body: "OUAC",
    level: "ug",
    usual: ["09-15", "01-15"],
    note: "Apply by 15 January for equal consideration. Each other province has its own system and dates.",
    url: "https://www.ouac.on.ca",
  },
  {
    id: "ca-grad",
    country: "Canada",
    code: "CA",
    title: "Graduate programmes, September intake",
    body: "Each university",
    level: "pg",
    usual: ["09-15", "02-15"],
    note: "Since 2025, most master's and PhD students also need a provincial attestation letter (PAL) for the study permit. Your university requests it after you accept the offer.",
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit.html",
  },
  {
    id: "de-winter",
    country: "Germany",
    code: "DE",
    title: "Winter semester (October start)",
    body: "uni-assist or the university",
    level: "both",
    usual: ["04-15", "07-15"],
    note: "Most public universities charge no tuition. Some close earlier for applicants from outside the EU, so check the course page.",
    url: "https://www.uni-assist.de/en/",
  },
  {
    id: "de-summer",
    country: "Germany",
    code: "DE",
    title: "Summer semester (April start)",
    body: "uni-assist or the university",
    level: "both",
    usual: ["11-15", "01-15"],
    note: "Fewer courses start in April. The visa appointment wait in Lagos and Abuja can run for months, so book it as soon as you apply.",
    url: "https://www.uni-assist.de/en/",
  },
  {
    id: "nl-studielink",
    country: "Netherlands",
    code: "NL",
    title: "Bachelor's and master's, September intake",
    body: "Studielink",
    level: "both",
    usual: ["10-01", "04-01"],
    note: "Courses with a fixed number of places close on 15 January. Most others close for non-EU students between 1 February and 1 April.",
    url: "https://www.studielink.nl",
  },
  {
    id: "au-s1",
    country: "Australia",
    code: "AU",
    title: "Semester 1 (February start)",
    body: "Each university",
    level: "both",
    usual: ["08-01", "11-30"],
    note: "Leave about three months for the visa. The Genuine Student test asks why this course and this country suit you.",
    url: "https://www.studyaustralia.gov.au",
  },
  {
    id: "au-s2",
    country: "Australia",
    code: "AU",
    title: "Semester 2 (July start)",
    body: "Each university",
    level: "both",
    usual: ["02-01", "04-30"],
    note: "A smaller intake than February, with fewer scholarships.",
    url: "https://www.studyaustralia.gov.au",
  },
  {
    id: "hu-sh",
    country: "Hungary",
    code: "HU",
    title: "Stipendium Hungaricum",
    body: "Tempus Public Foundation",
    level: "both",
    usual: ["11-01", "01-15"],
    note: "A full scholarship with free tuition, a monthly allowance and housing. Nigerian applicants also need a nomination from the Federal Scholarship Board.",
    url: "https://stipendiumhungaricum.hu",
  },
  {
    id: "tr-burslari",
    country: "Türkiye",
    code: "TR",
    title: "Türkiye Bursları",
    body: "Government of Türkiye",
    level: "both",
    usual: ["01-10", "02-20"],
    note: "A full scholarship for undergraduate, master's and PhD study, with one year of Turkish language classes first.",
    url: "https://www.turkiyeburslari.gov.tr",
  },
  {
    id: "cn-csc",
    country: "China",
    code: "CN",
    title: "Chinese Government Scholarship",
    body: "China Scholarship Council",
    level: "both",
    usual: ["01-10", "03-31"],
    note: "Apply through a Chinese university or the Chinese Embassy in Abuja. Each route has its own closing date.",
    url: "https://www.campuschina.org",
  },
];

/* ── Visas ─────────────────────────────────────────────────────────── */

/**
 * status: open, tight (open but harder than last year), paused.
 * Figures change. Each card shows CHECKED_ON and links the official page.
 */
export const VISAS = [
  {
    id: "us",
    country: "United States",
    code: "US",
    route: "F-1 student visa",
    status: "paused",
    headline: "New student visas for Nigerians are paused",
    summary:
      "Presidential Proclamation 10998 took effect on 1 January 2026. It stopped new F, M and J visas for Nigerian nationals who did not already hold a valid visa. Student visas issued before that date were not cancelled. The State Department reviews the pause every 180 days, and the next review is due around mid-December 2026.",
    facts: [
      ["Status", "Paused for new applicants"],
      ["Already hold a valid F-1 or J-1?", "Not affected"],
      ["Visitor visas (B-1/B-2)", "Also paused"],
      ["Immigrant visas", "Also paused"],
    ],
    tips: [
      "Do not pay an agent who promises a US student visa while the pause is in force.",
      "If a US university admits you, ask it about deferring your start date.",
      "Nigeria-born applicants cannot enter the Diversity Visa (DV) lottery. This rule is older than the pause.",
    ],
    url: "https://ng.usembassy.gov/visas/",
  },
  {
    id: "uk",
    country: "United Kingdom",
    code: "UK",
    route: "Student visa",
    status: "tight",
    headline: "Open, with a shorter Graduate route from 2027",
    summary:
      "You need a Confirmation of Acceptance for Studies (CAS) from a licensed university. You can apply up to 6 months before your course starts, and most decisions come within 3 weeks. Nigerian applicants must also pass a tuberculosis (TB) test at an approved clinic.",
    facts: [
      ["Visa fee", "£558"],
      ["Health surcharge", "£776 a year"],
      ["Money to show", "£1,570 a month in London, £1,203 elsewhere, for up to 9 months, held for 28 days (rates for applications from 30 Nov 2026)"],
      ["Work while studying", "20 hours a week in term time (degree level)"],
      ["After you graduate", "2 years if you apply by 31 Dec 2026, 18 months from 1 Jan 2027. PhD: 3 years"],
      ["Family", "Only PhD and research students can bring dependants"],
    ],
    tips: [
      "Keep the money in the account for 28 days in a row before you apply. One day short is a common reason for refusal.",
      "Book the TB test early. The certificate is valid for 6 months.",
    ],
    url: "https://www.gov.uk/student-visa",
  },
  {
    id: "ca",
    country: "Canada",
    code: "CA",
    route: "Study permit",
    status: "tight",
    headline: "Open, under a national cap",
    summary:
      "Canada limits how many study permits it issues each year. Most applicants need a provincial attestation letter (PAL) from the province where they will study. The money you must show went up on 1 September 2026.",
    facts: [
      ["Permit fee", "CAD 150, plus CAD 85 for fingerprints and a photo"],
      ["Money to show", "CAD 23,448 for one person for a year, plus your first year's tuition and travel"],
      ["Work while studying", "24 hours a week off campus in term time"],
      ["After you graduate", "Post-Graduation Work Permit of up to 3 years. College courses must be in a listed field"],
    ],
    tips: [
      "The Nigeria Student Express fast track ended in November 2024. All applications now go through the standard process.",
      "Officers check where your money came from, not only the balance. Explain any large recent deposit.",
    ],
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit.html",
  },
  {
    id: "de",
    country: "Germany",
    code: "DE",
    route: "National student visa",
    status: "open",
    headline: "Open, but appointments are slow",
    summary:
      "Most public universities charge no tuition, which makes Germany one of the cheapest strong options. The hard part is time: the wait for a visa appointment in Lagos and Abuja often runs to several months.",
    facts: [
      ["Visa fee", "€75"],
      ["Money to show", "€11,904 a year in a blocked account (€992 a month)"],
      ["Work while studying", "140 full days or 280 half days a year"],
      ["After you graduate", "18 months to look for a job"],
      ["Tuition", "Free at most public universities. Baden-Württemberg charges non-EU students €1,500 a semester"],
    ],
    tips: [
      "Book the visa appointment as soon as you apply to universities. You can cancel it if you are not admitted.",
      "Many master's courses are taught in English. Most bachelor's courses need German at B2 or C1.",
    ],
    url: "https://nigeria.diplo.de",
  },
  {
    id: "ie",
    country: "Ireland",
    code: "IE",
    route: "Study visa (Stamp 2)",
    status: "open",
    headline: "Open, with two years to work after a master's",
    summary:
      "Ireland is English-speaking and has a growing technology and pharmaceutical sector. Rent near Dublin is very high, so check the housing before you accept an offer.",
    facts: [
      ["Visa fee", "€60 single entry"],
      ["Work while studying", "20 hours a week in term, 40 in the holidays"],
      ["After you graduate", "1 year after a bachelor's, 2 years after a master's or PhD (Stamp 1G)"],
    ],
    tips: ["Show that the money has been in your account for at least 6 months, or explain where it came from."],
    url: "https://www.irishimmigration.ie/coming-to-study-in-ireland/",
  },
  {
    id: "au",
    country: "Australia",
    code: "AU",
    route: "Student visa (subclass 500)",
    status: "tight",
    headline: "Open, but expensive and strictly checked",
    summary:
      "Australia raised its student visa fee in July 2025 and assesses every applicant against a Genuine Student test. Refusal rates for Nigerian applicants are high, so a weak statement is risky.",
    facts: [
      ["Visa fee", "AUD 2,000"],
      ["Money to show", "AUD 29,710 a year, plus tuition and travel"],
      ["Work while studying", "48 hours a fortnight in term"],
      ["After you graduate", "Temporary Graduate visa (subclass 485), usually 2 to 3 years"],
      ["Applying from inside Australia", "An extra AUD 1,500 charge since 28 Nov 2026, including for the 485 visa"],
    ],
    tips: ["Write the Genuine Student answers yourself, about your own plans. Copied agent templates are easy to spot."],
    url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500",
  },
  {
    id: "nl",
    country: "Netherlands",
    code: "NL",
    route: "Residence permit for study",
    status: "open",
    headline: "Open, and the university applies for you",
    summary:
      "Your Dutch university applies for the entry visa and residence permit on your behalf after you pay the fees and prove your funds. You collect the visa at the embassy in Lagos or Abuja.",
    facts: [
      ["Who applies", "Your university"],
      ["After you graduate", "1 search year (zoekjaar) to find work"],
    ],
    tips: ["Start early: the university needs your money and documents before it can apply, usually by May for September."],
    url: "https://ind.nl/en/residence-permits/study",
  },
  {
    id: "fr",
    country: "France",
    code: "FR",
    route: "Long-stay student visa",
    status: "open",
    headline: "Open, through Campus France first",
    summary:
      "Nigerian students must complete the Études en France process on the Campus France site, including an interview, before they can apply for the visa.",
    facts: [
      ["Visa fee", "€50"],
      ["Money to show", "€615 a month"],
      ["After you graduate", "Up to 1 year to look for work after a master's"],
    ],
    tips: ["Many master's courses are taught in English, but daily life needs some French. Start a course before you travel."],
    url: "https://www.nigeria.campusfrance.org",
  },
];

/** Routes for working abroad, kept short: Memotify's job board is the main tool. */
export const WORK_ROUTES = [
  {
    id: "uk-skilled",
    country: "United Kingdom",
    route: "Skilled Worker visa",
    text: "You need a job offer from a licensed sponsor. Since July 2025 most roles must be at degree level and pay at least £41,700 a year, with lower rates for some jobs and new entrants.",
    url: "https://www.gov.uk/skilled-worker-visa",
  },
  {
    id: "uk-talent",
    country: "United Kingdom",
    route: "Global Talent visa",
    text: "For proven leaders or rising stars in technology, research, arts and culture. You need an endorsement, but no job offer.",
    url: "https://www.gov.uk/global-talent",
  },
  {
    id: "ca-ee",
    country: "Canada",
    route: "Express Entry",
    text: "A points system for permanent residence. Your score rises with an English test (IELTS or CELPIP), a credential check from a body such as WES, work experience and a job offer.",
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry.html",
  },
  {
    id: "de-chance",
    country: "Germany",
    route: "Opportunity Card (Chancenkarte)",
    text: "Lets you live in Germany for up to a year to look for work. It uses points for qualifications, German or English, experience and age.",
    url: "https://www.make-it-in-germany.com/en/visa-residence/types/job-search-opportunity-card",
  },
];

/* ── Rankings ──────────────────────────────────────────────────────── */

/** Where Nigerian universities stand in the two tables employers and schools abroad quote. */
export const RANKING_TABLES = [
  {
    id: "the-2027",
    name: "Times Higher Education (THE) World University Rankings 2027",
    published: "30 September 2026",
    summary:
      "29 Nigerian universities are ranked, up from 24 a year earlier. That is more than any other country in sub-Saharan Africa. No Nigerian university reaches the top 800.",
    rows: [
      ["Covenant University", "801–1000", "First in Nigeria"],
      ["University of Ibadan", "801–1000", ""],
      ["University of Lagos", "801–1000", ""],
      ["Ahmadu Bello University", "1001–1200", ""],
      ["Bayero University Kano", "1001–1200", ""],
      ["Landmark University", "1001–1200", ""],
      ["University of Ilorin", "1001–1200", ""],
      ["Babcock University", "1201–1400", ""],
      ["Osun State University", "1201–1400", "New in the table"],
      ["University of Nigeria, Nsukka", "1201–1400", ""],
    ],
    url: "https://www.timeshighereducation.com/student/best-universities/best-universities-nigeria",
  },
  {
    id: "qs-2027",
    name: "QS World University Rankings 2027",
    published: "June 2026",
    summary:
      "QS ranks very few Nigerian universities, and none in its top 1000. In the separate QS Sustainability 2027 table, the University of Lagos placed 697th, the highest in Nigeria.",
    rows: [
      ["University of Lagos", "1001–1200", "Highest in Nigeria"],
      ["University of Nigeria, Nsukka", "1201–1400", ""],
    ],
    url: "https://www.topuniversities.com/world-university-rankings",
  },
];

/** What the scores say each strong Nigerian university does well, and where it falls short. */
export const NIGERIAN_PROFILES = [
  {
    name: "University of Ibadan",
    strong: "Top in Nigeria in the THE 2026 table. Medicine through the University College Hospital, and a long research record.",
    weak: "Few international staff and students, which pulls down its international score.",
  },
  {
    name: "University of Lagos",
    strong: "Had the highest research-quality score of any Nigerian university in THE 2026 (66.7). The only Nigerian name near the top of QS.",
    weak: "Large classes, and admission is very competitive.",
  },
  {
    name: "Covenant University",
    strong: "First in Nigeria in THE 2027 and highest nationally for industry links. Private, so no public-university strikes.",
    weak: "High fees and strict campus rules.",
  },
  {
    name: "Bayero University Kano",
    strong: "Led Nigeria for international outlook in THE 2026.",
    weak: "Lower teaching and research scores than the top three.",
  },
];

export const RANKING_NOTES = [
  "A ranking measures research, reputation and international links. It says little about the teaching in one department.",
  "Universities abroad and employers rarely look up a ranking. They ask whether the university is accredited by the National Universities Commission (NUC) and what class of degree you hold.",
  "Most UK and European master's courses ask Nigerian applicants for a second class upper (2:1). Some accept a strong second class lower (2:2) with work experience.",
  "Credential services such as WES (Canada and the US) and UK ENIC (the UK) compare Nigerian degrees to their own. Ask for the comparison before you apply.",
];

/* ── Destinations by subject ───────────────────────────────────────── */

export const DESTINATIONS = [
  {
    code: "UK",
    country: "United Kingdom",
    strong: "One-year master's degrees, law, public health, business and finance, development studies, engineering.",
    weak: "High fees, and the post-study work period drops to 18 months in 2027. Most master's students cannot bring family.",
    cost: "High",
  },
  {
    code: "CA",
    country: "Canada",
    strong: "Computer science, engineering, nursing and health, and a path from study to permanent residence.",
    weak: "A cap on study permits, rising money requirements, and college courses outside listed fields lose the work permit.",
    cost: "High",
  },
  {
    code: "DE",
    country: "Germany",
    strong: "Engineering (mechanical, electrical, automotive), computer science and the natural sciences, mostly tuition-free.",
    weak: "Slow visa appointments, and you need German for most jobs outside technology.",
    cost: "Low",
  },
  {
    code: "NL",
    country: "Netherlands",
    strong: "Agriculture and food science (Wageningen is among the world's best), water and civil engineering, and many courses taught in English.",
    weak: "A severe student housing shortage and high fees for non-EU students.",
    cost: "Medium",
  },
  {
    code: "IE",
    country: "Ireland",
    strong: "Computing, data, pharmaceutical science and business, with technology employers nearby.",
    weak: "Very high rent, and fewer scholarships than the UK.",
    cost: "High",
  },
  {
    code: "AU",
    country: "Australia",
    strong: "Mining and petroleum engineering, agriculture, nursing and public health.",
    weak: "The highest visa fee here, strict checks, and a long and costly journey.",
    cost: "High",
  },
  {
    code: "HU",
    country: "Hungary",
    strong: "Medicine and pharmacy taught in English, and the Stipendium Hungaricum full scholarship.",
    weak: "A small job market for English speakers after graduation.",
    cost: "Low",
  },
  {
    code: "TR",
    country: "Türkiye",
    strong: "Engineering and medicine, with full government scholarships.",
    weak: "Many courses start with a year of Turkish, and the currency moves a lot.",
    cost: "Low",
  },
];

/** Quick answers to "where should I study X?", from long-standing subject strength. */
export const SUBJECT_GUIDE = [
  ["Computer science and data", "Canada, the UK, Germany and Ireland. Germany is the cheapest. Canada gives the clearest route to stay."],
  ["Engineering", "Germany for low cost, the Netherlands for civil and water engineering, and the UK for petroleum and energy."],
  ["Medicine", "Very few places for international students in the UK, US or Canada. Hungary and Türkiye teach in English or offer scholarships."],
  ["Public health", "The UK has strong one-year master's degrees and many Commonwealth and Chevening awards for this field."],
  ["Agriculture and food", "The Netherlands, led by Wageningen, and Australia."],
  ["Business and finance", "The UK for one-year degrees and France for business schools. An MBA pays off most after 3 or more years of work."],
  ["Law", "The UK for a one-year Master of Laws (LLM). To practise in Nigeria you still need the Nigerian Law School."],
  ["Nursing", "Canada, Ireland and the UK. Each needs you to register with its nursing council, which takes time."],
];

/* ── Recurring scholarships ────────────────────────────────────────── */

/** Big programmes worth planning a year around. Live calls appear on the board when they open. */
export const RECURRING = [
  {
    id: "chevening",
    name: "Chevening Scholarships",
    where: "United Kingdom",
    level: "postgraduate",
    usual: ["08-05", "10-07"],
    text: "A one-year master's with everything paid. You need two years of work experience.",
    url: "https://www.chevening.org",
  },
  {
    id: "commonwealth",
    name: "Commonwealth Master's Scholarships",
    where: "United Kingdom",
    level: "postgraduate",
    usual: ["09-01", "10-15"],
    text: "Nigerian candidates apply through the Federal Scholarship Board, which nominates them to the commission.",
    url: "https://cscuk.fcdo.gov.uk",
  },
  {
    id: "erasmus",
    name: "Erasmus Mundus Joint Masters",
    where: "Europe",
    level: "postgraduate",
    usual: ["10-15", "01-31"],
    text: "Two years in two or more European countries, fully funded. Each programme sets its own closing date.",
    url: "https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en",
  },
  {
    id: "gates",
    name: "Gates Cambridge Scholarship",
    where: "United Kingdom",
    level: "postgraduate",
    usual: ["09-01", "12-03"],
    text: "Full cost of a postgraduate degree at Cambridge. Some courses close earlier, in October.",
    url: "https://www.gatescambridge.org",
  },
  {
    id: "sh",
    name: "Stipendium Hungaricum",
    where: "Hungary",
    level: "undergraduate",
    usual: ["11-01", "01-15"],
    text: "Free tuition, a monthly allowance and housing, from bachelor's to PhD.",
    url: "https://stipendiumhungaricum.hu",
  },
  {
    id: "turkiye",
    name: "Türkiye Bursları",
    where: "Türkiye",
    level: "undergraduate",
    usual: ["01-10", "02-20"],
    text: "Full funding for every level, with a year of Turkish language first.",
    url: "https://www.turkiyeburslari.gov.tr",
  },
  {
    id: "si",
    name: "Swedish Institute Scholarships for Global Professionals",
    where: "Sweden",
    level: "postgraduate",
    usual: ["02-10", "02-27"],
    text: "Apply to a Swedish master's by mid-January first. Needs work experience and leadership.",
    url: "https://si.se/en/apply/scholarships/",
  },
  {
    id: "mastercard",
    name: "Mastercard Foundation Scholars Program",
    where: "Africa and abroad",
    level: "undergraduate",
    usual: ["09-01", "01-31"],
    text: "Full scholarships for young Africans at partner universities. Each university has its own form and dates.",
    url: "https://mastercardfdn.org/all/scholars/",
  },
];

/** Signs of a scholarship or visa scam, shown on every study board. */
export const SCAM_SIGNS = [
  "Real scholarships do not charge an application or processing fee.",
  "No agent can guarantee a visa. Only the embassy decides.",
  "Pay visa fees only on the official government website, never into a personal account.",
];
