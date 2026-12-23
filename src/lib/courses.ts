import { CATALOG } from "./utm-catalog";
import { hasNoPrereqs, isOnline } from "./glance";
import { MAJORS } from "./majors";
import { getRedditSignal } from "./reddit-signals";
import { OFFERED, RUNS_FULL_YEAR, TERMS } from "./term-offerings";

export type CourseTag =
  | "Bird"
  | "Easy"
  | "Heavy"
  | "Interesting"
  | "Math-Heavy"
  | "Project"
  | "Hidden Gem"
  | "Lab-Heavy"
  | "Essay-Heavy"
  | "Discussion"
  | "Seminar"
  | "Intro"
  | "Upper-year"
  | "Core CS"
  | "Exam-Heavy";

export type Course = {
  code: string;
  title: string;
  subject: string;
  area: string;
  level: number;
  credits: number;
  prereqRaw: string;
  prereqs: string[];
  hours: string;
  tags: CourseTag[];
  workload: number;
  poster: [string, string];
  majors: string[];
};

const DIST_NAME: Record<string, string> = { S: "Science", H: "Humanities", O: "Social Science" };

const PALETTE: Array<[string, string]> = [
  ["#0d1b2a", "#1b4332"],
  ["#0f3d2e", "#2dd4a8"],
  ["#141432", "#4f46e5"],
  ["#0c2340", "#2d8a9e"],
  ["#1a1a2e", "#334155"],
  ["#1a1a1a", "#e85d3a"],
  ["#0d0d0d", "#c9a84c"],
  ["#052e16", "#22c55e"],
  ["#1a0a1a", "#e11d74"],
  ["#0a1628", "#38bdf8"],
  ["#1a0b2e", "#a855f7"],
  ["#1c1917", "#d4a373"],
];

export const SUBJECT_ART: Record<string, { gradient: string; accent: string; motif: string }> = {
  CSC: { gradient: "from-cyan-950/90 via-cyan-950/40 to-black", accent: "#22d3ee", motif: "grid" },
  POL: {
    gradient: "from-amber-950/90 via-amber-950/40 to-black",
    accent: "#f59e0b",
    motif: "columns",
  },
  ANT: {
    gradient: "from-orange-950/90 via-orange-950/40 to-black",
    accent: "#fb923c",
    motif: "relic",
  },
  ENG: { gradient: "from-stone-900 via-stone-900/50 to-black", accent: "#d6bfa3", motif: "books" },
  BIO: {
    gradient: "from-emerald-950/90 via-emerald-950/40 to-black",
    accent: "#34d399",
    motif: "cells",
  },
  MAT: {
    gradient: "from-blue-950/90 via-blue-950/40 to-black",
    accent: "#60a5fa",
    motif: "geometry",
  },
  STA: {
    gradient: "from-blue-950/90 via-indigo-950/40 to-black",
    accent: "#818cf8",
    motif: "geometry",
  },
  SOC: {
    gradient: "from-purple-950/90 via-purple-950/40 to-black",
    accent: "#c084fc",
    motif: "neural",
  },
  PSY: {
    gradient: "from-purple-950/90 via-violet-950/40 to-black",
    accent: "#a78bfa",
    motif: "neural",
  },
  ECO: {
    gradient: "from-teal-950/90 via-teal-950/40 to-black",
    accent: "#2dd4bf",
    motif: "finance",
  },
  MGT: {
    gradient: "from-teal-950/90 via-emerald-950/40 to-black",
    accent: "#14b8a6",
    motif: "finance",
  },
  MGM: {
    gradient: "from-teal-950/90 via-emerald-950/40 to-black",
    accent: "#14b8a6",
    motif: "finance",
  },
};

const DEFAULT_ART = {
  gradient: "from-zinc-900 via-zinc-900/50 to-black",
  accent: "#e50914",
  motif: "grid",
};

export const getArt = (subject: string) => SUBJECT_ART[subject] ?? DEFAULT_ART;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const coreByPrefix = new Map<string, string[]>();
const supportByPrefix = new Map<string, string[]>();
for (const m of MAJORS) {
  for (const p of m.core) coreByPrefix.set(p, [...(coreByPrefix.get(p) ?? []), m.id]);
  for (const p of m.support) supportByPrefix.set(p, [...(supportByPrefix.get(p) ?? []), m.id]);
}

