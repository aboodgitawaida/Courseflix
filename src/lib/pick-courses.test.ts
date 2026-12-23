import { describe, expect, it } from "vitest";
import { MAJORS, getMajor } from "./majors";
import { pickGroups } from "./pick-courses";

describe("pickGroups", () => {
  it("lists a program's own subjects year by year, then courses from elsewhere", () => {
    const program = getMajor("computer-science")!;
    const groups = pickGroups(program.id);
    expect(groups.map((g) => g.title)).toEqual([
      "1st year",
      "2nd year",
      "3rd year",
      "4th year",
      "Outside your program",
    ]);
    const subjects = [...program.core, ...program.support];
    const outside = groups.pop()!;
    for (const { courses } of groups) {
      expect(courses.every((c) => subjects.includes(c.subject))).toBe(true);
      expect(program.core).toContain(courses[0]!.subject);
    }
    expect(outside.courses.some((c) => subjects.includes(c.subject))).toBe(false);
    expect(groups[0]!.likely).toContain("CSC108H5");
    expect(groups[1]!.likely).toContain("CSC207H5");
  });

  it("works for every program, and never offers the same course twice", () => {
    for (const { id } of MAJORS) {
      const groups = pickGroups(id);
      const codes = groups.flatMap((g) => g.courses.map((c) => c.code));
      expect(new Set(codes).size, id).toBe(codes.length);
      for (const { courses, likely, title } of groups) {
        expect(likely.size, `${id}: ${title}`).toBeGreaterThan(0);
        expect(courses.map((c) => c.code)).toEqual(expect.arrayContaining([...likely]));
      }
    }
  });

  it("offers well-known courses until a program is picked", () => {
    for (const id of [null, "not-a-program"]) {
      const [first, second, ...rest] = pickGroups(id);
      expect(first!.courses.map((c) => c.code)).toContain("PSY100Y5");
      expect(second!.courses.every((c) => c.level === 200)).toBe(true);
      expect(rest).toEqual([]);
    }
  });
});
