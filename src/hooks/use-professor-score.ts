import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";

/** Looks up a Rate My Professors score. The scores cover everyone, so they load on their own. */
export function useProfessorScore(enabled = true) {
  const { data } = useQuery({
    queryKey: ["professor-scores"],
    queryFn: () => import("@/lib/professor-ratings"),
    staleTime: Infinity,
    gcTime: Infinity,
    enabled,
  });
  return useCallback(
    (name: string): number | undefined =>
      data?.SHOW_RMP_SCORES ? data.getProfessorRating(name)?.rating : undefined,
    [data],
  );
}
