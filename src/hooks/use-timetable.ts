import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useHydrated } from "@/hooks/use-hydrated";
import { runsThisTerm } from "@/lib/glance";
import type { LiveCourse, SeatsNow } from "@/lib/timetable";

// Live answers from U of T's timetable, through our own /api routes. Everything that uses these
// also works without them: the site then shows the times it shipped with, and no seat counts.
// The server never has live numbers, so they wait until each part of the page has hydrated.

async function read<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return (await res.json()) as T;
}

const FRESH_MS = 2 * 60_000;
const liveCourse = (code: string) => ({
  queryKey: ["live-timetable", code],
  queryFn: () => read<LiveCourse>(`/api/timetable/${code}`),
  staleTime: FRESH_MS,
  retry: 1,
  enabled: runsThisTerm(code),
});

/** A course's sections, seats and teachers right now. */
export function useLiveCourse(code: string): { data: LiveCourse | undefined; isLoading: boolean } {
  const { data, isLoading } = useQuery(liveCourse(code));
  return useHydrated() ? { data, isLoading } : { data: undefined, isLoading: true };
}

/** The same for several courses at once. Ones that didn't answer are left out. */
export function useLiveCourses(codes: string[]): {
  live: ReadonlyMap<string, LiveCourse>;
  loading: boolean;
} {
  const results = useQueries({ queries: codes.map(liveCourse) });
  const key = codes.map((code, i) => `${code}${results[i]?.data?.at ?? ""}`).join();
  const live = useMemo(
    () =>
      new Map(
        codes.flatMap((code, i) => {
          const data = results[i]?.data;
          return data ? [[code, data] as const] : [];
        }),
      ),
    // `results` is a new array on every render; the key changes only when an answer does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return { live, loading: results.some((r) => r.isLoading) };
}

/** Seats left in every course this term, or undefined until they're known. */
export function useSeatsNow(): Record<string, number> | undefined {
  const { data } = useQuery({
    queryKey: ["seats-now"],
    queryFn: () => read<SeatsNow>("/api/seats"),
    staleTime: 5 * 60_000,
    gcTime: 60 * 60_000,
    retry: 1,
  });
  return useHydrated() ? data?.left : undefined;
}

/** The courses with no seats left. Empty until the live numbers arrive. */
export function useFullCourses(): ReadonlySet<string> {
  const seats = useSeatsNow();
  return useMemo(
    () =>
      new Set(Object.entries(seats ?? {}).flatMap(([code, left]) => (left === 0 ? [code] : []))),
    [seats],
  );
}
