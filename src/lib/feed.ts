import { COURSES, getCourse, matchesFilter, type Course, type FilterId } from "./courses";
import { hasNoPrereqs, isOnline, openThisTerm, runsThisTerm, THIS_TERM } from "./glance";
import { getMajor, type Major } from "./majors";
import { byPopularity } from "./popularity";
import { getRequirements, requirementRole } from "./program-requirements";
import { getRedditOpinion } from "./reddit-signals";
import { TOP_TEN } from "./term-details";

// What the home page shows: rows a student can act on this term. Everything here comes from the
// timetable, the calendar's program pages and Reddit's opinions, so every title is a fact.

export type Rail = {
  title: string;
  blurb?: string;
  codes: string[];
  /** A top-ten row, drawn with big numbers. */
  ranked?: boolean;
  /** Where the row's facts come from, when students should check it. */
  link?: { label: string; url: string };
};

/** Non-credit courses (writing help, first-year groups) are only in search. */
const CREDIT = COURSES.filter((c) => c.credits > 0);
const ROW_LENGTH = 20;
/** Shorter rows look broken, so their courses go to a later row instead. */
const SHORTEST_ROW = 4;
const SEASON = THIS_TERM.split(" ")[0]!.toLowerCase();

type Order = (a: Course, b: Course) => number;
const first = (...orders: Order[]): Order => {
  return (a, b) => {
    for (const order of orders) {
      const difference = order(a, b);
      if (difference) return difference;
    }
    return a.code < b.code ? -1 : 1;
  };
};

const runningFirst: Order = (a, b) => Number(runsThisTerm(b.code)) - Number(runsThisTerm(a.code));

/** Your own year first, then the year below, then the year above. No year: lowest first. */
const byYear =
  (year: number | null): Order =>
  (a, b) => {
    const gap = (c: Course) => {
      const level = Math.max(c.level, 100);
      if (!year) return level;
      const difference = level - Math.min(year, 4) * 100;
      return difference > 0 ? difference + 50 : -difference;
    };
    return gap(a) - gap(b);
  };

const REDDIT_ORDER = { easy: 0, none: 1, split: 2, hard: 3 };
/** Easy, then nothing said, then mixed, then hard. */
const easiestFirst: Order = (a, b) => {
  const rank = (c: Course) => REDDIT_ORDER[getRedditOpinion(c.code)?.kind ?? "none"];
  return rank(a) - rank(b);
};
/** The surest "easy" first: what most people say, about the courses most people talk about. */
const surestEasy: Order = (a, b) => {
  const sure = (c: Course) => {
    const opinion = getRedditOpinion(c.code);
    return opinion ? opinion.easy - 3 * opinion.hard : 0;
  };
  return sure(b) - sure(a);
};

const isEasy = (c: Course) => getRedditOpinion(c.code)?.kind === "easy";
/** Any student can start it this term without having taken anything first. */
const walkIn = (c: Course) => openThisTerm(c.code) && hasNoPrereqs(c);
const UPPER = 3;

const AREAS = [
  { id: "science", name: "science", emoji: "🧪" },
  { id: "humanities", name: "humanities", emoji: "🎨" },
  { id: "social", name: "social science", emoji: "⚖️" },
] as const satisfies ReadonlyArray<{ id: FilterId; name: string; emoji: string }>;

/** The area most of a program's own courses count in, which its students don't need to look for. */
function ownArea(major: Major | undefined): FilterId | null {
  if (!major) return null;
  const own = COURSES.filter((c) => major.core.includes(c.subject));
  let best: { id: FilterId; count: number } | null = null;
  for (const { id } of AREAS) {
    const count = own.filter((c) => matchesFilter(c, id)).length;
    if (count > (best?.count ?? 0)) best = { id, count };
  }
  return best?.id ?? null;
}

type Mine = {
  /** What the program's requirements name: running this term first, then by year. */
  required: Course[];
  /** Everything else in the program's subjects that runs this term. */
  others: Course[];
};

function programCourses(major: Major, year: number | null): Mine {
  const wanted = getRequirements(major.id);
  const codes = new Set(wanted ? [...wanted.core, ...wanted.choose.flat()] : []);
  const ownFirst: Order = (a, b) =>
    Number(major.core.includes(b.subject)) - Number(major.core.includes(a.subject));
  const coreFirst: Order = (a, b) =>
    Number(requirementRole(major.id, b.code) === "core") -
    Number(requirementRole(major.id, a.code) === "core");
  return {
    required: [...codes]
      .map(getCourse)
      .filter((c): c is Course => c !== undefined)
      .sort(first(runningFirst, byYear(year), ownFirst, coreFirst, byPopularity)),
    others: CREDIT.filter(
      (c) => major.core.includes(c.subject) && runsThisTerm(c.code) && !codes.has(c.code),
    ).sort(first(byYear(year), byPopularity)),
  };
}

