import { PUBLISHED_INSTRUCTORS, type PublishedInstructor } from "./course-instructors";
import { SHOW_RMP_SCORES, getProfessorRating } from "./professor-ratings";

// The instructor and professor-rating files cover every course and are large. Import this
// module only with `import()` from a loader, so a page receives just its own course's people.

export type CoursePerson = {
  name: string;
  /** Every term they teach the course, newest first. */
  teaching: Pick<PublishedInstructor, "term" | "sections">[];
  rmp: {
    institution: string;
    profileUrl: string;
    /** Null when scores are switched off (SHOW_RMP_SCORES). */
    score: { rating: number; reviewCount: number; retrievedAt: string } | null;
  } | null;
};

/** One entry per person who teaches a course. */
export function getCoursePeople(code: string): CoursePerson[] {
  const people = new Map<string, CoursePerson>();
  for (const { name, term, sections } of PUBLISHED_INSTRUCTORS[code] ?? []) {
    const known = people.get(name);
    if (known) {
      known.teaching.push({ term, sections });
      continue;
    }
    const found = getProfessorRating(name);
    people.set(name, {
      name,
      teaching: [{ term, sections }],
      rmp: found
        ? {
            institution: found.institution,
            profileUrl: found.profileUrl,
            score: SHOW_RMP_SCORES
              ? {
                  rating: found.rating,
                  reviewCount: found.reviewCount,
                  retrievedAt: found.retrievedAt,
                }
              : null,
          }
        : null,
    });
  }
  return [...people.values()];
}
