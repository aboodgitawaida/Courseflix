// Beyond easy or hard: how much work Reddit says a course is, whether it's interesting, and how
// to study for it. Built from the same public comments as reddit-signals.json.

export type RedditNotes = {
  /** Comments about the course that were read. */
  comments: number;
  /** Opinions: [light, heavy]. */
  workload: [number, number] | null;
  /** Opinions: [interesting, boring]. */
  interest: [number, number] | null;
  /** Advice that came up, in our own words. */
  tips: string[];
};

export async function loadRedditNotes(
  code: string,
): Promise<(RedditNotes & { updated: string }) | null> {
  const { REDDIT_NOTES, NOTES_UPDATED } = await import("./reddit-notes-data");
  // Reddit says CSC148, the catalogue says CSC148H5.
  const notes = REDDIT_NOTES[code.replace(/[HY]\d$/, "")];
  return notes ? { ...notes, updated: NOTES_UPDATED } : null;
}
