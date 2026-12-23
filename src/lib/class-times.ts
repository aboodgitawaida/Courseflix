import { useQuery } from "@tanstack/react-query";
import type { Term } from "./term-offerings";

export type RawMeeting = [day: number, start: number, end: number, room: string];
export type RawSection = [name: string, online: 0 | 1, meetings: RawMeeting[], goesWith?: string[]];
export type RawClassTimes = Partial<Record<Term, Record<string, RawSection[]>>>;

/** Days count from Monday = 1. Times are minutes after midnight. */
export type Meeting = { day: number; start: number; end: number; room: string };
export type Section = {
  /** "LEC0101" */
  name: string;
  kind: string;
  online: boolean;
  meetings: Meeting[];
  /** Evenings or weekends held for tests. The timetable says to ignore clashes between these. */
  tests: Meeting[];
  /** Other sections this one has to be taken with, e.g. a tutorial and its lab. */
  goesWith: string[];
};

const DAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const dayName = (day: number) => DAYS[day] ?? "";

const KIND_NAMES: Record<string, string> = { LEC: "Lecture", TUT: "Tutorial", PRA: "Practical" };
export const kindName = (kind: string) => KIND_NAMES[kind] ?? kind;

/** Building codes as listed on UTM's own timetable (student.utm.utoronto.ca/timetable). */
const BUILDINGS: Record<string, string> = {
  CC: "CCT Building",
  DH: "Deerfield Hall",
  DV: "Davis Building",
  IB: "Instructional Centre",
  KN: "Kaneff Centre",
  MN: "Maanjiwe nendamowinan",
  SH: "Sheridan College",
};
export const buildingName = (code: string) => BUILDINGS[code] ?? code;

export function readSection([name, online, meetings, goesWith = []]: RawSection): Section {
  const all = meetings.map(([day, start, end, room]) => ({ day, start, end, room }));
  return {
    name,
    kind: name.slice(0, 3),
    online: online === 1,
    meetings: all.filter((m) => m.room !== "test"),
    tests: all.filter((m) => m.room === "test"),
    goesWith,
  };
}

let loading: Promise<RawClassTimes> | null = null;
/** Every section's times. Its own download, so only pages that show times fetch it. */
export function loadClassTimes(): Promise<RawClassTimes> {
  loading ??= import("./class-times-data").then(
    (m) => m.CLASS_TIMES,
    (error) => {
      loading = null; // let a later try download it again
      throw error;
    },
  );
  return loading;
}

export function useClassTimes(enabled = true) {
  return useQuery({
    queryKey: ["class-times"],
    queryFn: loadClassTimes,
    staleTime: Infinity,
    gcTime: Infinity,
    enabled,
  });
}

export function sectionsOf(times: RawClassTimes | undefined, term: Term, code: string): Section[] {
  return (times?.[term]?.[code] ?? []).map(readSection);
}

function clock(minutes: number) {
  const hour = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return {
    text: `${hour % 12 === 0 ? 12 : hour % 12}${rest ? `:${String(rest).padStart(2, "0")}` : ""}`,
    half: hour < 12 ? "am" : "pm",
  };
}

/** 540, 660 -> "9–11 am"; 660, 780 -> "11 am–1 pm" */
export function formatRange(start: number, end: number) {
  const from = clock(start);
  const to = clock(end);
  return from.half === to.half
    ? `${from.text}–${to.text} ${to.half}`
    : `${from.text} ${from.half}–${to.text} ${to.half}`;
}

/** A section's week in words, joining days that share a time: "Mon & Wed 9–10 am, Fri 1–3 pm". */
export function formatMeetings(meetings: Meeting[]): string {
  const byTime = new Map<string, number[]>();
  for (const m of meetings) {
    const time = formatRange(m.start, m.end);
    byTime.set(time, [...(byTime.get(time) ?? []), m.day]);
  }
  return [...byTime]
    .map(([time, days]) => {
      const names = [...new Set(days)].map(dayName);
      const last = names.pop();
      return `${names.length ? `${names.join(", ")} & ${last}` : last} ${time}`;
    })
    .join(", ");
}

