import { describe, expect, it } from "vitest";
import type { RawSection } from "./class-times";
import { getCourse } from "./courses";
import { hasNoPrereqs, isOnline, openThisTerm, runsThisTerm, THIS_TERM } from "./glance";
import { getRedditSignal } from "./reddit-signals";
import { searchCatalogue, suggestSpelling } from "./search";

const codes = (query: string, extras = {}) =>
  searchCatalogue(query, extras).hits.map((h) => h.course.code);
const first = (query: string, extras = {}) => codes(query, extras)[0];

describe("searchCatalogue", () => {
  it("finds a course however its code is typed", () => {
    for (const query of ["MAT135H5", "mat135", "MAT 135", "mat 135 h5", "135 mat", " mat-135 "])
      expect(first(query), query).toBe("MAT135H5");
    expect(codes("psy 1")).toContain("PSY100Y5");
    expect(codes("csc 148")).toEqual(["CSC148H5"]);
  });

  it("knows what students call their subjects", () => {
    const firsts: Record<string, string> = {
      psych: "PSY100Y5",
      "intro psych": "PSY100Y5",
      "intro to psychology": "PSY100Y5",
      "comp sci": "CSC108H5",
      "computer science": "CSC108H5",
      calc: "MAT135H5",
      crim: "SOC109H5",
      film: "CIN101H5",
      accounting: "MGT120H5",
      "first year bio": "BIO152H5",
    };
    for (const [query, code] of Object.entries(firsts)) expect(first(query), query).toBe(code);
    expect(codes("stats").every((c) => c.startsWith("STA"))).toBe(true);
    // A subject's name beats the word inside it: this isn't a search for "science".
    expect(searchCatalogue("computer science").understood).toEqual([]);
  });

  it("answers 'easy' and 'bird' with what Reddit calls easy, startable ones first", () => {
    for (const query of ["bird course", "bird courses", "easy", "easy elective", "gpa booster"]) {
      const found = codes(query);
      expect(found.length, query).toBeGreaterThan(20);
      expect(found.every((c) => getRedditSignal(c)?.kind === "easy")).toBe(true);
      expect(openThisTerm(found[0]!)).toBe(true);
    }
    expect(codes("hardest courses").every((c) => getRedditSignal(c)?.kind === "hard")).toBe(true);
    // A course our own reviewers call easy counts too.
    const birds = { birdMentions: new Map([["MAT240H5", 5]]), birdThreshold: 2 };
    expect(codes("easy", birds)).toContain("MAT240H5");
  });

  it("combines conditions", () => {
    const { hits, understood } = searchCatalogue("easy electives this winter");
    expect(understood).toEqual(["Easy, per Reddit", THIS_TERM]);
    expect(hits.length).toBeGreaterThan(10);
    expect(hits.every((h) => runsThisTerm(h.course.code))).toBe(true);

    const online = searchCatalogue("online no prereqs");
    expect(online.hits.length).toBeGreaterThan(3);
    expect(online.hits.every((h) => isOnline(h.course.code) && hasNoPrereqs(h.course))).toBe(true);

    const upper = searchCatalogue("upper year psychology");
    expect(upper.hits.every((h) => h.course.level >= 300)).toBe(true);
  });

  it("says so instead of showing nothing when no course meets the conditions", () => {
    const answer = searchCatalogue("easy economics");
    expect(answer.hits.length).toBeGreaterThan(5);
    expect(answer.note).toMatch(/^Nothing matches Easy, per Reddit/);
  });

  it("admits what it can't know, and still helps", () => {
    const answer = searchCatalogue("no exam");
    expect(answer.note).toMatch(/don't know which courses have exams/);
    expect(answer.hits.length).toBeGreaterThan(10);
  });

  it("finds professors by any part of their name, and says who", () => {
    const professors = new Map([["CSC108H5", ["Pretend Professor", "Zoë Example-Name"]]]);
    for (const query of ["zoe", "example", "Example-Name", "prof zoe example"])
      expect(searchCatalogue(query, { professors }).hits, query).toEqual([
        { course: getCourse("CSC108H5"), why: "Taught by Zoë Example-Name" },
      ]);
    expect(codes("zoe")).toEqual([]);
  });

  it("reads descriptions once they have loaded", () => {
    const descriptions = { ANT101H5: "About the zygomorphic flowers of Mississauga." };
    expect(codes("zygomorphic")).toEqual([]);
    expect(codes("zygomorphic", { descriptions })).toEqual(["ANT101H5"]);
  });

  it("returns nothing for an empty box and for nonsense", () => {
    expect(searchCatalogue("  ").hits).toEqual([]);
    expect(searchCatalogue("zzzz").hits).toEqual([]);
  });

  it("offers the right spelling", () => {
    expect(suggestSpelling("pyschology")).toBe("psychology");
    expect(suggestSpelling("sociolgy")).toBe("sociology");
    expect(suggestSpelling("easy chemestry")).toBe("easy chemistry");
    expect(suggestSpelling("psychology")).toBeNull();
    expect(suggestSpelling("zzzz")).toBeNull();
  });

  it("answers questions about one course in the result", () => {
    const professors = new Map([["CSC148H5", ["Ada Lovelace", "Alan Turing"]]]);
    const scoreOf = (name: string) => (name === "Alan Turing" ? 4.5 : undefined);
    const why = (query: string) =>
      searchCatalogue(query, { professors, scoreOf }).hits.find((h) => h.course.code === "CSC148H5")
        ?.why;
    expect(why("who teaches csc148")).toBe("Taught by Alan Turing 4.5★, Ada Lovelace");
    expect(why("best prof for csc148")).toBe("Taught by Alan Turing 4.5★, Ada Lovelace");
    expect(why("prerequisites for csc148")).toMatch(/^Take first: .*CSC108H5/);
  });

  it("finds courses with seats, and with days off", () => {
    const seats = { PSY100Y5: 0, ECO101H5: 12, SOC100H5: 3 };
    expect(codes("open seats", { seats }).sort()).toEqual(["ECO101H5", "SOC100H5"]);
    const times: Record<string, RawSection[]> = {
      ECO101H5: [["LEC0101", 0, [[5, 600, 660, "MN"]]]],
      SOC100H5: [
        ["LEC0101", 0, [[5, 600, 660, "MN"]]],
        ["LEC0102", 0, [[2, 1080, 1200, "MN"]]],
      ],
    };
    expect(codes("fridays off", { times })).toEqual(["SOC100H5"]);
    expect(codes("evening classes", { times })).toEqual(["SOC100H5"]);
  });

  it("doesn't read a stray number as a course code", () => {
    expect(codes("4 credits left")).toEqual([]);
  });
});
