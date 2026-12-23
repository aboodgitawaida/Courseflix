import { describe, expect, it } from "vitest";
import { getCourseFacts, parseHours } from "./course-facts";
import type { CoursePerson } from "./course-people";
import { COURSES, countUnlocks, getCourse, getNextSteps } from "./courses";
import { getRedditOpinion } from "./reddit-signals";

const person = (rating: number, reviewCount: number): CoursePerson => ({
  name: `P${rating}`,
  teaching: [],
  rmp: {
    institution: "UTM",
    profileUrl: "https://example.com",
    score: { rating, reviewCount, retrievedAt: "2026-10-02" },
  },
});
const none = { reddit: null, people: [], hours: "", credits: 0.5, unlocks: 0 };

describe("course facts", () => {
  it("turns the calendar's hours into a week", () => {
    expect(parseHours("38L/24P")).toEqual({
      value: "5 h",
      detail: "a week: 3 lecture, 2 practical",
    });
    expect(parseHours("24S")).toEqual({ value: "2 h", detail: "of seminars a week" });
    // A full-year course spreads its hours over both terms.
    expect(parseHours("72L", 1)).toEqual({ value: "3 h", detail: "of lectures a week" });
    expect(parseHours("")).toBeNull();
    // Every course that lists hours can be read.
    expect(COURSES.filter((c) => c.hours && !parseHours(c.hours)).map((c) => c.code)).toEqual([]);
  });

  it("shows only what is known", () => {
    expect(getCourseFacts(none)).toEqual([]);
    const facts = getCourseFacts({
      reddit: getRedditOpinion("CSC108H5"),
      people: [person(2.4, 9), person(4, 35), person(1, 2)],
      hours: "38L/24P",
      credits: 0.5,
      unlocks: 1,
    });
    expect(facts.map((f) => f.value)).toEqual(["Mixed", "2.4–4.0", "5 h", "1"]);
    expect(facts[0]!.detail).toBe("76 said easy, 54 said hard");
    expect(facts[1]!.detail).toContain("2 instructors");
    expect(facts[3]!.detail).toBe("course lists it as a prerequisite");
  });

  it("leaves out professors with too few ratings", () => {
    expect(getCourseFacts({ ...none, people: [person(5, 2)] })).toEqual([]);
    expect(getCourseFacts({ ...none, people: [person(3, 3)] })[0]!.value).toBe("3.0");
  });
});

describe("next steps", () => {
  it("puts the natural next course first", () => {
    expect(getNextSteps("CSC108H5")[0]).toBe("CSC148H5");
    expect(getNextSteps("MAT135H5")[0]).toBe("MAT136H5");
    expect(getNextSteps("CHM110H5")[0]).toBe("CHM120H5");
  });

  it("lists the same subject first, lowest year first, and only real follow-ups", () => {
    for (const course of COURSES) {
      const next = getNextSteps(course.code).map((code) => getCourse(code)!);
      expect(next.length).toBe(Math.min(6, countUnlocks(course.code)));
      expect(next.every((c) => c.prereqs.includes(course.code))).toBe(true);
      const rank = next.map((c) => (c.subject === course.subject ? 0 : 10_000) + c.level);
      expect(rank).toEqual([...rank].sort((a, b) => a - b));
    }
  });
});
