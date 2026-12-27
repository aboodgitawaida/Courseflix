import { createFileRoute } from "@tanstack/react-router";

/** Seats left in every course this term, for cards and filters. */
export const Route = createFileRoute("/api/seats")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { fetchSeats } = await import("@/lib/timetable.server");
          return Response.json(await fetchSeats(), {
            headers: {
              "Cache-Control": "public, max-age=120, s-maxage=900, stale-while-revalidate=86400",
            },
          });
        } catch (error) {
          console.error("Live seats failed:", error);
          return Response.json({ error: "unavailable" }, { status: 503 });
        }
      },
    },
  },
});
