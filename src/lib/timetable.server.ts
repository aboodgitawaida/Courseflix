import { THIS_TERM } from "./glance";
import {
  readLiveCourse,
  readSeats,
  sessionOf,
  TIMETABLE_API,
  timetableQuery,
  type LiveCourse,
  type SeatsNow,
  type TimetableCourse,
} from "./timetable";

// Asks U of T's timetable on a student's behalf. Answers are kept for a few minutes here and at
// the edge (see the api routes), so thousands of visits still mean only a handful of requests.

const SESSION = sessionOf(THIS_TERM);
const PATIENCE_MS = 6_000;
const PAGE_SIZE = 100;
const PARALLEL = 4;

type Page = { payload: { pageableCourse: { courses: TimetableCourse[]; total: number } } };

async function ask(page: number, pageSize: number, code?: string) {
  const res = await fetch(TIMETABLE_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    signal: AbortSignal.timeout(PATIENCE_MS),
    body: JSON.stringify(timetableQuery([SESSION], page, pageSize, code)),
  });
  if (!res.ok) throw new Error(`Timetable answered ${res.status}`);
  return ((await res.json()) as Page).payload.pageableCourse;
}

type Kept = { until: number; value: Promise<unknown> };
const kept = new Map<string, Kept>();
const MOST_KEPT = 1000;

/** Runs `load` at most once per `ms`, sharing one request between everyone who asks meanwhile. */
function keep<T>(key: string, ms: number, load: () => Promise<T>): Promise<T> {
  const known = kept.get(key);
  if (known && known.until > Date.now()) return known.value as Promise<T>;
  if (kept.size >= MOST_KEPT) kept.clear();
  const value = load();
  kept.set(key, { until: Date.now() + ms, value });
  value.catch(() => kept.delete(key)); // a failure isn't worth remembering
  return value;
}

export const fetchLiveCourse = (code: string): Promise<LiveCourse> =>
  keep(code, 2 * 60_000, async () => {
    const { courses } = await ask(1, 20, code);
    return readLiveCourse(courses, code, SESSION, new Date());
  });

export const fetchSeats = (): Promise<SeatsNow> =>
  keep("*", 15 * 60_000, async () => {
    const first = await ask(1, PAGE_SIZE);
    const courses = [...first.courses];
    // It decides for itself how many fit on a page, whatever it was asked for.
    const pages = Math.ceil(first.total / Math.max(1, first.courses.length));
    let next = 2;
    await Promise.all(
      Array.from({ length: PARALLEL }, async () => {
        while (next <= pages) courses.push(...(await ask(next++, PAGE_SIZE)).courses);
      }),
    );
    if (courses.length < first.total) throw new Error("Timetable left some courses out");
    return readSeats(courses, SESSION, new Date());
  });
