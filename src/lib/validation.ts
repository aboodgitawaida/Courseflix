export function isValidCourseCode(code: string) {
  return /^[A-Z]{2,4}\d{3}[HY]\d$/.test(code);
}

export type RatingValidationInput = {
  course_code: string;
  rating: number;
  difficulty: number;
  workload: number;
  prof_name: string | null;
  comment: string | null;
};

export function validateRatingInput(input: RatingValidationInput) {
  if (!isValidCourseCode(input.course_code)) {
    return "That course code is not valid.";
  }
  if (
    ![input.rating, input.difficulty, input.workload].every(
      (value) => Number.isInteger(value) && value >= 1 && value <= 5,
    )
  ) {
    return "Ratings must be whole numbers from 1 to 5.";
  }
  if (input.prof_name && input.prof_name.length > 80) {
    return "Professor names must be 80 characters or fewer.";
  }
  if (input.comment && input.comment.length > 1000) {
    return "Comments must be 1,000 characters or fewer.";
  }
  return null;
}

const cleanText = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

export type ParsedRating = RatingValidationInput & { would_take_again: boolean };

/** Turns what a browser sent into a rating, or throws with a message for the student. */
export function parseRating(
  raw: Partial<Record<keyof ParsedRating, unknown>> | null | undefined,
): ParsedRating {
  const input: ParsedRating = {
    course_code: String(raw?.course_code ?? "")
      .trim()
      .toUpperCase(),
    rating: Number(raw?.rating),
    difficulty: Number(raw?.difficulty),
    workload: Number(raw?.workload),
    would_take_again: raw?.would_take_again !== false,
    prof_name: cleanText(raw?.prof_name, 81),
    comment: cleanText(raw?.comment, 1001),
  };
  const error = validateRatingInput(input);
  if (error) throw new Error(error);
  return input;
}

/** The most ratings one request may post (each comment is checked before it's published). */
export const RATINGS_PER_REQUEST = 10;

/** The same for a group. "Take again" has to be answered here: it is never assumed. */
export function parseRatings(raw: unknown): ParsedRating[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > RATINGS_PER_REQUEST) {
    throw new Error(`Post between 1 and ${RATINGS_PER_REQUEST} ratings at a time.`);
  }
  return raw.map((item: Partial<ParsedRating> | null) => {
    if (typeof item?.would_take_again !== "boolean") {
      throw new Error("Every rating needs an answer to “Would you take it again?”.");
    }
    return parseRating(item);
  });
}

export function parseShortlistCodes(raw: string[], isKnownCourse: (code: string) => boolean) {
  return parseShortlistCodesWithStats(raw, isKnownCourse).codes;
}

export function parseShortlistCodesWithStats(
  raw: string[],
  isKnownCourse: (code: string) => boolean,
) {
  const normalized = [...new Set(raw.map((code) => code.trim().toUpperCase()))];
  const codes = [...new Set(normalized.filter(isValidCourseCode).filter(isKnownCourse))].slice(
    0,
    30,
  );
  return { codes, skipped: normalized.length - codes.length };
}

export function parseShortlistSearch(search: Record<string, unknown>) {
  return typeof search["ids"] === "string" ? { ids: search["ids"].slice(0, 300) } : {};
}
