import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReadyRating } from "@/lib/rating-draft";
import { getSessionUser } from "@/lib/session";
import { submitRatings, type SaveRatingsResult } from "@/lib/submit-ratings";
import { RATINGS_PER_REQUEST } from "@/lib/validation";

const SIGNED_OUT = "You've been signed out. Sign in again and your ratings will be here.";
const TRY_AGAIN =
  "That didn't go through. Your ratings are still saved here, so check your connection and try again.";

/** Everything that shows ratings, or counts them. */
const SHOWS_RATINGS = [
  "ratings",
  "rating-stats",
  "my-ratings",
  "bird-courses",
  "achievement-ratings",
  "achievement-earned",
];

/**
 * Posts finished ratings a group at a time. `onGroup` runs after each group, so if the connection
 * drops partway the page already knows which ones went through. Errors are worded for students.
 */
export function usePostRatings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      ratings,
      onGroup,
    }: {
      ratings: ReadyRating[];
      onGroup: (result: SaveRatingsResult) => void;
    }) => {
      const { data: auth } = await getSessionUser();
      if (!auth.user) throw new Error(navigator.onLine ? SIGNED_OUT : TRY_AGAIN);
      for (let i = 0; i < ratings.length; i += RATINGS_PER_REQUEST) {
        const result = await submitRatings({
          data: ratings.slice(i, i + RATINGS_PER_REQUEST).map((r) => ({
            course_code: r.code,
            rating: r.rating,
            difficulty: r.difficulty,
            workload: r.workload,
            would_take_again: r.again,
            prof_name: r.prof.trim() || null,
            comment: r.comment.trim() || null,
          })),
        }).catch((error: unknown) => {
          // What the browser or server calls it (or a whole error page) won't help a student.
          const signedOut = error instanceof Error && error.message.startsWith("Unauthorized");
          throw new Error(signedOut ? SIGNED_OUT : TRY_AGAIN);
        });
        if (result.error) throw new Error(result.error);
        onGroup(result);
      }
    },
    onSettled: () => {
      for (const key of SHOWS_RATINGS) void queryClient.invalidateQueries({ queryKey: [key] });
    },
  });
}
