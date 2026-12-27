import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { splitCodes, isCode } from "@/lib/prereqs";

/** Pairs of courses where only one counts, e.g. MAT135H5 and MAT132H5. */
export function findExclusions(
  planned: string[],
  taken: Iterable<string>,
  rules: Record<string, readonly [excludes: string, alongside?: string | undefined]>,
): Array<[string, string]> {
  const excluded = (code: string) => new Set(splitCodes(rules[code]?.[0] ?? "").filter(isCode));
  const all = [...new Set([...planned, ...taken])];
  const pairs: Array<[string, string]> = [];
  for (const [i, code] of planned.entries())
    for (const other of all) {
      const at = planned.indexOf(other);
      if (other === code || (at >= 0 && at < i)) continue; // each pair once
      if (excluded(code).has(other) || excluded(other).has(code)) pairs.push([code, other]);
    }
  return pairs;
}

export function useExclusions(planned: string[], taken: ReadonlySet<string>) {
  const { data } = useQuery({
    queryKey: ["course-rules"],
    queryFn: async () => (await import("@/lib/course-rules")).COURSE_RULES,
    enabled: planned.length > 0 && planned.length + taken.size > 1,
    staleTime: Infinity,
  });
  return useMemo(() => (data ? findExclusions(planned, taken, data) : []), [data, planned, taken]);
}
