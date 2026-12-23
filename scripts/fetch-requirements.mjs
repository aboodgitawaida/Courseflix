// Refreshes src/lib/program-requirements-data.ts from the public UTM Academic Calendar:
// for each program on the site, the course codes its Major names as requirements. Only
// codes are kept, not the calendar's wording: the site links to the page for the full rules.
// Run it when a new calendar comes out (spring), then check the printed summary:
//   npm run requirements
import { readFileSync, writeFileSync } from "node:fs";

const SITE = "https://utm.calendar.utoronto.ca/program/";
const PARALLEL = 4; // gentle on a university server

// The site's program ids and the Major each one stands for.
const PROGRAMS = {
  anthropology: "ERMAJ1775",
  "applied-mathematics": "ERMAJ2512",
  "applied-statistics": "ERMAJ1540",
  "art-art-history": "ERMAJ0714",
  "art-history": "ERMAJ0615",
  astronomy: "ERMAJ2204",
  biology: "ERMAJ2364",
  "biology-health-sciences": "ERMAJ1149",
  "canadian-studies": "ERMAJ0728",
  chemistry: "ERMAJ1376",
  cinema: "ERMAJ0797",
  classics: "ERMAJ0382",
  commerce: "ERMAJ1111",
  ccit: "ERMAJ1034",
  "computer-science": "ERMAJ1688",
  criminology: "ERMAJ0727",
  diaspora: "ERMAJ1407",
  dramaturgy: "ERMAJ2468",
  "earth-science": "ERMAJ1465",
  economics: "ERMAJ1478",
  english: "ERMAJ1645",
  "environmental-management": "ERMAJ1425",
  "environmental-science": "ERMAJ1061",
  "forensic-science": "ERMAJ0205",
  french: "ERMAJ1295",
  "geospatial-data-science": "ERMAJ0305",
  geography: "ERMAJ1666",
  history: "ERMAJ0652",
  religion: "ERMAJ0151",
  italian: "ERMAJ2524",
  "language-teaching-french": "ERMAJ1056",
  "language-teaching-italian": "ERMAJ1249",
  linguistics: "ERMAJ1850",
  management: "ERMAJ2431",
  "mathematical-sciences": "ERMAJ2511",
  paleontology: "ERMAJ1004",
  philosophy: "ERMAJ0231",
  physics: "ERMAJ1944",
  "political-science": "ERMAJ2015",
  writing: "ERMAJ1302",
  psychology: "ERMAJ1160",
  sociology: "ERMAJ1013",
  "tech-coding": "ERMAJ1040",
  wgs: "ERMAJ1443",
};