type Row = Omit<Rail, "codes"> & { from: Course[]; order?: Order; always?: boolean };

const NONE: ReadonlySet<string> = new Set();

/** Fills the rows in order. A course appears once, in the first row that wants it. */
function fill(rows: Row[], full: ReadonlySet<string>, taken: ReadonlySet<string>): Rail[] {
  const used = new Set(taken);
  const rails: Rail[] = [];
  for (const { from, order, always, ...rail } of rows) {
    const fresh = from.filter((c) => !used.has(c.code));
    if (fresh.length < (always ? 1 : SHORTEST_ROW)) continue;
    if (order) fresh.sort(order);
    // A course with no seats goes behind the ones with room, but ahead of ones not running.
    const place = (c: Course) => (full.has(c.code) ? 1 : 0) + (runsThisTerm(c.code) ? 0 : 2);
    if (full.size > 0) fresh.sort((a, b) => place(a) - place(b));
    const codes = fresh.slice(0, ROW_LENGTH).map((c) => c.code);
    codes.forEach((code) => used.add(code));
    rails.push({ ...rail, codes });
  }
  return rails;
}

const topTen: Rail = {
  title: `🔥 Top 10 at UTM this ${SEASON}`,
  blurb: `The courses with the most students in ${THIS_TERM}`,
  codes: TOP_TEN.map(([code]) => code),
  ranked: true,
};

/** Short lists of requirements are topped up with more from the program's own subjects. */
const TOPPED_UP = 8;

function requirementsRow(major: Major, { required, others }: Mine): Row {
  const short = required.length < TOPPED_UP;
  return {
    title: `🎯 Your ${major.name} courses`,
    blurb:
      `What the major asks for, starting with ${THIS_TERM}` +
      (short ? ", then more in the subject" : ""),
    link: { label: "Official rules", url: getRequirements(major.id)?.url ?? "" },
    from: short ? [...required, ...others.slice(0, 12)] : required,
    always: true,
  };
}

/** Easy, open to everyone, no prerequisites, and outside the program's own subjects. */
export function easyElectives(majorId: string | null): Course[] {
  const own = new Set(getMajor(majorId)?.core);
  return CREDIT.filter((c) => walkIn(c) && isEasy(c) && !own.has(c.subject)).sort(
    first(surestEasy, byPopularity),
  );
}

function everything(
  major: Major | undefined,
  year: number | null,
  full: ReadonlySet<string>,
  taken: ReadonlySet<string>,
): Rail[] {
  const own = new Set(major?.core);
  const mine = major && programCourses(major, year);
  const outside = CREDIT.filter((c) => walkIn(c) && !own.has(c.subject));
  const skip = ownArea(major);

  // Only so many first-year credits count towards a degree, so later years see 200-levels first.
  const higherFirst: Order = (a, b) =>
    year && year > 1 ? Number(b.level >= 200) - Number(a.level >= 200) : 0;
  const easy: Row = {
    title: `🪶 Easy electives this ${SEASON}`,
    blurb: "Reddit calls them easy, and they have no prerequisites",
    from: outside.filter(isEasy),
    order: first(higherFirst, surestEasy, byPopularity),
  };
  const online: Row = {
    title: `💻 Online this ${SEASON}`,
    blurb: "No commute. Tests can still be on campus.",
    from: CREDIT.filter((c) => isOnline(c.code) && openThisTerm(c.code)),
    order: first(easiestFirst, byPopularity),
  };
  const areas: Row[] = AREAS.filter(({ id }) => id !== skip).map(({ id, name, emoji }) => ({
    title: `${emoji} Need a ${name} credit?`,
    blurb: "Honours degrees need 1.0 in each area. These have no prerequisites.",
    from: outside.filter((c) => matchesFilter(c, id) && c.level <= 200),
    order: first(higherFirst, easiestFirst, byPopularity),
  }));

  if (!major || !mine) {
    const more: Row = {
      title: "🎒 More first-year courses",
      blurb: `Big ones starting in ${THIS_TERM}`,
      from: CREDIT.filter((c) => c.level === 100 && runsThisTerm(c.code)),
      order: byPopularity,
    };
    return [topTen, ...fill([easy, online, ...areas, more], full, taken)];
  }

  const upperYear = year !== null && year >= UPPER;
  const more: Row = {
    title: upperYear
      ? `🎓 Upper-year ${major.name} this ${SEASON}`
      : `📚 More ${major.name} this ${SEASON}`,
    blurb: upperYear ? "300- and 400-level, your year first" : "Beyond what the major asks for",
    from: upperYear
      ? [...mine.required, ...mine.others]
          .filter((c) => c.level >= 300 && runsThisTerm(c.code))
          .sort(first(byYear(year), byPopularity))
      : mine.others,
  };
  const asked = requirementsRow(major, mine);
  const rows = fill(
    upperYear ? [more, asked, easy, online, ...areas] : [asked, easy, online, ...areas, more],
    full,
    taken,
  );
  // The ranking is always whole, even when another row shows one of its courses.
  rows.splice(2, 0, topTen);
  return rows;
}

