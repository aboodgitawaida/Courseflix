import { describe, expect, it } from "vitest";
import {
  classesStartNote,
  datesAhead,
  formatKeyDate,
  lastDayToAdd,
  TERM_KEY_DATES,
} from "./key-dates";
import { quickAnswer } from "./quick-answers";
import { REDDIT_NOTES } from "./reddit-notes-data";

const on = (day: string) => new Date(`${day}T17:00:00Z`);

describe("key dates", () => {
  it("are in order, and drop off once they've passed", () => {
    const days = TERM_KEY_DATES.map((d) => d.day);
    expect(days.length).toBeGreaterThan(4);
    expect([...days].sort()).toEqual(days);
    expect(datesAhead(on("2027-02-17"))[0]?.label).toContain("Reading Week"); // still on
    expect(datesAhead(on("2027-02-20"))[0]?.label).toContain("Last day to drop");
    expect(datesAhead(on("2027-05-01"))).toEqual([]);
  });

  it("say what matters next", () => {
    expect(classesStartNote(on("2027-01-02"))).toBe("Starts January 11");
    expect(classesStartNote(on("2027-01-11"))).toBe("Add courses until January 24");
    expect(classesStartNote(on("2027-01-25"))).toBeNull();
    expect(lastDayToAdd(on("2027-01-24"))).toBe("January 24");
    expect(formatKeyDate({ day: "2027-02-15", until: "2027-02-19", label: "" })).toBe("Feb 15–19");
  });
});

describe("questions that aren't about a course", () => {
  it.each([
    ["when is reading week", /Reading Week/],
    ["add deadline", /add a course/],
    ["last day to swap", /add a course/],
    ["drop deadline", /drop/],
    ["when do classes start", /Classes start/],
    ["exam schedule", /Final exams/],
  ])("answers '%s' with a date", (query, title) => {
    expect(quickAnswer(query)?.title).toMatch(title);
  });

  it("points at the page that has the rest", () => {
    expect(quickAnswer("breadth requirement")?.to).toBe("/major");
    expect(quickAnswer("4 credits left")?.to).toBe("/major");
    expect(quickAnswer("how do i enrol on acorn")?.to).toBe("/list");
  });

  it("stays out of the way of a search for a course", () => {
    for (const query of ["csc148", "psychology", "easy electives", "tyler holden", "stats", "art"])
      expect(quickAnswer(query), query).toBeNull();
  });
});

describe("study tips from Reddit", () => {
  it("are advice about a course, not about people or shortcuts", () => {
    const tips = Object.values(REDDIT_NOTES).flatMap((n) => n.tips);
    expect(tips.length).toBeGreaterThan(100);
    for (const tip of tips) {
      expect(tip).toMatch(/^[\x20-\x7e]{20,110}$/);
      expect(tip).not.toMatch(/\bprof|reddit|cheat|chegg|quizlet|\bbird\b|20\d\d/i);
    }
  });
});