const root = new URL("../", import.meta.url);
const known = new Set(
  [
    ...readFileSync(new URL("src/lib/utm-catalog.ts", root), "utf8").matchAll(/^ {2}\["(\w+)"/gm),
  ].map((m) => m[1]),
);

const CODE = /[A-Z]{3}\d{3}[HY]5/g;
const YEAR_HEADING =
  /^(?:(?:first|second|third|fourth|upper|higher)(?:\s*(?:,|and|&|\/)\s*(?:first|second|third|fourth|higher))*\s+years?)\b/i;

async function page(post, attempt = 1) {
  const res = await fetch(SITE + post.toLowerCase(), {
    signal: AbortSignal.timeout(30_000),
  }).catch((error) => ({ ok: false, status: error.message }));
  if (res.ok) return res.text();
  if (attempt >= 3) throw new Error(`${post} failed: ${res.status}`);
  await new Promise((r) => setTimeout(r, 1000 * attempt));
  return page(post, attempt + 1);
}

/** The "Completion Requirements" part of a program page as plain lines, one per paragraph,
 * list item or line break. */
function requirementLines(html, post) {
  const start = html.indexOf("field--name-field-completion-req ");
  if (start < 0) throw new Error(`${post}: no completion requirements on the page`);
  const from = html.indexOf('field__item">', start) + 'field__item">'.length;
  const end = html.indexOf("field--name-field-", from);
  return html
    .slice(from, end)
    .replace(/<\/?(?:p|li|ol|ul|br|h[1-6]|div|tr|td|table|tbody)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&rsquo;/g, "'")
    .replace(/\u200b/g, "")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Reads "A and (B or C)". Gives back what is needed: a code, or { any } with the
 * alternatives, each of which is again a list of what is needed. */
function parse(text) {
  const tokens = text.match(/[A-Z]{3}\d{3}[HY]5|\band\b|\bor\b|[()[\],;/&]/g) ?? [];
  let i = 0;
  const pickOne = (options) => (options.length > 1 ? [{ any: options }] : (options[0] ?? []));
  function anyOf() {
    const options = [allOf()];
    while (tokens[i] === "or") {
      i++;
      options.push(allOf());
    }
    return pickOne(options.filter((o) => o.length > 0));
  }
  function allOf() {
    const needed = [...slashed()];
    while (["and", "&", ",", ";"].includes(tokens[i]) && tokens[i + 1] !== "or") {
      i++;
      needed.push(...slashed());
    }
    if (tokens[i] === "," || tokens[i] === ";") i++; // ", or"
    return needed;
  }
  // "A / B" binds tighter than "and": "A/B and C" is two things.
  function slashed() {
    const options = [one()];
    while (tokens[i] === "/") {
      i++;
      options.push(one());
    }
    return pickOne(options.filter((o) => o.length > 0));
  }
  function one() {
    const token = tokens[i];
    if (token === "(" || token === "[") {
      i++;
      const inside = anyOf();
      if (tokens[i] === ")" || tokens[i] === "]") i++;
      return inside;
    }
    if (token && /^[A-Z]{3}\d/.test(token)) {
      i++;
      return [token];
    }
    return [];
  }
  const out = [];
  while (i < tokens.length) {
    const before = i;
    out.push(...anyOf());
    if (i === before) i++; // a stray word or bracket: step over it
  }
  return out;
}

const creditsOf = (code) => (code[6] === "Y" ? 1 : 0.5);
/** The fewest credits that cover everything in a parsed requirement. */
const leastCredits = (needed) =>
  needed.reduce(
    (sum, item) =>
      sum + (typeof item === "string" ? creditsOf(item) : Math.min(...item.any.map(leastCredits))),
    0,
  );
const codesIn = (needed) =>
  needed.flatMap((item) => (typeof item === "string" ? [item] : item.any.flatMap(codesIn)));

function readProgram(html, post) {
  const core = new Set();
  const choose = [];
  const add = (needed) => {
    for (const item of needed) {
      if (typeof item === "string") {
        if (known.has(item)) core.add(item);
        continue;
      }
      // Retired courses are still named as alternatives: only count the ones that exist.
      const options = item.any.filter((option) => codesIn(option).every((c) => known.has(c)));
      if (options.length === 1) add(options[0]);
      else choose.push(options.flatMap(codesIn));
    }
  };

  let inYear = false; // under a "First Year" style heading
  let cohorts = null; // where the first "For students entering in …" sat: "in year" or "top"
  let skip = false; // a section for students who start in a later year
  let electives = null; // everything under an "Electives" heading is one list
  for (const raw of requirementLines(html, post)) {
    if (/^notes?\s*:?$/i.test(raw)) break;
    if (/^notes?\b/i.test(raw)) continue;
    let line = raw;
    if (/^for students entering the program in \d{4}/i.test(line)) {
      cohorts ??= inYear ? "in year" : "top";
      skip = !/earlier/i.test(line);
      continue;
    }
    if (/^all students\b/i.test(line)) {
      skip = false;
      continue;
    }
    const heading = line.match(YEAR_HEADING);
    if (heading) {
      if (cohorts === "in year") skip = false;
      inYear = true;
      electives = null;
      line = line.slice(heading[0].length).replace(/^\s*(?:\([^)]*\))?\s*:?\s*/, "");
    }
    if (skip) continue;
    if (/^(?:list of )?(?:electives?|cross-listed courses)\b[^.]{0,30}$/i.test(line)) {
      choose.push((electives = []));
      continue;
    }
    line = line
      .replace(/^(?:\d+[.)]|[a-z]\))\s*/i, "")
      .replace(
        /\((?:formerly|should be|limited|recommended|not available|for students)[^)]*\)/gi,
        "",
      )
      .replace(/\b(?:excluding|except|cannot include)\b.*$/i, "");
    if (/^(?:\*|students\b|it is\b|no more\b|please\b)/i.test(line)) continue;
    // What follows the first full stop is advice, not a requirement ("1.0 credit" is no stop).
    const sentence = line.split(/\.(?=\s+[A-Z][a-z])/)[0];
    const codes = sentence.match(CODE) ?? [];
    if (codes.length === 0) continue;
    if (electives) {
      electives.push(...codes);
      continue;
    }
    const needed = parse(sentence);
    const stated = Number(
      sentence.match(/(\d+(?:\.\d+)?)\s*(?:additional\s+)?(?:[A-Z]{3}\s+)?credits?\b/i)?.[1],
    );
    const label = sentence.match(/^[^:]*[a-z]{3}[^:]*:/i)?.[0] ?? "";
    const pick =
      /credits?\b[^:;]*\bfrom\b|\bone of\b|\bchosen\b|\bfrom the following\b/i.test(sentence) ||
      // "0.5 credits in Group 2: A, B, C, D": more courses than the credits asked for.
      leastCredits(needed) > stated ||
      // "Medieval History: HIS221H5, HIS321H5 …"
      (label && !stated && !/core|foundation|requirement/i.test(label) && needed.length > 2);
    if (pick) choose.push(codes.filter((code) => known.has(code)));
    else add(needed);
  }

  const groups = choose
    .map((group) => [...new Set(group)].filter((c) => known.has(c) && !core.has(c)))
    // Every course in a "pick one" that is down to a single course is simply needed.
    .filter((group) => group.length > 1);
  return {
    core: [...core],
    choose: groups.filter((g, i) => groups.findIndex((h) => h.join() === g.join()) === i),
  };
}

