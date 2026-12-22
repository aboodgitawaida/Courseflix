import { describe, expect, it } from "vitest";
import { COURSES, getBadges, getCourse, getRelatedCourses, matchesFilter } from "./courses";
import { DESCRIPTIONS } from "./course-descriptions";
import { PUBLISHED_INSTRUCTORS } from "./course-instructors";
import { getCoursePeople } from "./course-people";
import { makeCourseSummary } from "./course-summary";
import { getRedditSignal } from "./reddit-signals";
import { hasEnoughReviews } from "./review-threshold";
import { scheduleLabel } from "./schedule";
import { FULL_YEAR, OFFERED, RUNS_FULL_YEAR, TERMS } from "./term-offerings";

describe("course labels", () => {
  it("never calls a course light when Reddit calls it hard", () => {
    const clashes = COURSES.filter(
      (c) =>
        getRedditSignal(c.code)?.kind === "hard" && getBadges(c).some((b) => b.tone === "bird"),
    ).map((c) => c.code);
    expect(clashes).toEqual([]);
  });

  it("needs three reviews before quoting averages", () => {
    expect(hasEnoughReviews(null)).toBe(false);
    expect(hasEnoughReviews({ rating_count: 2 })).toBe(false);
    expect(hasEnoughReviews({ rating_count: 3 })).toBe(true);
  });
});

describe("related courses", () => {
  it("suggests the same subject first, with some variety", () => {
    const related = getRelatedCourses(getCourse("CSC108H5")!);
    expect(related).toHaveLength(6);
    expect(related.slice(0, 4).every((c) => c.subject === "CSC")).toBe(true);
    expect(new Set(related.slice(4).map((c) => c.subject)).size).toBe(2);
  });

  it("fills the row for every course without repeating or including itself", () => {
    const bad = COURSES.filter((course) => {
      const codes = new Set(getRelatedCourses(course).map((c) => c.code));
      return codes.size !== 6 || codes.has(course.code);
    }).map((c) => c.code);
    expect(bad).toEqual([]);
    // Covers the whole catalogue: well under a second normally, longer on a busy machine.
  }, 30_000);
});

describe("timetable data", () => {
  it("only lists catalogue courses, in every term", () => {
    for (const term of TERMS) {
      expect(OFFERED[term].size).toBeGreaterThan(500);
      expect([...OFFERED[term]].filter((code) => !getCourse(code))).toEqual([]);
    }
  });

  it("only names instructors in terms the course runs, newest term first", () => {
    const runs = (code: string, term: string) =>
      term === FULL_YEAR
        ? RUNS_FULL_YEAR.has(code)
        : OFFERED[term as (typeof TERMS)[number]].has(code);
    for (const [code, list] of Object.entries(PUBLISHED_INSTRUCTORS)) {
      const terms = list.map((i) => i.term);
      expect(terms.filter((term) => !runs(code, term))).toEqual([]);
      const winter = terms.lastIndexOf(TERMS[0]!);
      const fall = terms.indexOf(TERMS[1]!);
      expect(fall === -1 || winter < fall, code).toBe(true);
    }
  });

  it("keeps full-year courses out of the winter list, since they start in the fall", () => {
    expect(OFFERED[TERMS[0]!].has("PSY100Y5")).toBe(false);
    // A handful offer both a winter section and a full-year one, and say so.
    const both = [...RUNS_FULL_YEAR].filter((code) => OFFERED[TERMS[0]!].has(code));
    expect(both.length).toBeLessThan(15);
    for (const code of both) expect(scheduleLabel(code)).toMatch(/Winter 2027 & full year$/);
    expect(scheduleLabel("PSY100Y5")).toBe("Full year (Fall 2026 to Winter 2027)");
    expect(scheduleLabel("CSC108H5")).toBe("Runs Fall 2026 & Winter 2027");
    expect(scheduleLabel("NOPE000H5")).toBeNull();
  });

  it("lists each instructor once, with every term they teach", () => {
    const people = getCoursePeople("ENG110H5");
    expect(new Set(people.map((p) => p.name)).size).toBe(people.length);
    expect(people.flatMap((p) => p.teaching)).toHaveLength(
      PUBLISHED_INSTRUCTORS["ENG110H5"]!.length,
    );
    expect(getCoursePeople("NOPE000H5")).toEqual([]);
  });

  it("filters the feed to the current term", () => {
    const running = COURSES.filter((c) => matchesFilter(c, "term"));
    expect(running).toHaveLength(OFFERED[TERMS[0]!].size);
  });
});

describe("eagle course summaries", () => {
  it("never glues a full sentence onto 'students will explore'", () => {
    const garbled = COURSES.map((c) => makeCourseSummary(c, DESCRIPTIONS[c.code] ?? "")).filter(
      (s) =>
        /students will explore (?:this|these|students?|in this|we|what|how)\b/i.test(s) ||
        s.includes("…"),
    );
    expect(garbled).toEqual([]);
  });

  it("falls back to the title when the description opens with a sentence", () => {
    expect(
      makeCourseSummary(
        { title: "Narrative" },
        "This course gives students skills for analyzing the stories that shape our world: ballads, romances and novels, and also the kinds of stories we meet in journalism, movies, myths, jokes, legal…",
      ),
    ).toBe("students will explore Narrative.");
  });
});
