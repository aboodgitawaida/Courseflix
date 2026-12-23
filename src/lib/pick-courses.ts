import { COURSES, STARTER_CODES, countUnlocks, getCourse, type Course } from "@/lib/courses";
import { getMajor } from "@/lib/majors";
import { getRedditOpinion, getRedditSignal } from "@/lib/reddit-signals";
import { scheduleLabel } from "@/lib/schedule";

/** A list of courses to tick on the quick rating page. */
export type PickGroup = {
  key: string;
  title: string;
  /** Everything in the group, the program's own subjects first. */
  courses: Course[];
  /** The ones to show before "Show all". */
  likely: ReadonlySet<string>;
};

const YEARS = [
  { key: "y1", title: "1st year", from: 0, to: 100, show: 16 },
  { key: "y2", title: "2nd year", from: 200, to: 200, show: 14 },
  { key: "y3", title: "3rd year", from: 300, to: 300, show: 12 },
  { key: "y4", title: "4th year", from: 400, to: 400, show: 8 },
];
/** Not worth a "Show all" button for this many more. */
const A_FEW = 3;

// Nobody publishes how many students take each course, so guess from how often it comes up on
// Reddit, how many courses need it, and whether it runs this year. Only used for ordering.
const reachByCode = new Map<string, number>();
function reach(course: Course) {
  let points = reachByCode.get(course.code);
  if (points === undefined) {
    points =
      (getRedditOpinion(course.code)?.votes ?? 0) +
      countUnlocks(course.code) +
      (scheduleLabel(course.code) ? 5 : 0);
    reachByCode.set(course.code, points);
  }
  return points;
}
const byReach = (a: Course, b: Course) => reach(b) - reach(a) || (a.code < b.code ? -1 : 1);

/** At most `each` courses from any one subject, in the order given. */
function capPerSubject(courses: Course[], each: number) {
  const seen = new Map<string, number>();
  return courses.filter((c) => {
    const count = (seen.get(c.subject) ?? 0) + 1;
    seen.set(c.subject, count);
    return count <= each;
  });
}

function likelyOnes(courses: Course[], core: ReadonlySet<string>, show: number) {
  if (courses.length <= show + A_FEW) return new Set(courses.map((c) => c.code));
  const ranked = [...courses].sort(byReach);
  const own = ranked.filter((c) => core.has(c.subject));
  // Mostly the program's own courses, then a couple from every other subject it needs, so one
  // busy subject (first-year math, say) can't push the rest off the list.
  const first = [
    ...own.slice(0, Math.ceil(show * 0.7)),
    ...capPerSubject(
      ranked.filter((c) => !core.has(c.subject)),
      2,
    ),
    ...ranked,
  ];
  return new Set([...new Set(first.map((c) => c.code))].slice(0, show));
}

/** Well-known first- and second-year courses, a couple per subject, in code order. */
function popular(skip: ReadonlySet<string>, count: number) {
  const known = [
    ...STARTER_CODES.map(getCourse),
    ...COURSES.filter((c) => c.level <= 200 && getRedditSignal(c.code)?.kind === "easy"),
  ].filter((c): c is Course => !!c && !skip.has(c.subject));
  return capPerSubject([...new Set(known)].sort(byReach), 2)
    .slice(0, count)
    .sort((a, b) => (a.code < b.code ? -1 : 1));
}

/**
 * Courses to offer someone who is listing what they've taken: their program's subjects year by
 * year, then popular courses from elsewhere. Without a program, popular first- and second-years.
 */
export function pickGroups(majorId: string | null): PickGroup[] {
  const program = getMajor(majorId);
  const whole = (key: string, title: string, courses: Course[]): PickGroup => ({
    key,
    title,
    courses,
    likely: new Set(courses.map((c) => c.code)),
  });

  if (!program) {
    const second = capPerSubject(COURSES.filter((c) => c.level === 200).sort(byReach), 2);
    return [
      whole(
        "y1",
        "Popular first-year courses",
        STARTER_CODES.map(getCourse).filter((c): c is Course => !!c),
      ),
      whole("y2", "Popular second-year courses", second.slice(0, 12)),
    ];
  }

  const core = new Set(program.core);
  const subjects = new Set([...program.core, ...program.support]);
  const own = COURSES.filter((c) => subjects.has(c.subject)).sort(
    (a, b) =>
      Number(core.has(b.subject)) - Number(core.has(a.subject)) || (a.code < b.code ? -1 : 1),
  );
  const years = YEARS.map(({ key, title, from, to, show }) => {
    const courses = own.filter((c) => c.level >= from && c.level <= to);
    return { key, title, courses, likely: likelyOnes(courses, core, show) };
  });
  return [...years, whole("outside", "Outside your program", popular(subjects, 12))].filter(
    (group) => group.courses.length > 0,
  );
}