const overlap = (a: Meeting, b: Meeting) => a.day === b.day && a.start < b.end && b.start < a.end;

/** Some tutorials and labs only pair up with certain sections of the same course. */
function goTogether(a: Section, b: Section) {
  const allows = (from: Section, to: Section) => {
    const sameKind = from.goesWith.filter((name) => name.startsWith(to.kind));
    return sameKind.length === 0 || sameKind.includes(to.name);
  };
  if (!allows(a, b) || !allows(b, a)) return false;
  // Labs often list a tutorial and practical at the same time and pair them up on purpose.
  const paired = a.goesWith.includes(b.name) || b.goesWith.includes(a.name);
  return paired || !a.meetings.some((x) => b.meetings.some((y) => overlap(x, y)));
}

export type CourseSections = { code: string; sections: Section[] };
export type Pick = { code: string; section: Section };
export type Week = { picks: Pick[]; days: number; gapMinutes: number };
export type Plan = {
  /** The best weeks found, best first. Empty when nothing fits. */
  weeks: Week[];
  /** False when it stopped before trying everything, so "nothing fits" isn't certain. */
  certain: boolean;
};

// A week is seven numbers, one per day, with a bit for each half hour from 7 am. Checking two
// weeks for a clash is then seven ANDs, which is what lets a phone try thousands of them.
type Busy = number[];
const FIRST_HALF_HOUR = 14;
const WHOLE_WEEK = 0b1111111;

function busyFrom(meetings: Meeting[]): Busy {
  const busy = [0, 0, 0, 0, 0, 0, 0];
  for (const { day, start, end } of meetings) {
    const from = Math.floor(start / 30) - FIRST_HALF_HOUR;
    const to = Math.ceil(end / 30) - FIRST_HALF_HOUR;
    for (let slot = from; slot < to; slot++) busy[day - 1]! |= 1 << slot;
  }
  return busy;
}
const clashes = (a: Busy, b: Busy) => a.some((slots, day) => (slots & b[day]!) !== 0);
const both = (a: Busy, b: Busy) => a.map((slots, day) => slots | b[day]!);
const daysOf = (busy: Busy) =>
  busy.reduce((days, slots, day) => (slots === 0 ? days : days | (1 << day)), 0);

function countBits(n: number) {
  let count = 0;
  for (let rest = n; rest !== 0; rest &= rest - 1) count++;
  return count;
}

/** Free half hours stuck between two classes. */
function waiting(campus: Busy) {
  let slots = 0;
  for (const day of campus) {
    if (day === 0) continue;
    const last = 31 - Math.clz32(day);
    const first = 31 - Math.clz32(day & -day);
    slots += last - first + 1 - countBits(day);
  }
  return slots;
}

/** One full way to take a course: a lecture, plus a tutorial and practical if it has them. */
type Way = { code: string; sections: Section[]; busy: Busy; campus: Busy; days: number };

function waysToTake({ code, sections }: CourseSections): Way[] {
  const kinds = new Map<string, Section[]>();
  for (const section of sections)
    kinds.set(section.kind, [...(kinds.get(section.kind) ?? []), section]);
  let combos: Section[][] = [[]];
  for (const options of kinds.values())
    combos = combos.flatMap((combo) =>
      options
        .filter((option) => combo.every((section) => goTogether(section, option)))
        .map((option) => [...combo, option]),
    );
  const ways = new Map<string, Way>();
  for (const combo of combos) {
    const busy = busyFrom(combo.flatMap((s) => s.meetings));
    const campus = busyFrom(combo.filter((s) => !s.online).flatMap((s) => s.meetings));
    const key = `${busy.join()}|${campus.join()}`;
    // Sections at the same times are the same choice here.
    if (!ways.has(key))
      ways.set(key, { code, sections: combo, busy, campus, days: daysOf(campus) });
  }
  return [...ways.values()];
}

/** Comparisons allowed in one plan. Takes a phone a fraction of a second at worst. */
const EFFORT = 1_500_000;
/** Enough weeks to look at for one set of days before trying the next. */
const WEEKS_PER_SET = 1500;

