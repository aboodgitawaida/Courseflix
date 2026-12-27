import { describe, expect, it } from "vitest";
import {
  findClashes,
  fitsAround,
  formatMeetings,
  formatRange,
  liveSections,
  planWeeks,
  planWishedWeeks,
  readSection,
  sectionsOf,
  type CourseSections,
  type RawSection,
  type Section,
  type Week,
} from "./class-times";
import { CLASS_TIMES } from "./class-times-data";
import { getCourse } from "./courses";
import { THIS_TERM } from "./glance";
import { TOP_TEN } from "./term-details";

const course = (code: string, ...raw: RawSection[]): CourseSections => ({
  code,
  sections: raw.map(readSection),
});
const at = (hour: number) => hour * 60;

/** True when no two courses in a week overlap, checked the slow way. */
function noOverlaps(week: Week) {
  const all = week.picks.flatMap((p) => p.section.meetings.map((m) => ({ ...m, code: p.code })));
  return all.every((a) =>
    all.every((b) => a.code === b.code || a.day !== b.day || a.end <= b.start || b.end <= a.start),
  );
}
const kinds = (sections: Section[]) => [...new Set(sections.map((s) => s.kind))].sort();

describe("class times in words", () => {
  it("writes hours the way people say them", () => {
    expect(formatRange(at(9), at(11))).toBe("9–11 am");
    expect(formatRange(at(11), at(13))).toBe("11 am–1 pm");
    expect(formatRange(at(12), at(13) + 30)).toBe("12–1:30 pm");
  });

  it("joins days that share a time", () => {
    const m = (day: number, start: number, end: number) => ({ day, start, end, room: "MN" });
    expect(formatMeetings([m(1, 540, 600), m(3, 540, 600), m(5, 780, 900)])).toBe(
      "Mon & Wed 9–10 am, Fri 1–3 pm",
    );
    expect(formatMeetings([])).toBe("");
  });

  it("keeps evenings held for tests out of the weekly times", () => {
    const section = readSection([
      "LEC0101",
      0,
      [
        [1, 540, 600, "MN"],
        [5, 1020, 1140, "test"],
      ],
    ]);
    expect(section.meetings).toHaveLength(1);
    expect(section.tests).toHaveLength(1);
  });
});

describe("planning a week", () => {
  const a = course("AAA100H5", ["LEC0101", 0, [[1, at(9), at(11), "MN"]]]);
  const b = course(
    "BBB100H5",
    ["LEC0101", 0, [[1, at(10), at(12), "MN"]]],
    ["LEC0102", 0, [[2, at(10), at(12), "MN"]]],
    ["LEC0103", 0, [[1, at(12), at(14), "MN"]]],
  );
  const c = course("CCC100H5", ["LEC0101", 0, [[1, at(10), at(11), "MN"]]]);

  it("avoids overlaps and prefers fewer days on campus", () => {
    const { weeks, certain } = planWeeks([a, b]);
    expect(certain).toBe(true);
    expect(weeks).toHaveLength(2);
    expect(weeks[0]!.days).toBe(1);
    expect(weeks[0]!.picks.map((p) => p.section.name)).toContain("LEC0103");
  });

  it("names the pair that can't be taken together", () => {
    expect(planWeeks([a, b, c]).weeks).toEqual([]);
    expect(findClashes([a, b, c])).toEqual([["AAA100H5", "CCC100H5"]]);
  });

  it("lets back-to-back classes through", () => {
    const after = course("DDD100H5", ["LEC0101", 0, [[1, at(11), at(12), "MN"]]]);
    expect(planWeeks([a, after]).weeks).toHaveLength(1);
  });

  it("only pairs a tutorial with the lecture it goes with", () => {
    const paired = course(
      "EEE100H5",
      ["LEC0101", 0, [[1, at(9), at(10), "MN"]]],
      ["LEC0102", 0, [[2, at(9), at(10), "MN"]]],
      ["TUT0101", 0, [[1, at(10), at(11), "MN"]], ["LEC0101"]],
      ["TUT0102", 0, [[1, at(11), at(12), "MN"]], ["LEC0102"]],
    );
    for (const { picks } of planWeeks([paired]).weeks) {
      const [lecture, tutorial] = picks.map((p) => p.section.name).sort();
      expect(tutorial!.slice(3)).toBe(lecture!.slice(3));
    }
  });

  it("allows a tutorial and practical that share a slot on purpose, and only then", () => {
    const lab = (pair: string[]): CourseSections =>
      course(
        "GGG100H5",
        ["PRA0101", 0, [[2, at(14), at(17), "DV"]], pair],
        ["TUT0101", 0, [[2, at(15), at(17), "MN"]]],
      );
    expect(planWeeks([lab(["TUT0101"])]).weeks).toHaveLength(1);
    expect(planWeeks([lab([])]).weeks).toEqual([]);
  });

  it("doesn't count online classes as a day on campus", () => {
    const online = course("FFF100H5", ["LEC9101", 1, [[4, at(9), at(10), ""]]]);
    expect(planWeeks([online]).weeks[0]!.days).toBe(0);
  });

  it("checks another course against a week as it stands", () => {
    const [week] = planWeeks([a]).weeks;
    expect(fitsAround(week!, b)).toBe(true);
    expect(fitsAround(week!, c)).toBe(false);
  });
});