function buildCourse(row: (typeof CATALOG)[number]): Course {
  const [code, title, dist, prereqRaw, hours, flags] = row;
  const subject = code.replace(/[0-9].*$/, "");
  const level = Number(code.replace(/^[A-Z]+/, "").slice(0, 1)) * 100;
  // 0xx courses (LAUNCH, writing basics) help you along but don't count for credit.
  const credits = level === 0 ? 0 : code.includes("Y5") ? 1 : 0.5;
  const prereqs = [...new Set(prereqRaw.match(/[A-Z]{2,4}\d{3}[HY]\d/g) ?? [])];
  const areas = [...dist].map((d) => DIST_NAME[d]).filter(Boolean);
  const area = areas.length ? areas.join(" / ") : subject;

  const lecture = Number(hours.match(/(\d+)L/)?.[1] ?? 24);
  const practical = Number(hours.match(/(\d+)P/)?.[1] ?? 0);
  const load = lecture + practical * 1.2 + (credits === 1 ? 24 : 0);

  const tags: CourseTag[] = [];
  if (level <= 100) tags.push("Intro");
  if (level >= 400) tags.push("Seminar");
  else if (level >= 300) tags.push("Upper-year");
  if (dist.includes("S") && ["MAT", "STA", "CSC", "PHY", "AST", "ECO"].includes(subject))
    tags.push("Math-Heavy");
  if (practical >= 24) tags.push("Lab-Heavy");
  if (dist.includes("H") || ["ENG", "HIS", "PHL", "RLG", "WGS", "WRI"].includes(subject))
    tags.push("Essay-Heavy");
  if (flags.includes("D")) tags.push("Discussion");
  if (flags.includes("P")) tags.push("Project");
  if (load >= 70) tags.push("Heavy");

  if (subject === "CSC" && level >= 200) {
    if (!tags.includes("Upper-year")) tags.push("Upper-year");
    tags.push("Core CS");
  }
  // Derived only from listed contact hours; drives the light-workload signal.
  const workload = Math.min(5, Math.max(1.5, load / 22));

  const majorIds = [
    ...new Set([...(coreByPrefix.get(subject) ?? []), ...(supportByPrefix.get(subject) ?? [])]),
  ];

  return {
    code,
    title,
    subject,
    area,
    level,
    credits,
    prereqRaw,
    prereqs,
    hours,
    tags: [...new Set(tags)],
    workload: Math.round(workload * 10) / 10,
    poster: PALETTE[hash(subject) % PALETTE.length]!,
    majors: majorIds,
  };
}

export const COURSES: Course[] = CATALOG.map(buildCourse);

const byCode = new Map(COURSES.map((c) => [c.code, c]));
/** "MAT102H5" -> "MAT102", the way students write course codes. */
export const shortCode = (code: string) => code.replace(/[HY]\d$/, "");

export const getCourse = (code: string) =>
  byCode.get(code.toUpperCase()) ??
  COURSES.find((c) => c.code.toLowerCase() === code.toLowerCase());

const unlockedBy = new Map<string, string[]>();
for (const c of COURSES) {
  for (const p of c.prereqs) unlockedBy.set(p, [...(unlockedBy.get(p) ?? []), c.code]);
}
/** How many courses list this one as a prerequisite. */
export const countUnlocks = (code: string) => unlockedBy.get(code.toUpperCase())?.length ?? 0;

const runsThisYear = (code: string) =>
  RUNS_FULL_YEAR.has(code) || TERMS.some((term) => OFFERED[term].has(code));

/**
 * What to take after a course, most natural first: the same subject before others, then the
 * lowest year, then courses that run this year, then those that lead on to the most.
 */
export function getNextSteps(code: string): string[] {
  const from = getCourse(code);
  if (!from) return [];
  return (unlockedBy.get(from.code) ?? [])
    .map((next) => getCourse(next)!)
    .sort(
      (a, b) =>
        Number(b.subject === from.subject) - Number(a.subject === from.subject) ||
        a.level - b.level ||
        Number(runsThisYear(b.code)) - Number(runsThisYear(a.code)) ||
        countUnlocks(b.code) - countUnlocks(a.code) ||
        a.code.localeCompare(b.code),
    )
    .map((c) => c.code)
    .slice(0, 6);
}

/**
 * Courses to suggest on a course's page: same subject and a similar level first, then
 * what it leads to, then the same area. At most four share its subject, so there is
 * always something from outside it.
 */
