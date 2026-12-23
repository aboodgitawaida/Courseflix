import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { moderateReview } from "./review-moderation.server";
import { canPostReviews } from "./review-verification.server";
import { serverLog } from "./server-log";
import type { SaveRatingsResult } from "./submit-ratings";
import type { ParsedRating } from "./validation";

/**
 * Posts a group of ratings for one person. It only ever adds: a course they have already rated is
 * left exactly as it is, so a quick rating can't replace a review they wrote.
 */
export async function saveRatings(
  admin: SupabaseClient<Database>,
  userId: string,
  ratings: ParsedRating[],
): Promise<SaveRatingsResult> {
  const result: SaveRatingsResult = { saved: [], alreadyRated: [], blocked: [] };
  if (!(await canPostReviews(admin, userId))) {
    return { ...result, error: "Confirm your email before posting ratings." };
  }

  const verdicts = await Promise.all(
    ratings.map((r) =>
      moderateReview({ courseCode: r.course_code, profName: r.prof_name, comment: r.comment }),
    ),
  );
  const allowed: ParsedRating[] = [];
  ratings.forEach((rating, i) => {
    const verdict = verdicts[i]!;
    if (verdict.allowed) allowed.push(rating);
    else result.blocked.push({ code: rating.course_code, message: verdict.message });
  });
  if (allowed.length === 0) return result;

  // With ignoreDuplicates the database skips existing rows and returns only the new ones.
  const { data, error } = await admin
    .from("course_ratings")
    .upsert(
      allowed.map((rating) => ({ ...rating, user_id: userId })),
      { onConflict: "user_id,course_code", ignoreDuplicates: true },
    )
    .select("course_code");
  if (error) {
    serverLog.error("ratings_save_failed", { provider_code: error.code ?? null });
    return { ...result, error: "Could not save your ratings. Please try again." };
  }
  const saved = new Set(data.map((row) => row.course_code));
  for (const { course_code: code } of allowed)
    (saved.has(code) ? result.saved : result.alreadyRated).push(code);
  return result;
}
