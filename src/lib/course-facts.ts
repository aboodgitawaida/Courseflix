import type { CoursePerson } from "@/lib/course-people";
import type { RedditOpinion } from "@/lib/reddit-signals";
import { MIN_REVIEWS_TO_QUOTE } from "@/lib/review-threshold";

/** Something we already know about a course, shown until it has enough student reviews. */
export type CourseFact = {
  key: "reddit" | "professors" | "hours" | "unlocks";
  label: string;
  value: string;
  detail: string;
  /** Share of Reddit opinions that say easy, 0 to 1. */
  easyShare?: number;
};

const HOUR_KINDS: Record<string, string> = {
  L: "lecture",
  T: "tutorial",
  P: "practical",
  S: "seminar",
};

/** "38L/24P" (the calendar's shorthand for the whole course) as a total and its parts. */
export function parseHours(hours: string): { total: number; detail: string } | null {
  const parts = [...hours.matchAll(/(\d+)([LTPS])/g)].map(([, n, kind]) => ({
    n: Number(n),
    kind: HOUR_KINDS[kind!]!,
  }));
  const total = parts.reduce((sum, p) => sum + p.n, 0);
  if (total === 0) return null;
  return {
    total,
    detail:
      parts.length === 1
        ? `${parts[0]!.kind} hours in total`
        : `hours in total: ${parts.map((p) => `${p.n} ${p.kind}`).join(", ")}`,
  };
}

const VERDICT = { easy: "Easy", hard: "Hard", split: "Split" } as const;

/** Only facts we really have, most useful first. A course can have none. */
export function getCourseFacts({
  reddit,
  people,
  hours,
  unlocks,
}: {
  reddit: RedditOpinion | null;
  people: CoursePerson[];
  hours: string;
  unlocks: number;
}): CourseFact[] {
  const facts: CourseFact[] = [];

  if (reddit) {
    facts.push({
      key: "reddit",
      label: "Reddit says",
      value: VERDICT[reddit.kind],
      detail: `${reddit.easy} said easy, ${reddit.hard} said hard`,
      easyShare: reddit.easy / reddit.votes,
    });
  }

  // The same bar as our own averages: a score from one or two people isn't quoted.
  const scores = people.flatMap((p) =>
    p.rmp?.score && p.rmp.score.reviewCount >= MIN_REVIEWS_TO_QUOTE ? [p.rmp.score.rating] : [],
  );
  if (scores.length > 0) {
    const low = Math.min(...scores).toFixed(1);
    const high = Math.max(...scores).toFixed(1);
    facts.push({
      key: "professors",
      label: "Professors",
      value: low === high ? low : `${low}–${high}`,
      detail: `out of 5 on Rate My Professors, ${scores.length} instructor${scores.length === 1 ? "" : "s"}`,
    });
  }

  const time = parseHours(hours);
  if (time) {
    facts.push({
      key: "hours",
      label: "Class time",
      value: String(time.total),
      detail: time.detail,
    });
  }

  if (unlocks > 0) {
    facts.push({
      key: "unlocks",
      label: "Opens up",
      value: String(unlocks),
      detail:
        unlocks === 1 ? "course lists it as a prerequisite" : "courses list it as a prerequisite",
    });
  }

  return facts;
}
