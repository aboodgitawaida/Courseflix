import { useQuery } from "@tanstack/react-query";

/** Who teaches each course this year, for searching by name. Loads the first time it's needed. */
export function useProfessorNames(enabled: boolean): ReadonlyMap<string, string[]> | undefined {
  const { data } = useQuery({
    queryKey: ["professor-names"],
    queryFn: async () => {
      const { PUBLISHED_INSTRUCTORS } = await import("./course-instructors");
      return new Map(
        Object.entries(PUBLISHED_INSTRUCTORS).map(([code, list]) => [
          code,
          [...new Set(list.map((person) => person.name))],
        ]),
      );
    },
    staleTime: Infinity,
    gcTime: Infinity,
    enabled,
  });
  return data;
}