describe("the real timetable", () => {
  it("has sensible times for courses in the catalogue", () => {
    for (const [code, raw] of Object.entries(CLASS_TIMES[THIS_TERM] ?? {})) {
      expect(getCourse(code), code).toBeDefined();
      for (const { meetings } of raw.map(readSection))
        for (const m of meetings) {
          expect(m.day >= 1 && m.day <= 7, code).toBe(true);
          expect(m.start >= at(7) && m.end <= at(23) && m.start < m.end, code).toBe(true);
        }
    }
  });

  const thisTerm = (code: string) => ({
    code,
    sections: sectionsOf(CLASS_TIMES, THIS_TERM, code),
  });

  it("can be planned for every single course", () => {
    for (const code of Object.keys(CLASS_TIMES[THIS_TERM] ?? {}))
      expect(planWeeks([thisTerm(code)], 1).weeks, code).toHaveLength(1);
  });

  it("gives full weeks without overlaps, and is sure when there are none", () => {
    const codes = TOP_TEN.map(([code]) => code);
    let planned = 0;
    for (let size = 2; size <= 6; size++)
      for (let i = 0; i + size <= codes.length; i++) {
        const courses = codes.slice(i, i + size).map(thisTerm);
        const { weeks, certain } = planWeeks(courses);
        expect(weeks.length > 0 || certain, courses.map((c) => c.code).join()).toBe(true);
        planned += Number(weeks.length > 0);
        weeks.forEach((week, n) => {
          expect(noOverlaps(week)).toBe(true);
          if (n > 0) expect(week.days).toBeGreaterThanOrEqual(weeks[n - 1]!.days);
          for (const { code, sections } of courses)
            expect(
              kinds(week.picks.filter((p) => p.code === code).map((p) => p.section)),
              code,
            ).toEqual(kinds(sections));
        });
      }
    expect(planned).toBeGreaterThan(10);
  });
});

describe("weeks with room in them", () => {
  const seats = (left: number) => ({
    left,
    of: 50,
    waiting: 0,
    status: left > 0 ? ("open" as const) : ("full" as const),
  });
  const sections = (...raw: Array<[RawSection, number, number?]>): Section[] =>
    raw.map(([r, left, rating]) => ({
      ...readSection(r),
      seats: seats(left),
      ...(rating ? { rating } : {}),
    }));
  const early: RawSection = ["LEC0101", 0, [[1, at(9), at(11), "MN"]]];
  const friday: RawSection = ["LEC0102", 0, [[5, at(13), at(15), "MN"]]];
  const twin: RawSection = ["LEC0103", 0, [[1, at(9), at(11), "MN"]]];
  const picked = (plan: ReturnType<typeof planWishedWeeks>) =>
    plan.weeks[0]?.picks.map((p) => p.section.name);

  it("skips a full section when another has seats", () => {
    const code = "AAA100H5";
    const plan = planWishedWeeks([{ code, sections: sections([early, 0], [friday, 5]) }]);
    expect(picked(plan)).toEqual(["LEC0102"]);
    expect(plan.crowded).toEqual([]);
    // Same time, so the one with room stands in for the full one.
    expect(picked(planWishedWeeks([{ code, sections: sections([early, 0], [twin, 5]) }]))).toEqual([
      "LEC0103",
    ]);
  });

  it("still makes a week when everything is full, and says so", () => {
    const plan = planWishedWeeks([{ code: "AAA100H5", sections: sections([early, 0]) }]);
    expect(picked(plan)).toEqual(["LEC0101"]);
    expect(plan.crowded).toEqual(["AAA100H5"]);
  });

  it("grants wishes when it can, and says which when it can't", () => {
    const both = [{ code: "AAA100H5", sections: sections([early, 5, 4.8], [friday, 5, 2.1]) }];
    expect(picked(planWishedWeeks(both, { wishes: ["friday"] }))).toEqual(["LEC0101"]);
    expect(picked(planWishedWeeks(both, { wishes: ["late"] }))).toEqual(["LEC0102"]);
    expect(picked(planWishedWeeks(both, { wishes: ["profs"] }))).toEqual(["LEC0101"]);
    const torn = planWishedWeeks(both, { wishes: ["late", "friday"] });
    expect(torn.weeks.length).toBeGreaterThan(0);
    expect(torn.granted).toEqual(["late"]);
  });

  it("keeps a section picked by hand, even a full one", () => {
    const code = "AAA100H5";
    const course = [{ code, sections: sections([early, 0], [friday, 5]) }];
    const plan = planWishedWeeks(course, {
      pinned: { [code]: { LEC: "LEC0101" } },
      wishes: ["late"],
    });
    expect(picked(plan)).toEqual(["LEC0101"]);
    // One that has since disappeared from the timetable doesn't break the week.
    expect(picked(planWishedWeeks(course, { pinned: { [code]: { LEC: "LEC0999" } } }))).toEqual([
      "LEC0102",
    ]);
  });

  it("reads live sections with their seats and best-rated teacher", () => {
    const [section] = liveSections(
      {
        at: "2027-01-05T15:00:00.000Z",
        sections: [early],
        seats: { LEC0101: seats(3) },
        teachers: { LEC0101: ["Ada Lovelace", "Alan Turing"] },
      },
      (name) => (name === "Alan Turing" ? 4.5 : undefined),
    );
    expect(section).toMatchObject({ name: "LEC0101", rating: 4.5, seats: { left: 3 } });
  });

  it("never proposes an overlap for real courses, whatever is asked for", () => {
    const real = TOP_TEN.slice(0, 4).map(([code]) => ({
      code,
      sections: sectionsOf(CLASS_TIMES, THIS_TERM, code),
    }));
    for (const wishes of [[], ["friday"], ["late", "friday", "profs"]] as const)
      for (const week of planWishedWeeks(real, { wishes: [...wishes] }).weeks)
        expect(noOverlaps(week)).toBe(true);
  });
});