export function getRelatedCourses(course: Course, n = 6): Course[] {
  const next = new Set(unlockedBy.get(course.code) ?? []);
  const running = OFFERED[TERMS[0]!];
  const number = courseNumber(course);
  const score = (c: Course, sharesProgram: boolean) => {
    const levels = Math.abs(c.level - course.level);
    let points = levels === 0 ? 3 : levels === 100 ? 1 : 0;
    if (c.area === course.area) points += 2;
    if (next.has(c.code)) points += 3;
    if (running.has(c.code)) points += 1;
    if (sharesProgram) points += 1;
    return points;
  };
  type Ranked = { c: Course; score: number };
  const better = (a: Ranked, b: Ranked) =>
    b.score - a.score ||
    unlocks(b.c) - unlocks(a.c) ||
    Math.abs(courseNumber(a.c) - number) - Math.abs(courseNumber(b.c) - number) ||
    (a.c.code < b.c.code ? -1 : 1);

  const same: Ranked[] = [];
  // The best course from each other subject, so the rest of the row stays varied.
  const others: Ranked[] = [];
  for (const [subject, list] of coursesBySubject) {
    // Programs are set per subject, so one check covers the whole group.
    const sharesProgram = list[0]!.majors.some((m) => course.majors.includes(m));
    if (subject === course.subject) {
      for (const c of list) {
        if (c.code !== course.code) same.push({ c, score: score(c, sharesProgram) });
      }
      continue;
    }
    let best: Ranked | undefined;
    for (const c of list) {
      const points = score(c, sharesProgram);
      if (best && points < best.score) continue;
      const ranked = { c, score: points };
      if (!best || better(ranked, best) < 0) best = ranked;
    }
    if (best) others.push(best);
  }
  const top = same.sort(better).slice(0, Math.min(4, n));
  const rest = others.sort(better).slice(0, n - top.length);
  return [...top, ...rest].map((r) => r.c);
}

const coursesBySubject = new Map<string, Course[]>();
for (const c of COURSES) {
  const list = coursesBySubject.get(c.subject);
  if (list) list.push(c);
  else coursesBySubject.set(c.subject, [c]);
}

const courseNumber = (c: Course) => Number(c.code.slice(c.subject.length, c.subject.length + 3));

// Big, well-known first-year courses across faculties: the ones a student has most likely taken.
export const STARTER_CODES = [
  "PSY100Y5",
  "CSC108H5",
  "ECO101H5",
  "MGM101H5",
  "BIO152H5",
  "MAT135H5",
  "SOC100H5",
  "CCT109H5",
  "POL111H5",
  "CHM110H5",
  "ENG110H5",
  "MAT102H5",
  "ECO102H5",
  "ANT101H5",
  "LIN101H5",
  "GGR111H5",
  "STA107H5",
  "HIS101H5",
  "PHY136H5",
  "FAH101H5",
  "CIN101H5",
  "AST101H5",
  "ENV100Y5",
  "WRI173H5",
];

// How many courses list each course as a prerequisite: a proxy for how many doors it opens.
const unlocks = (c: Course) => countUnlocks(c.code);

export type FilterId =
  | "all"
  | "term"
  | "bird"
  | "danger"
  | "open"
  | "online"
  | "science"
  | "social"
  | "humanities"
  | "l100"
  | "l200";

// `special` chips get their own gold or red look in FilterChips.
export const FILTERS: Array<{ id: FilterId; label: string; special?: "gold" | "red" }> = [
  { id: "all", label: "All" },
  { id: "term", label: `📅 ${TERMS[0]}` },
  { id: "bird", label: "Bird courses", special: "gold" },
  { id: "danger", label: "Danger zone", special: "red" },
  { id: "open", label: "No prereqs" },
  { id: "online", label: "💻 Online" },
  { id: "science", label: "🧪 Science" },
  { id: "social", label: "⚖️ Social Science" },
  { id: "humanities", label: "🎨 Humanities" },
  { id: "l100", label: "100-Level" },
  { id: "l200", label: "200-Level" },
];

export function matchesFilter(c: Course, f: FilterId) {
  switch (f) {
    case "term":
      return OFFERED[TERMS[0]!].has(c.code);
    case "bird":
      return getRedditSignal(c.code)?.kind === "easy";
    case "danger":
      return getRedditSignal(c.code)?.kind === "hard";
    case "open":
      return hasNoPrereqs(c);
    case "online":
      return isOnline(c.code);
    case "science":
      return c.area.includes("Science") && !c.area.includes("Social");
    case "social":
      return c.area.includes("Social Science");
    case "humanities":
      return c.area.includes("Humanities");
    case "l100":
      return c.level === 100;
    case "l200":
      return c.level === 200;
    default:
      return true;
  }
}

export const SUBJECTS = [...new Set(COURSES.map((c) => c.subject))].sort();
