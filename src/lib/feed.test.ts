import { describe, expect, it } from "vitest";
import { getCourse, matchesFilter, FILTERS } from "./courses";
import { easyElectives, getFeaturedDeck, getFeed } from "./feed";
import { hasNoPrereqs, openThisTerm, runsThisTerm } from "./glance";
import { MAJORS } from "./majors";
import { getRedditOpinion } from "./reddit-signals";

const PROGRAMS = [null, ...MAJORS.map((m) => m.id)];
const YEARS = [null, 1, 2, 3, 4, 5];
const course = (code: string) => {
  const found = getCourse(code);
  if (!found) throw new Error(`${code} isn't in the catalogue`);
  return found;
};

describe("the home page's rows", () => {
  it("only holds real courses, never twice outside the top ten, for every program and year", () => {
    for (const program of PROGRAMS)
      for (const year of YEARS) {
        const rows = getFeed(program, { year });
        const where = `${program} year ${year}`;
        expect(rows.length, where).toBeGreaterThanOrEqual(4);
        expect(new Set(rows.map((r) => r.title)).size, where).toBe(rows.length);
        const codes = rows.filter((r) => !r.ranked).flatMap((r) => r.codes);
        expect(new Set(codes).size, where).toBe(codes.length);
        codes.forEach(course);
        for (const row of rows)
          expect(row.codes.length, `${where}: ${row.title}`).toBeGreaterThan(0);
      }
  });

  it("always shows the whole top ten, all running this term", () => {
    for (const program of PROGRAMS) {
      const ranked = getFeed(program).filter((r) => r.ranked);
      expect(ranked).toHaveLength(1);
      expect(ranked[0]!.codes).toHaveLength(10);
      expect(ranked[0]!.codes.every(runsThisTerm)).toBe(true);
    }
  });

  it("keeps its promises about easy electives", () => {
    for (const program of PROGRAMS) {
      const own = MAJORS.find((m) => m.id === program)?.core ?? [];
      const row = getFeed(program).find((r) => r.title.includes("Easy electives"))!;
      for (const c of [...row.codes.map(course), ...easyElectives(program)]) {
        expect(getRedditOpinion(c.code)?.kind, c.code).toBe("easy");
        expect(hasNoPrereqs(c) && openThisTerm(c.code), c.code).toBe(true);
        expect(own, c.code).not.toContain(c.subject);
      }
    }
  });

  it("starts with what the program asks for, and with upper-year courses from third year", () => {
    expect(getFeed("computer-science", { year: 1 })[0]!.title).toContain("Your Computer Science");
    const upper = getFeed("computer-science", { year: 3 })[0]!;
    expect(upper.title).toContain("Upper-year Computer Science");
    expect(upper.codes.every((code) => course(code).level >= 300 && runsThisTerm(code))).toBe(true);
  });

  it("shows only what a filter asks for", () => {
    for (const { id } of FILTERS)
      for (const program of [null, "computer-science", "psychology"]) {
        if (id === "all") continue;
        const rows = getFeed(program, { filter: id });
        expect(rows.length, id).toBeGreaterThan(0);
        for (const code of rows.flatMap((r) => r.codes))
          expect(matchesFilter(course(code), id), `${id}: ${code}`).toBe(true);
      }
  });

  it("is the same every time, so the server and the browser agree", () => {
    for (const program of PROGRAMS)
      expect(getFeed(program, { year: 2 })).toEqual(getFeed(program, { year: 2 }));
  });

  it("treats a program it doesn't know like no program", () => {
    expect(getFeed("nope")).toEqual(getFeed(null));
    expect(getFeaturedDeck("nope")).toEqual(getFeaturedDeck(null));
  });
});

describe("what the site knows about a student and about seats", () => {
  it("leaves out what they've taken, and puts full courses behind ones with room", () => {
    const rows = getFeed("computer-science");
    const easy = rows.find((r) => r.title.includes("Easy electives"))!;
    const [first, second] = easy.codes as [string, string];
    const taken = new Set([first]);
    const without = getFeed("computer-science", { taken });
    expect(without.filter((r) => !r.ranked).flatMap((r) => r.codes)).not.toContain(first);
    const full = new Set([second]);
    const moved = getFeed("computer-science", { full }).find((r) => r.title === easy.title)!;
    // Last, or off the end of a long row.
    expect([-1, moved.codes.length - 1]).toContain(moved.codes.indexOf(second));
    expect(
      getFeaturedDeck("computer-science", { taken: new Set(["CSC108H5"]) }),
    ).not.toContainEqual(expect.objectContaining({ code: "CSC108H5" }));
  });
});

describe("the cards in the hero", () => {
  it("are five different courses anyone could start this term", () => {
    for (const program of PROGRAMS)
      for (const year of YEARS) {
        const deck = getFeaturedDeck(program, { year });
        expect(new Set(deck.map((c) => c.code)).size, `${program} ${year}`).toBe(5);
        expect(deck.every((c) => runsThisTerm(c.code))).toBe(true);
      }
  });

  it("come from five subjects before a program is picked, and from the program after", () => {
    expect(new Set(getFeaturedDeck(null).map((c) => c.subject)).size).toBe(5);
    for (const { id, core } of MAJORS) {
      const deck = getFeaturedDeck(id);
      const runs = deck.some((c) => core.includes(c.subject));
      if (runs) expect(core, id).toContain(deck[0]!.subject);
    }
  });
});
