import { describe, expect, it } from "vitest";
import {
  addSeats,
  readLiveCourse,
  readSeats,
  seatsIn,
  sessionOf,
  type TimetableCourse,
  type TimetableSection,
} from "./timetable";

const AT = new Date("2027-01-05T15:00:00Z");
const section = (name: string, extra: Partial<TimetableSection> = {}): TimetableSection => ({
  name,
  teachMethod: name.slice(0, 3),
  cancelInd: "N",
  meetingTimes: [
    {
      start: { day: 1, millisofday: 9 * 3_600_000 },
      end: { day: 1, millisofday: 11 * 3_600_000 },
      building: { buildingCode: "MN" },
      sessionCode: "20271",
    },
  ],
  instructors: [{ firstName: "Ada", lastName: "Lovelace" }],
  deliveryModes: [{ mode: "INPER" }],
  linkedMeetingSections: [],
  currentEnrolment: 40,
  maxEnrolment: 60,
  currentWaitlist: 0,
  waitlistInd: "Y",
  openLimitInd: "",
  ...extra,
});
const course = (code: string, ...sections: TimetableSection[]): TimetableCourse => ({
  code,
  cancelInd: "N",
  sessions: ["20271"],
  sections,
});

describe("seats", () => {
  it("counts what someone could take right now", () => {
    expect(seatsIn(section("LEC 0101"))).toEqual({ left: 20, of: 60, waiting: 0, status: "open" });
    expect(seatsIn(section("LEC 0101", { currentEnrolment: 60, currentWaitlist: 7 }))).toEqual({
      left: 0,
      of: 60,
      waiting: 7,
      status: "waitlist",
    });
    expect(seatsIn(section("LEC 0101", { currentEnrolment: 60, waitlistInd: "N" })).status).toBe(
      "full",
    );
  });

  it("never offers a seat that the waitlist or the department has first", () => {
    expect(
      seatsIn(section("LEC 0101", { currentEnrolment: 58, currentWaitlist: 5 })),
    ).toMatchObject({
      left: 0,
      status: "waitlist",
    });
    expect(seatsIn(section("LEC 0101", { openLimitInd: "C" }))).toMatchObject({
      left: 0,
      status: "closed",
    });
    // More students than seats happens, and isn't a negative number of seats.
    expect(seatsIn(section("LEC 0101", { currentEnrolment: 70 })).left).toBe(0);
  });

  it("adds up sections that are the same choice", () => {
    const full = seatsIn(section("TUT 0101", { currentEnrolment: 60 }));
    const open = seatsIn(section("TUT 0102"));
    expect(addSeats(full, open)).toMatchObject({ left: 20, of: 120, status: "open" });
  });

  it("says a course is full when any part of it is", () => {
    const { left } = readSeats(
      [
        course("AAA100H5", section("LEC 0101"), section("LEC 0102"), section("PRA 0101")),
        course("BBB100H5", section("LEC 0101"), section("PRA 0101", { currentEnrolment: 60 })),
        course("CCC100H5", section("LEC 0101", { cancelInd: "Y" }), section("LEC 0102")),
        { ...course("DDD100H5", section("LEC 0101")), cancelInd: "Y" },
      ],
      "20271",
      AT,
    );
    expect(left).toEqual({ AAA100H5: 20, BBB100H5: 0, CCC100H5: 20 });
  });
});

describe("one course, live", () => {
  it("keeps the exact course, its times and who teaches it", () => {
    const live = readLiveCourse(
      [
        course("CSC148H5", section("LEC 0102"), section("LEC 0101")),
        course("CSC148H1", section("LEC 0999")),
      ],
      "CSC148H5",
      "20271",
      AT,
    );
    expect(live.sections).toEqual([
      ["LEC0101", 0, [[1, 540, 660, "MN"]]],
      ["LEC0102", 0, [[1, 540, 660, "MN"]]],
    ]);
    expect(Object.keys(live.seats)).toHaveLength(2);
    expect(live.teachers["LEC0101"]).toEqual(["Ada Lovelace"]);
    expect(live.at).toBe("2027-01-05T15:00:00.000Z");
  });

  it("names a term the way the timetable does", () => {
    expect(sessionOf("Winter 2027")).toBe("20271");
    expect(sessionOf("Fall 2026")).toBe("20269");
  });
});