const entries = Object.entries(PROGRAMS);
const result = {};
let next = 0;
await Promise.all(
  Array.from({ length: PARALLEL }, async () => {
    while (next < entries.length) {
      const [id, post] = entries[next++];
      const html = await page(post);
      const title = html.match(/<title>\s*(.*?)\s*(?:-\s*[A-Z0-9]+)?\s*\|/)?.[1] ?? post;
      result[id] = { post, title: title.replace(/&amp;/g, "&"), ...readProgram(html, post) };
    }
  }),
);

const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const rows = entries
  .map(([id]) => {
    const { post, core, choose } = result[id];
    const groups = choose.map((group) => group.join(" "));
    return `  ${JSON.stringify(id)}: ${JSON.stringify([post, core.join(" "), ...groups])},`;
  })
  .join("\n");
writeFileSync(
  new URL("src/lib/program-requirements-data.ts", root),
  `// Generated by scripts/fetch-requirements.mjs from the UTM Academic Calendar.
export const REQUIREMENTS_RETRIEVED = "${day}";

/** Program id: [the Major's code, the courses every student takes, then lists to choose from]. */
export const REQUIREMENT_ROWS: Record<string, string[]> = {
${rows}
};
`,
);

for (const [id] of entries) {
  const { title, core, choose } = result[id];
  console.log(`${title}\n  all: ${core.join(" ") || "none"}`);
  for (const group of choose)
    console.log(
      `  of ${group.length}: ${group.slice(0, 9).join(" ")}${group.length > 9 ? " …" : ""}`,
    );
}
