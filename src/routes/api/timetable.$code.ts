import { createFileRoute } from "@tanstack/react-router";
import { getCourse } from "@/lib/courses";

/** One course's sections, seats and instructors, straight from U of T's timetable. */
export const Route = createFileRoute("/api/timetable/$code")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        // Only real UTM courses, so this can't be used to ask the timetable anything else.
        if (!getCourse(params.code)) return Response.json({ error: "unknown" }, { status: 404 });
        try {
          const { fetchLiveCourse } = await import("@/lib/timetable.server");
          return Response.json(await fetchLiveCourse(params.code), {
            headers: {
              "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=300",
            },
          });
        } catch (error) {
          console.error("Live timetable failed:", error);
          return Response.json({ error: "unavailable" }, { status: 503 });
        }
      },
    },
  },
});
