import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { serverLog } from "./server-log";
import { parseRatings, type ParsedRating } from "./validation";

export type SaveRatingsResult = {
  /** Posted just now. */
  saved: string[];
  /** Left alone because this person had already rated them. */
  alreadyRated: string[];
  /** Not posted, with what the student should change. */
  blocked: Array<{ code: string; message: string }>;
  /** Set when none of the group could be saved. */
  error?: string;
};

// Several ratings at once, for the quick rating page. submitReview posts or edits a single one.
export const submitRatings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: ParsedRating[]) => parseRatings(raw))
  .handler(async ({ data, context }): Promise<SaveRatingsResult> => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { saveRatings } = await import("./save-ratings.server");
      return await saveRatings(supabaseAdmin, context.userId, data);
    } catch (err: unknown) {
      serverLog.error("ratings_save_unexpected_failure", {
        error_type: err instanceof Error ? err.name : typeof err,
      });
      return {
        saved: [],
        alreadyRated: [],
        blocked: [],
        error: "Could not save your ratings. Please try again.",
      };
    }
  });