/** Every set of weekdays, smallest first. */
const DAY_SETS = Array.from({ length: WHOLE_WEEK }, (_, i) => i + 1).sort(
  (a, b) => countBits(a) - countBits(b) || a - b,
);

/**
 * Picks sections for every course so that nothing overlaps, going for the fewest days on campus
 * and then the least waiting around.
 */
export function planWeeks(courses: CourseSections[], most = 5): Plan {
  const all = courses.map(waysToTake).filter((ways) => ways.length > 0);
  if (all.length < courses.length) return { weeks: [], certain: true };
  let effort = EFFORT;

  /** Weeks that use only these days. The course with the fewest ways left always goes next. */
  const search = (days: number, wanted: number): Way[][] => {
    const found: Way[][] = [];
    const visit = (left: Way[][], busy: Busy, campus: Busy, chosen: Way[]) => {
      if (left.length === 0) {
        found.push(chosen);
        return;
      }
      const next = left.reduce((a, b) => (b.length < a.length ? b : a));
      const rest = left.filter((ways) => ways !== next);
      const ordered = next
        .map((way) => ({ way, campus: both(campus, way.campus) }))
        .sort((a, b) => waiting(a.campus) - waiting(b.campus));
      for (const option of ordered) {
        if (found.length >= wanted || effort <= 0) return;
        const taken = both(busy, option.way.busy);
        const open: Way[][] = [];
        for (const ways of rest) {
          effort -= ways.length;
          const fits = ways.filter((way) => !clashes(way.busy, taken));
          if (fits.length === 0) break;
          open.push(fits);
        }
        if (open.length === rest.length) visit(open, taken, option.campus, [...chosen, option.way]);
      }
    };
    const start = all.map((ways) => ways.filter((way) => (way.days & ~days) === 0));
    const free = busyFrom([]);
    if (start.every((ways) => ways.length > 0)) visit(start, free, free, []);
    return found;
  };

  // First whether it can be done at all, then the best way to do it.
  const [any] = search(WHOLE_WEEK, 1);
  if (!any) return { weeks: [], certain: effort > 0 };
  const weeks = new Map<string, { week: Week; size: number }>();
  const keep = (ways: Way[]) => {
    const campus = ways.reduce((sum, way) => both(sum, way.campus), busyFrom([]));
    const busy = ways.reduce((sum, way) => both(sum, way.busy), busyFrom([]));
    const days = countBits(daysOf(campus));
    const picks = courses.flatMap(({ code }) =>
      ways
        .filter((way) => way.code === code)
        .flatMap((way) => way.sections.map((section) => ({ code, section }))),
    );
    weeks.set(busy.join(), {
      week: { picks, days, gapMinutes: waiting(campus) * 30 },
      size: days,
    });
  };
  keep(any);
  let size = 0;
  for (const days of [0, ...DAY_SETS]) {
    // Every set of this size gets a turn, so the best week isn't missed.
    if (countBits(days) > size) {
      size = countBits(days);
      if ([...weeks.values()].filter((w) => w.size < size).length >= most) break;
    }
    search(days, WEEKS_PER_SET).forEach(keep);
    if (effort <= 0) break;
  }
  return {
    weeks: [...weeks.values()]
      .map(({ week }) => week)
      .sort((a, b) => a.days - b.days || a.gapMinutes - b.gapMinutes)
      .slice(0, most),
    certain: true,
  };
}

/** Whether a course has a set of sections that fits around a week as it stands. */
export function fitsAround(week: Week, course: CourseSections): boolean {
  const taken = busyFrom(week.picks.flatMap(({ section }) => section.meetings));
  return waysToTake(course).some((way) => !clashes(way.busy, taken));
}

/** Pairs of courses that can't be taken together however you choose their sections. */
export function findClashes(courses: CourseSections[]): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (let i = 0; i < courses.length; i++)
    for (let j = i + 1; j < courses.length; j++) {
      const { weeks, certain } = planWeeks([courses[i]!, courses[j]!], 1);
      if (weeks.length === 0 && certain) out.push([courses[i]!.code, courses[j]!.code]);
    }
  return out;
}
