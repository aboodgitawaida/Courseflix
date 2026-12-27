import { describe, expect, it } from "vitest";
import { COURSES, getCourse } from "./courses";
import { creditsLabel, entryNote, formatDay, hasNoPrereqs, termNote, THIS_TERM } from "./glance";
import { classesStartNote } from "./key-dates";
import { MAJORS } from "./majors";
import { getRequirements, requirementRole } from "./program-requirements";
import { BY_APPROVAL, ONLINE, RESTRICTED, TOP_TEN } from "./term-details";
import { OFFERED } from "./term-offerings";

describe("the facts on a course", () => {
  it("says when a course runs, and never offers one that has already started", () => {
    for (const { code } of COURSES)
      expect(termNote(code).open, code).toBe(OFFERED[THIS_TERM].has(code));
    expect(termNote("CSC148H5")).toEqual({ label: THIS_TERM, open: true });
    expect(termNote("PSY100Y5").open).toBe(false);
  });

  it("only says there are no prerequisites when there are none", () => {
    expect(hasNoPrereqs(getCourse("SOC100H5")!)).toBe(true);
    expect(hasNoPrereqs(getCourse("CSC148H5")!)).toBe(false);
    for (const c of COURSES)
      if (hasNoPrereqs(c)) expect(c.prereqs, `${c.code}: ${c.prereqRaw}`).toEqual([]);
  });

  it("warns about closed courses", () => {
    expect(entryNote([...RESTRICTED][0]!)).toBe("Only certain programs can enrol");
    expect(entryNote("SOC100H5")).toBeNull();
  });

  it("lists only courses we have", () => {
    for (const code of [...ONLINE, ...RESTRICTED, ...BY_APPROVAL, ...TOP_TEN.map(([c]) => c)])
      expect(getCourse(code), code).toBeDefined();
  });

  it("writes credits and dates in words", () => {
    expect(creditsLabel(0.5)).toBe("0.5 credit");
    expect(creditsLabel(1)).toBe("1 credit");
    expect(creditsLabel(1.5)).toBe("1.5 credits");
    expect(formatDay("2026-12-22")).toBe("December 22");
  });
});

describe("the term's next date", () => {
  it("is the first class, then the last day to add one, in Mississauga's time", () => {
    expect(classesStartNote(new Date("2027-01-02T12:00:00Z"))).toBe("Starts January 11");
    expect(classesStartNote(new Date("2027-01-11T04:30:00Z"))).toBe("Starts January 11");
    expect(classesStartNote(new Date("2027-01-11T05:30:00Z"))).toBe("Add courses until January 24");
    expect(classesStartNote(new Date("2027-01-25T05:30:00Z"))).toBeNull();
  });
});

describe("program requirements", () => {
  it("are known for every program and link to its official page", () => {
    for (const { id } of MAJORS) {
      const wanted = getRequirements(id);
      expect(wanted, id).not.toBeNull();
      expect(wanted!.url).toMatch(/^https:\/\/utm\.calendar\.utoronto\.ca\/program\/er[a-z]+\d+$/);
      expect(wanted!.core.length + wanted!.choose.length, id).toBeGreaterThan(0);
    }
  });

  it("knows what everyone takes from what is one of several choices", () => {
    expect(requirementRole("computer-science", "CSC207H5")).toBe("core");
    expect(requirementRole("computer-science", "SOC100H5")).toBeNull();
    expect(requirementRole(null, "CSC207H5")).toBeNull();
    expect(getRequirements("nope")).toBeNull();
  });
});
