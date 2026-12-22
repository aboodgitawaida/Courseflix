/** Reviews needed before the site shows a course's averages. One or two people aren't a verdict. */
export const MIN_REVIEWS_TO_QUOTE = 3;

export function hasEnoughReviews<T extends { rating_count: number }>(
  stats: T | null | undefined,
): stats is T {
  return !!stats && stats.rating_count >= MIN_REVIEWS_TO_QUOTE;
}

/** "1 review", "2 reviews". */
export const reviewCountLabel = (count: number) => `${count} review${count === 1 ? "" : "s"}`;
