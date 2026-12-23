// Refreshes four files in src/lib from the public U of T Timetable Builder:
//   term-offerings.ts       which courses run in which term
//   course-instructors.ts   who teaches them
//   term-details.ts         most popular, online, restricted and approval-only courses
//   class-times-data.ts     when each section meets, for terms that aren't over
// Run it each term, and again when instructors or class times change:
//   npm run timetable
import { readFileSync, writeFileSync } from "node:fs";

const API = "https://api.easi.utoronto.ca/ttb/getPageableCourses";
// Newest first: that is the order terms are shown on the site.
// Class times are only kept for terms that still have classes to go to.
const TERMS = [
  { session: "20271", label: "Winter 2027", lastClass: "2027-04-12" },
  { session: "20269", label: "Fall 2026", lastClass: "2026-12-07" },
];
const FULL_YEAR = "Full year";
const PAGE_SIZE = 100;
const PARALLEL = 4; // gentle on a university server

const root = new URL("../", import.meta.url);

async function page(n, attempt = 1) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      courseCodeAndTitleProps: { courseCode: "", courseTitle: "", courseSectionCode: "" },
      departmentProps: [],
      campuses: [],
      sessions: [...TERMS.map((t) => t.session), "20269-20271"],
      requirementProps: [],
      instructor: "",
      courseLevels: [],
      deliveryModes: [],
      dayPreferences: [],
      timePreferences: [],
      divisions: ["ERIN"],
      creditWeights: [],
      availableSpace: false,
      waitListable: false,
      page: n,
      pageSize: PAGE_SIZE,
      direction: "asc",
    }),
  }).catch((error) => ({ ok: false, status: error.message }));
  if (!res.ok) {
    if (attempt >= 3) throw new Error(`Timetable page ${n} failed: ${res.status}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
    return page(n, attempt + 1);
  }
  return (await res.json()).payload.pageableCourse;
}

const first = await page(1);
const size = first.courses.length;
const pages = Math.ceil(first.total / size);
const courses = [...first.courses];
let next = 2;
await Promise.all(
  Array.from({ length: PARALLEL }, async () => {
    while (next <= pages) courses.push(...(await page(next++)).courses);
  }),
);
const uniqueIds = new Set(courses.map((c) => c.id));
if (uniqueIds.size !== first.total)
  throw new Error(
    `Expected ${first.total} timetable entries, got ${uniqueIds.size}. Nothing saved.`,
  );

const known = new Set(
  [
    ...readFileSync(new URL("src/lib/utm-catalog.ts", root), "utf8").matchAll(/^ {2}\["(\w+)"/gm),
  ].map((m) => m[1]),
);

const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const ahead = TERMS.filter((t) => t.lastClass >= day);

const offered = new Map(TERMS.map((t) => [t.label, new Set()]));
const fullYear = new Set();
const instructors = {};
const unknown = new Set();
const enrolled = {}; // most students in any one term, per course
const enrolledNow = {}; // the same for the newest term only
const online = new Set();
const restricted = new Set(); // only ever open to students in certain programs
const byApproval = new Set(); // the department has to say yes or enrols you itself
const classTimes = Object.fromEntries(ahead.map((t) => [t.label, {}]));

// The timetable's enrolment indicators. Blank is open to everyone, and P gives some programs
// first pick and then opens up. R and R1 never open to other programs.
const OPEN = new Set(["", "P"]);
const APPROVAL = new Set(["A", "AP", "E"]);
const ONLINE_MODES = new Set(["SYNC", "ASYNC"]);
const isOnline = (section) => {
  const modes = (section.deliveryModes ?? []).map((m) => m.mode);
  return modes.length > 0 && modes.every((mode) => ONLINE_MODES.has(mode));
};
const minutes = (moment) => moment.millisofday / 60_000;

/** One section as [name, online, meetings, the sections it goes with], leaving out empty ends. */
function compactSection(section, session) {
  const seen = new Set();
  const meetings = [];
  for (const m of section.meetingTimes ?? []) {
    if (m.sessionCode !== session) continue;
    const room = m.building?.buildingCode ?? "";
    // "ZZ" is the timetable's code for a time that is held for tests, not a class.
    const kind = room === "ZZ" ? "test" : room;
    const meeting = [m.start.day, minutes(m.start), minutes(m.end), kind];
    if (seen.has(meeting.join())) continue;
    seen.add(meeting.join());
    meetings.push(meeting);
  }
  meetings.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const links = (section.linkedMeetingSections ?? []).map((l) => l.teachMethod + l.sectionNumber);
  const row = [section.name.replace(/\s+/g, ""), isOnline(section) ? 1 : 0, meetings, links.sort()];
  if (links.length === 0) row.pop();
  return row;
}
for (const course of courses) {
  if (course.cancelInd === "Y") continue;
  if (!known.has(course.code)) {
    unknown.add(course.code);
    continue;
  }
  const live = course.sections.filter((s) => s.cancelInd !== "Y");
  if (live.length === 0) continue;
  // A full-year course lists both sessions. It starts in the fall, so nobody can pick it
  // up in January: keep it out of the winter list.
  const wholeYear = TERMS.every((t) => course.sessions.includes(t.session));
  const labels = wholeYear
    ? [FULL_YEAR]
    : TERMS.filter((t) => course.sessions.includes(t.session)).map((t) => t.label);
  // Courses without lectures (studios, labs, seminars) name whoever runs those sections.
  const lectures = live.filter((s) => s.type === "Lecture");
  const students = (lectures.length > 0 ? lectures : live).reduce(
    (sum, s) => sum + (s.currentEnrolment ?? 0),
    0,
  );
  enrolled[course.code] = Math.max(enrolled[course.code] ?? 0, students);
  if (labels.includes(TERMS[0].label)) {
    enrolledNow[course.code] = Math.max(enrolledNow[course.code] ?? 0, students);
    // Online only counts when every part of the course has an online section.
    const kinds = Map.groupBy(live, (s) => s.type);
    if ([...kinds.values()].every((sections) => sections.some(isOnline))) online.add(course.code);
    const entry = (lectures.length > 0 ? lectures : live).map((s) => s.enrolmentInd ?? "");
    if (!entry.some((e) => OPEN.has(e)))
      (entry.some((e) => APPROVAL.has(e)) ? byApproval : restricted).add(course.code);
  }
  for (const term of ahead) {
    if (!course.sessions.includes(term.session)) continue;
    const rows = live
      .map((s) => compactSection(s, term.session))
      .sort((a, b) => a[0].localeCompare(b[0]));
    // A few courses are listed twice in a term (say, half-year and full-year).
    (classTimes[term.label][course.code] ??= []).push(...rows);
  }
  for (const label of labels) {
    (offered.get(label) ?? fullYear).add(course.code);
    for (const section of lectures.length > 0 ? lectures : live) {
      for (const person of section.instructors ?? []) {
        const name = `${person.firstName ?? ""} ${person.lastName ?? ""}`
          .replace(/\s+/g, " ")
          .trim();
        if (!name) continue;
        const list = (instructors[course.code] ??= []);
        const entry = list.find((i) => i.name === name && i.term === label);
        const code = section.name.replace(/\s+/g, "");
        if (!entry) list.push({ name, term: label, sections: [code] });
        else if (!entry.sections.includes(code)) entry.sections.push(code);
      }
    }
  }
}

// Winter, then full-year courses, then fall.
const order = (label) => (label === FULL_YEAR ? 0.5 : TERMS.findIndex((t) => t.label === label));
const sorted = Object.fromEntries(
  Object.keys(instructors)
    .sort()
    .map((code) => [
      code,
      instructors[code]
        .map((i) => ({ ...i, sections: i.sections.sort() }))
        .sort(
          (a, b) =>
            order(a.term) - order(b.term) ||
            a.sections[0].localeCompare(b.sections[0]) ||
            a.name.localeCompare(b.name),
        ),
    ]),
);

const union = TERMS.map((t) => JSON.stringify(t.label)).join(" | ");
writeFileSync(
  new URL("src/lib/course-instructors.ts", root),
  `// Generated by scripts/fetch-timetable.mjs from the official U of T Timetable Builder.
// Names are included only when the live timetable publishes them for a section.
// Instructor assignments can change: re-run \`npm run timetable\` each term.
import type { FULL_YEAR, Term } from "./term-offerings";

export type PublishedInstructor = {
  name: string;
  term: Term | typeof FULL_YEAR;
  sections: string[];
};

export const PUBLISHED_INSTRUCTORS: Record<string, PublishedInstructor[]> = ${JSON.stringify(sorted, null, 2)};
`,
);
writeFileSync(
  new URL("src/lib/term-offerings.ts", root),
  `// Generated by scripts/fetch-timetable.mjs from the official U of T Timetable Builder.
// Which catalogue courses start in each term, and which run from fall to winter.
export type Term = ${union};

/** Newest first. */
export const TERMS: Term[] = ${JSON.stringify(TERMS.map((t) => t.label))};
export const FULL_YEAR = "${FULL_YEAR}";
export const TIMETABLE_RETRIEVED = "${day}";

export const OFFERED: Record<Term, ReadonlySet<string>> = {
${TERMS.map(
  ({ label }) =>
    `  ${JSON.stringify(label)}: new Set(\n    ${JSON.stringify([...offered.get(label)].sort().join(" "))}.split(" "),\n  ),`,
).join("\n")}
};

export const RUNS_FULL_YEAR: ReadonlySet<string> = new Set(
  ${JSON.stringify([...fullYear].sort().join(" "))}.split(" "),
);
`,
);

// Courses with fewer than this many students say nothing about what is popular.
const MIN_STUDENTS = 10;
const byStudents = (counts) =>
  Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
writeFileSync(
  new URL("src/lib/term-details.ts", root),
  `// Generated by scripts/fetch-timetable.mjs from the official U of T Timetable Builder.
/** Every course with ${MIN_STUDENTS}+ students in a term this year, most students first. */
export const BY_ENROLMENT: string[] =
  ${JSON.stringify(
    byStudents(enrolled)
      .filter(([, n]) => n >= MIN_STUDENTS)
      .map(([code]) => code)
      .join(" "),
  )}.split(" ");

/** The ten courses with the most students in the newest term, as of the timetable's date. */
export const TOP_TEN: ReadonlyArray<readonly [code: string, students: number]> = ${JSON.stringify(
    byStudents(enrolledNow).slice(0, 10),
  )};

/** Courses in the newest term that can be taken without coming to campus for class. */
export const ONLINE: ReadonlySet<string> = new Set(
  ${JSON.stringify([...online].sort().join(" "))}.split(" "),
);

/** Courses in the newest term that only students in certain programs can enrol in. */
export const RESTRICTED: ReadonlySet<string> = new Set(
  ${JSON.stringify([...restricted].sort().join(" "))}.split(" "),
);

/** Courses in the newest term that need the department's approval to enrol. */
export const BY_APPROVAL: ReadonlySet<string> = new Set(
  ${JSON.stringify([...byApproval].sort().join(" "))}.split(" "),
);
`,
);

const sectionCount = Object.values(classTimes).reduce(
  (sum, courses) => sum + Object.values(courses).flat().length,
  0,
);
writeFileSync(
  new URL("src/lib/class-times-data.ts", root),
  `// Generated by scripts/fetch-timetable.mjs from the official U of T Timetable Builder.
// Large, so it is only loaded when class times are on screen: use loadClassTimes().
import type { RawClassTimes } from "./class-times";

export const CLASS_TIMES: RawClassTimes = ${JSON.stringify(classTimes)};
`,
);

console.log(`Class times: ${sectionCount} sections`);
console.log(
  `Online: ${online.size}, restricted: ${restricted.size}, by approval: ${byApproval.size}`,
);
console.log(`Full year: ${fullYear.size} courses`);
for (const [label, codes] of offered) console.log(`${label}: ${codes.size} courses`);
console.log(`Courses with a published instructor: ${Object.keys(sorted).length}`);
console.log(
  `In the timetable but not the catalogue: ${unknown.size}`,
  [...unknown].slice(0, 10).join(" "),
);
