// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRatingDraft } from "@/hooks/use-rating-draft";
import {
  MAX_DRAFT,
  adoptDeviceDraft,
  emptyRating,
  isReady,
  parseDraft,
  readDraft,
  writeDraft,
  type DraftRating,
} from "./rating-draft";

const rated = (code: string, rating = 4): DraftRating => ({
  ...emptyRating(code),
  rating,
  difficulty: 3,
  workload: 2,
  again: false,
});
const codes = (owner: string | null) => readDraft(owner).map((r) => r.code);

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("draft ratings", () => {
  it("fills nothing in for the student", () => {
    expect(isReady(emptyRating("CSC108H5"))).toBe(false);
    expect(isReady({ ...rated("CSC108H5"), again: null })).toBe(false);
    // "No" is an answer too.
    expect(isReady(rated("CSC108H5"))).toBe(true);
  });

  it("skips anything damaged", () => {
    expect(parseDraft(null)).toEqual([]);
    expect(parseDraft("not json")).toEqual([]);
    expect(parseDraft('{"code":"CSC108H5"}')).toEqual([]);
    expect(
      parseDraft(
        JSON.stringify([
          null,
          "CSC108H5",
          { code: "<script>" },
          { code: "CSC108H5", rating: 9, difficulty: "3", workload: 2.5, again: "yes", prof: 5 },
          { code: "CSC108H5", rating: 1 },
          { ...rated("MAT102H5"), comment: "x".repeat(2000) },
        ]),
      ),
    ).toEqual([emptyRating("CSC108H5"), { ...rated("MAT102H5"), comment: "x".repeat(1000) }]);
  });

  it("moves what was rated while signed out into the account that signs in", () => {
    writeDraft("u1", [rated("CSC108H5", 5), emptyRating("MAT102H5")]);
    writeDraft(null, [emptyRating("CSC108H5"), rated("MAT102H5", 2), emptyRating("PSY100Y5")]);
    adoptDeviceDraft("u1");
    // An unanswered tick never replaces answers the account already has.
    expect(readDraft("u1")).toEqual([
      rated("CSC108H5", 5),
      rated("MAT102H5", 2),
      emptyRating("PSY100Y5"),
    ]);
    expect(readDraft(null)).toEqual([]);
  });

  it("still works until the page closes when the browser won't store anything", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    writeDraft(null, [rated("CSC108H5")]);
    expect(codes(null)).toEqual(["CSC108H5"]);
    vi.restoreAllMocks();
    writeDraft(null, []);
    expect(codes(null)).toEqual([]);
  });
});

describe("useRatingDraft", () => {
  const show = (initial: { user: string | null; loading: boolean }) =>
    renderHook(({ user, loading }) => useRatingDraft(user, loading), { initialProps: initial });

  it("shows nothing until it knows who is signed in, and only their own ratings", () => {
    writeDraft("u1", [rated("CSC108H5")]);
    writeDraft("u2", [rated("MAT102H5")]);
    const { result, rerender } = show({ user: null, loading: true });
    const seen = () => [result.current.ready, ...result.current.ratings.map((r) => r.code)];
    expect(seen()).toEqual([false]);
    rerender({ user: "u1", loading: false });
    expect(seen()).toEqual([true, "CSC108H5"]);
    rerender({ user: "u2", loading: false });
    expect(seen()).toEqual([true, "MAT102H5"]);
    rerender({ user: null, loading: false });
    expect(seen()).toEqual([true]);
  });

  it("gives the answers back when a course is unticked by accident", () => {
    const { result } = show({ user: null, loading: false });
    act(() => void result.current.toggle("CSC108H5"));
    act(() => result.current.answer("CSC108H5", { rating: 4, comment: "Go to office hours" }));
    act(() => void result.current.toggle("CSC108H5"));
    expect(result.current.ratings).toEqual([]);
    act(() => result.current.restore("CSC108H5"));
    act(() => result.current.restore("CSC108H5"));
    expect(result.current.ratings).toEqual([
      { ...emptyRating("CSC108H5"), rating: 4, comment: "Go to office hours" },
    ]);
  });

  it("stops at the limit instead of dropping a course", () => {
    const full = Array.from({ length: MAX_DRAFT }, (_, i) => emptyRating(`ABC${100 + i}H5`));
    writeDraft(null, full);
    const { result } = show({ user: null, loading: false });
    let added = true;
    act(() => void (added = result.current.toggle("CSC108H5")));
    expect(added).toBe(false);
    expect(result.current.ratings).toEqual(full);
  });
});
