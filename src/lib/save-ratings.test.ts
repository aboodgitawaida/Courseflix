import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { moderateReview } from "./review-moderation.server";
import { canPostReviews } from "./review-verification.server";
import { saveRatings } from "./save-ratings.server";
import type { ParsedRating } from "./validation";

vi.mock("./review-moderation.server", () => ({ moderateReview: vi.fn() }));
vi.mock("./review-verification.server", () => ({ canPostReviews: vi.fn() }));

const rating = (course_code: string, comment: string | null = null): ParsedRating => ({
  course_code,
  rating: 4,
  difficulty: 3,
  workload: 2,
  would_take_again: true,
  prof_name: null,
  comment,
});

/** Behaves like `on conflict do nothing`: only rows that weren't there come back. */
function fakeAdmin(already: string[] = [], error: { code: string } | null = null) {
  const upsert = vi.fn((rows: Array<{ course_code: string }>, _options: unknown) => ({
    select: async () => ({
      data: error ? null : rows.filter((r) => !already.includes(r.course_code)),
      error,
    }),
  }));
  // Anything but an upsert (a delete, say) would throw here.
  return { upsert, admin: { from: () => ({ upsert }) } as unknown as SupabaseClient<Database> };
}

beforeEach(() => {
  vi.mocked(canPostReviews).mockReset().mockResolvedValue(true);
  vi.mocked(moderateReview).mockReset().mockResolvedValue({ allowed: true });
});

describe("saveRatings", () => {
  it("adds new ratings and leaves courses they already rated alone", async () => {
    const { admin, upsert } = fakeAdmin(["MAT102H5"]);
    expect(await saveRatings(admin, "u1", [rating("CSC108H5"), rating("MAT102H5")])).toEqual({
      saved: ["CSC108H5"],
      alreadyRated: ["MAT102H5"],
      blocked: [],
    });
    expect(upsert).toHaveBeenCalledExactlyOnceWith(
      [
        { ...rating("CSC108H5"), user_id: "u1" },
        { ...rating("MAT102H5"), user_id: "u1" },
      ],
      // Without ignoreDuplicates this would replace reviews people have written.
      { onConflict: "user_id,course_code", ignoreDuplicates: true },
    );
  });

  it("holds back only the ratings whose comment was blocked", async () => {
    vi.mocked(moderateReview).mockImplementation(async ({ comment }) =>
      comment
        ? { allowed: false, category: "private_info", message: "Take out the phone number." }
        : { allowed: true },
    );
    const { admin, upsert } = fakeAdmin();
    const both = [rating("CSC108H5", "Call 905…"), rating("MAT102H5")];
    expect(await saveRatings(admin, "u1", both)).toEqual({
      saved: ["MAT102H5"],
      alreadyRated: [],
      blocked: [{ code: "CSC108H5", message: "Take out the phone number." }],
    });
    expect(upsert.mock.lastCall![0]).toHaveLength(1);

    upsert.mockClear();
    expect((await saveRatings(admin, "u1", both.slice(0, 1))).blocked).toHaveLength(1);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("saves nothing until the email is confirmed", async () => {
    vi.mocked(canPostReviews).mockResolvedValue(false);
    const { admin, upsert } = fakeAdmin();
    const result = await saveRatings(admin, "u1", [rating("CSC108H5")]);
    expect(result.error).toContain("Confirm your email");
    expect(upsert).not.toHaveBeenCalled();
    expect(moderateReview).not.toHaveBeenCalled();
  });

  it("says so when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { admin } = fakeAdmin([], { code: "57014" });
    const result = await saveRatings(admin, "u1", [rating("CSC108H5")]);
    expect(result).toMatchObject({ saved: [], alreadyRated: [] });
    expect(result.error).toContain("try again");
  });
});
