import { describe, expect, it } from "vitest";
import { findExclusions } from "../hooks/use-exclusions";
import { parseTaken } from "../hooks/use-taken";
import { parseWeekChoices } from "../hooks/use-week-choices";
import { COURSE_RULES } from "./course-rules";
import { COURSES, getCourse } from "./courses";
import { needText, readiness } from "./readiness";

const check = (code: string, ...taken: string[]) => readiness(getCourse(code)!, new Set(taken));

describe("whether someone can take a course", () => {
  it("is ready when there is nothing to take first", () => {
    expect(check("ECO101H5").state).toBe("ready");
  });

  it("knows what's missing, and when it no longer is", () => {
    const before = check("CSC258H5");
    expect(before.state).toBe("missing");
    if (before.state === "missing") expect(needText(before.needs[0]!)).toContain("CSC148H5");
    expect(check("CSC258H5", "CSC148H5").state).not.toBe("missing");
  });

  it("never says ready about something it couldn't check", () => {
    for (const course of COURSES) {
      const answer = readiness(course, new Set());
      if (answer.state === "ready") expect(course.prereqs, course.code).toEqual([]);
      if (answer.state === "missing") expect(answer.needs.length, course.code).toBeGreaterThan(0);
      if (answer.state === "unsure") expect(answer.conditions.join(""), course.code).not.toBe("");
    }
  });

  it("doesn't suggest a course whose fine print names ones they haven't taken", () => {
    // "PSY201H5 (or equivalent) and PSY290H5" and other sentences that can't be read for certain.
    for (const course of COURSES) {
      const answer = readiness(course, new Set());
      if (answer.state === "unsure" && answer.likely)
        expect(answer.conditions.join(" "), course.code).not.toMatch(/[A-Z]{3}\d{3}[HY]5/);
    }
    expect(check("PSY352H5").state).not.toBe("ready");
    expect(check("PSY352H5", "PSY201H5", "PSY290H5").state).toBe("ready");
    // Only the mark is left to check.
    expect(check("CSC207H5", "CSC148H5")).toMatchObject({ state: "unsure", likely: true });
    expect(check("CSC207H5")).toMatchObject({ state: "unsure", likely: false });
  });

  it("shortens a long list of options", () => {
    const need = ["AAA100H5", "BBB100H5", "CCC100H5", "DDD100H5"].map((c) => [c]);
    expect(needText(need, 2)).toBe("AAA100H5 or BBB100H5 or 2 others");
    expect(needText([["permission of instructor"]])).toBe("");
  });
});

describe("courses that don't both count", () => {
  it("finds each pair once, whichever one names the other", () => {
    const rules = { AAA100H5: ["BBB100H5 or CCC100H1"] as [string] };
    expect(findExclusions(["AAA100H5", "BBB100H5"], [], rules)).toEqual([["AAA100H5", "BBB100H5"]]);
    expect(findExclusions(["BBB100H5", "AAA100H5"], [], rules)).toEqual([["BBB100H5", "AAA100H5"]]);
    expect(findExclusions(["AAA100H5"], ["BBB100H5"], rules)).toEqual([["AAA100H5", "BBB100H5"]]);
    expect(findExclusions(["AAA100H5", "DDD100H5"], [], rules)).toEqual([]);
  });

  it("knows the calculus courses overlap", () => {
    expect(findExclusions(["MAT135H5", "MAT137H5"], [], COURSE_RULES)).toHaveLength(1);
  });
});

describe("what's kept in the browser", () => {
  it("ignores anything damaged", () => {
    expect(parseTaken("nonsense")).toEqual([]);
    expect(parseTaken('["CSC108H5", 4, "drop table", "CSC108H5"]')).toEqual(["CSC108H5"]);
    expect(parseWeekChoices("[1,2]")).toEqual({ switched: {}, pinned: {}, wishes: [] });
    expect(
      parseWeekChoices(
        '{"switched":{"A":true,"B":"yes"},"pinned":{"A":{"LEC":"LEC0101","TUT":3},"B":7},"wishes":["late","rich"]}',
      ),
    ).toEqual({ switched: { A: true }, pinned: { A: { LEC: "LEC0101" } }, wishes: ["late"] });
  });
});
