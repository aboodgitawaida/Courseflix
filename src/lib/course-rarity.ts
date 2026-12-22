import { BIRD_COURSE_THRESHOLD, useBirdMentions } from "@/lib/ratings";
import { getRedditOpinion, getRedditTake, type RedditOpinion } from "@/lib/reddit-signals";

export type Rarity = "gold" | "red";

export type CourseRarity = {
  rarity: Rarity | null;
  signal: RedditOpinion | null;
  birdMentions: number;
  /** Short pill text, e.g. "easy", "split" or a curated take. Only built from real data. */
  verdict: string | null;
  /** Who said it: Reddit or Courseflix students. */
  source: "Reddit" | "Students";
  /** Evidence line for tooltips and screen readers. */
  detail: string | null;
};

// Gold = Reddit mostly calls it easy or enough students tagged it a bird course;
// red = Reddit mostly calls it hard. When Reddit is split the course keeps its normal look but
// still says so. Shared by the card, the preview and the course page.
export function useCourseRarity(code: string): CourseRarity {
  const { data: birdMentions = 0 } = useBirdMentions(code);
  const signal = getRedditOpinion(code);
  const isGold = birdMentions >= BIRD_COURSE_THRESHOLD || signal?.kind === "easy";
  const isRed = !isGold && signal?.kind === "hard";
  const rarity: Rarity | null = isGold ? "gold" : isRed ? "red" : null;
  const take = getRedditTake(code);

  if (!rarity && signal?.kind === "split") {
    return {
      rarity,
      signal,
      birdMentions,
      verdict: "split",
      source: "Reddit",
      detail: `Reddit is split: ${signal.easy} of ${signal.votes} opinions call this easy, ${signal.hard} call it hard`,
    };
  }
  if (!rarity)
    return { rarity, signal, birdMentions, verdict: null, source: "Reddit", detail: null };
  if (signal && signal.kind === (isGold ? "easy" : "hard")) {
    return {
      rarity,
      signal,
      birdMentions,
      verdict: take ?? (isGold ? "easy" : "hard"),
      source: "Reddit",
      detail: `${signal.percent}% of ${signal.votes} Reddit opinions call this ${signal.kind}`,
    };
  }
  return {
    rarity,
    signal,
    birdMentions,
    verdict: "bird course",
    source: "Students",
    detail: `${birdMentions} students call this a bird course`,
  };
}
