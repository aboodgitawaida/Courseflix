import { describe, expect, it } from "vitest";
import { COURSES } from "./courses";
import { isCode, parsePrereqs, splitCodes } from "./prereqs";

describe("reading prerequisites", () => {
  it("reads one course, a choice, and several needs", () => {
    expect(parsePrereqs("CSC108H5")).toEqual([[["CSC108H5"]]]);
    expect(parsePrereqs("CSC108H5 or CSC120H1.")).toEqual([[["CSC108H5"], ["CSC120H1"]]]);
    expect(parsePrereqs("CSC148H5 and MAT102H5")).toEqual([[["CSC148H5"]], [["MAT102H5"]]]);
    expect(parsePrereqs("(MAT135H5 and MAT136H5) or MAT134Y5")).toEqual([
      [["MAT135H5", "MAT136H5"], ["MAT134Y5"]],
    ]);
    expect(parsePrereqs("")).toEqual([]);
  });

  it("keeps permission as another way in", () => {
    expect(parsePrereqs("BIO152H5 and BIO153H5 or permission of instructor")).toEqual([
      [["BIO152H5", "BIO153H5"], ["permission of instructor"]],
    ]);
  });

  it("says nothing when the wording could mean two things", () => {
    expect(parsePrereqs("AAA100H5 and BBB100H5 or CCC100H5")).toBeNull();
    expect(parsePrereqs("1.0 credit from ANT101H5 or ANT102H5")).toBeNull();
    expect(parsePrereqs("CSC108H5 (or equivalent")).toBeNull();
  });

  it("never invents a course for anything in the catalogue", () => {
    let read = 0;
    for (const c of COURSES) {
      const needs = parsePrereqs(c.prereqRaw);
      if (!needs?.length) continue;
      read++;
      for (const part of needs.flat(2))
        if (isCode(part)) expect(c.prereqRaw, c.code).toContain(part);
      const mentioned = new Set(splitCodes(c.prereqRaw).filter(isCode));
      const drawn = new Set(splitCodes(needs.flat(2).join(" ")).filter(isCode));
      expect(drawn, c.code).toEqual(mentioned);
    }
    expect(read).toBeGreaterThan(1200);
  });

  it("splits text around codes without losing a letter", () => {
    const text = "Take CSC108H5 or CSC148H5 first.";
    expect(splitCodes(text).join("")).toBe(text);
    expect(splitCodes(text).filter(isCode)).toEqual(["CSC108H5", "CSC148H5"]);
  });
});
