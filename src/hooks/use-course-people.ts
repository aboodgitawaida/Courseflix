import { useQuery } from "@tanstack/react-query";

/** Who teaches a course, for places that open it without its page's loader. */
export function useCoursePeople(code: string | undefined) {
  const { data } = useQuery({
    queryKey: ["course-people", code],
    queryFn: async () => (await import("@/lib/course-people")).getCoursePeople(code!),
    enabled: Boolean(code),
    staleTime: Infinity,
  });
  return data;
}
