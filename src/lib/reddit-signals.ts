import data from "./reddit-signals.json";

// Gold = Reddit mostly calls the course easy, red = mostly hard. Counts are [easy, hard]
// opinions from classified Reddit comments, so a course needs enough opinions to count.
export const REDDIT_MIN_VOTES = 10;
export const REDDIT_EASY_SHARE = 0.7;
export const REDDIT_HARD_SHARE = 0.7;

export type RedditSignal = {
  kind: "easy" | "hard";
  percent: number;
  votes: number;
  easy: number;
  hard: number;
};

const COUNTS = data.courses as unknown as Record<string, [number, number]>;

/** How many opinions all of this rests on. */
export const REDDIT_OPINIONS = Object.values(COUNTS).reduce(
  (n, [easy, hard]) => n + easy + hard,
  0,
);

// Catalog codes end in the credit weight and campus (PHY100H5, PSY100Y5); Reddit says PHY100.
const shortCode = (code: string) => code.replace(/[HY]\d$/, "");

/** What Reddit thinks, including when it can't agree. `percent` is the bigger side's share. */
export type RedditOpinion = Omit<RedditSignal, "kind"> & { kind: "easy" | "hard" | "split" };

export function getRedditOpinion(code: string): RedditOpinion | null {
  const counts = COUNTS[shortCode(code)];
  if (!counts) return null;
  const [easy, hard] = counts;
  const votes = easy + hard;
  if (votes < REDDIT_MIN_VOTES) return null;
  const kind =
    easy / votes >= REDDIT_EASY_SHARE
      ? "easy"
      : hard / votes >= REDDIT_HARD_SHARE
        ? "hard"
        : "split";
  return { kind, percent: Math.round((100 * Math.max(easy, hard)) / votes), votes, easy, hard };
}

/** "58% easy", or "50/50" when neither side is ahead. */
export function redditLean({ easy, hard, percent }: RedditOpinion): string {
  return easy === hard ? "50/50" : `${percent}% ${easy > hard ? "easy" : "hard"}`;
}

/** Only a clear verdict, which is what turns a course gold or red. */
export function getRedditSignal(code: string): RedditSignal | null {
  const opinion = getRedditOpinion(code);
  return opinion && opinion.kind !== "split" ? { ...opinion, kind: opinion.kind } : null;
}

// Optional hand-written take on *why* Reddit calls a course easy or hard ("light weekly
// quizzes", "brutal problem sets"). The scraped data only has easy/hard counts, so this
// starts empty: add an entry only when it paraphrases real r/UTM threads, never made up.
// Keys use the short Reddit code (MAT102, not MAT102H5).
export const REDDIT_TAKES: Partial<Record<string, string>> = {};

export function getRedditTake(code: string): string | null {
  return REDDIT_TAKES[shortCode(code)] ?? null;
}
