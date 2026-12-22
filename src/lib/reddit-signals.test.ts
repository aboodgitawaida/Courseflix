import { describe, expect, it } from "vitest";
import { getRedditOpinion, getRedditSignal, redditLean } from "./reddit-signals";

describe("getRedditSignal", () => {
  it("marks mostly-easy courses with enough opinions", () => {
    expect(getRedditSignal("PHY100")).toEqual({
      kind: "easy",
      percent: 100,
      votes: 67,
      easy: 67,
      hard: 0,
    });
  });
  it("marks mostly-hard courses with enough opinions", () => {
    expect(getRedditSignal("MAT102")?.kind).toBe("hard");
  });
  it("matches catalog codes that end in H5 or Y5", () => {
    expect(getRedditSignal("PHY100H5")?.kind).toBe("easy");
    expect(getRedditSignal("PSY100Y5")?.kind).toBe("hard");
    expect(getRedditSignal("MAT102H5")?.kind).toBe("hard");
  });
  it("ignores split opinions, thin evidence and unknown courses", () => {
    expect(getRedditSignal("MAT135")).toBeNull();
    expect(getRedditSignal("PSY202")).toBeNull();
    expect(getRedditSignal("XXX999")).toBeNull();
  });
  it("still reports a split when there are enough opinions", () => {
    expect(getRedditOpinion("CSC108H5")).toEqual({
      kind: "split",
      percent: 58,
      votes: 130,
      easy: 76,
      hard: 54,
    });
    expect(redditLean(getRedditOpinion("CSC108H5")!)).toBe("58% easy");
    expect(redditLean(getRedditOpinion("ECO101H5")!)).toBe("50/50");
    expect(getRedditOpinion("PHY100H5")?.kind).toBe("easy");
    expect(getRedditOpinion("PSY202")).toBeNull();
  });
});