const FILTER_NAMES: Partial<Record<FilterId, string>> = {
  science: "science",
  social: "social science",
  humanities: "humanities",
  l100: "100-level",
  l200: "200-level",
  online: "online",
  open: "no-prerequisite",
};

function filtered(
  filter: FilterId,
  major: Major | undefined,
  year: number | null,
  full: ReadonlySet<string>,
  taken: ReadonlySet<string>,
): Rail[] {
  const pool = CREDIT.filter((c) => matchesFilter(c, filter));
  const running = pool.filter((c) => runsThisTerm(c.code));
  const name = FILTER_NAMES[filter];
  const courses = name ? `${name} courses` : "courses";
  const byLevel = filter !== "l100" && filter !== "l200";
  const now = first(runningFirst, byPopularity);
  const mine = major && programCourses(major, year);
  const groups: Row[] = byLevel
    ? [
        { title: "First year", from: pool.filter((c) => c.level <= 100), order: now },
        { title: "Second year", from: pool.filter((c) => c.level === 200), order: now },
        { title: "Third and fourth year", from: pool.filter((c) => c.level >= 300), order: now },
      ]
    : AREAS.map(({ id, name: area, emoji }) => ({
        title: `${emoji} ${area[0]!.toUpperCase()}${area.slice(1)}`,
        from: pool.filter((c) => matchesFilter(c, id)),
        order: now,
      }));
  const rows = fill(
    [
      ...(mine
        ? [
            {
              ...requirementsRow(major!, mine),
              from: mine.required.filter((c) => matchesFilter(c, filter)),
              blurb: "What the major asks for",
              always: false,
            },
          ]
        : []),
      {
        title: `🪶 Easy ${courses} this ${SEASON}`,
        blurb: "Reddit calls them easy",
        from: running.filter(isEasy),
        order: first(surestEasy, byPopularity),
      },
      {
        title: `🔥 More popular ${courses} this ${SEASON}`,
        blurb: "Most students first",
        from: running,
        order: byPopularity,
      },
      ...groups,
    ],
    full,
    taken,
  );
  // Too few matches for several rows: one row with all of them.
  return rows.length > 0
    ? rows
    : fill(
        [{ title: "Everything that matches", from: pool, order: now, always: true }],
        full,
        taken,
      );
}

export function getFeed(
  majorId: string | null,
  {
    filter = "all",
    year = null,
    full = NONE,
    taken = NONE,
  }: {
    filter?: FilterId;
    year?: number | null;
    /** Courses with no seats left. */
    full?: ReadonlySet<string>;
    /** Courses they've already taken, which are left out. */
    taken?: ReadonlySet<string>;
  } = {},
): Rail[] {
  const major = getMajor(majorId);
  return filter === "all"
    ? everything(major, year, full, taken)
    : filtered(filter, major, year, full, taken);
}

/**
 * The cards in the hero: courses a student could start this term. Their program's first, or, with
 * no program, big ones anyone can walk into, each from a different subject.
 */
export function getFeaturedDeck(
  majorId: string | null,
  {
    year = null,
    size = 5,
    taken = NONE,
  }: { year?: number | null; size?: number; taken?: ReadonlySet<string> } = {},
): Course[] {
  const major = getMajor(majorId);
  const mine = major && programCourses(major, year);
  const subjects = new Set(major?.core);
  const own = (
    mine ? [...mine.required.filter((c) => runsThisTerm(c.code)), ...mine.others] : []
  ).filter((c) => !taken.has(c.code));
  if (year !== null && year >= UPPER) own.sort(first(byYear(year), byPopularity));
  // The first card is the biggest thing on the page: make it the program's own subject.
  const ownSubject = (c: Course) => subjects.has(c.subject);
  const deck = [...own.filter(ownSubject), ...own.filter((c) => !ownSubject(c))].slice(0, size);
  const open = CREDIT.filter((c) => walkIn(c) && c.level <= 200 && !taken.has(c.code)).sort(
    first((a, b) => Number(isEasy(b)) - Number(isEasy(a)), byPopularity),
  );
  for (const c of open) {
    if (deck.length >= size) break;
    if (subjects.has(c.subject)) continue;
    subjects.add(c.subject);
    deck.push(c);
  }
  return deck;
}
