import type { RawMeeting, RawSection } from "./class-times";

// Reads what U of T's public Timetable Builder answers with. Used on the server for live seats
// and by scripts/fetch-timetable.mjs for the copy that ships with the site, so both agree.

export const TIMETABLE_API = "https://api.easi.utoronto.ca/ttb/getPageableCourses";

type Moment = { day: number; millisofday: number };
export type TimetableSection = {
  name: string;
  teachMethod: string;
  cancelInd: string;
  meetingTimes?: Array<{
    start: Moment;
    end: Moment;
    building?: { buildingCode?: string } | null;
    sessionCode: string;
  }> | null;
  instructors?: Array<{ firstName?: string; lastName?: string }> | null;
  deliveryModes?: Array<{ mode: string }> | null;
  linkedMeetingSections?: Array<{ teachMethod: string; sectionNumber: string }> | null;
  currentEnrolment?: number | null;
  maxEnrolment?: number | null;
  currentWaitlist?: number | null;
  /** "Y" when a full section takes a waitlist. */
  waitlistInd?: string | null;
  /** "C" when the department has closed the section, however many seats are empty. */
  openLimitInd?: string | null;
};
export type TimetableCourse = {
  code: string;
  cancelInd: string;
  sessions: string[];
  sections: TimetableSection[];
};

/** The body of a search, everything at UTM unless a code is given. */
export const timetableQuery = (sessions: string[], page: number, pageSize: number, code = "") => ({
  courseCodeAndTitleProps: { courseCode: code, courseTitle: "", courseSectionCode: "" },
  departmentProps: [],
  campuses: [],
  sessions,
  requirementProps: [],
  instructor: "",
  courseLevels: [],
  deliveryModes: [],
  dayPreferences: [],
  timePreferences: [],
  divisions: ["ERIN"],
  creditWeights: [],
  availableSpace: false,
  waitListable: false,
  page,
  pageSize,
  direction: "asc",
});

/** "Winter 2027" is session 20271, "Fall 2026" is 20269. */
export function sessionOf(term: string): string {
  const [season = "", year = ""] = term.split(" ");
  return year + ({ Winter: "1", Summer: "5", Fall: "9" }[season] ?? "");
}

const ONLINE_MODES = new Set(["SYNC", "ASYNC"]);
export function isOnlineSection(section: TimetableSection): boolean {
  const modes = (section.deliveryModes ?? []).map((m) => m.mode);
  return modes.length > 0 && modes.every((mode) => ONLINE_MODES.has(mode));
}

const minutes = (moment: Moment) => moment.millisofday / 60_000;
export const sectionName = (section: TimetableSection) => section.name.replace(/\s+/g, "");

/** One section as [name, online, meetings, the sections it goes with], leaving out empty ends. */
export function compactSection(section: TimetableSection, session: string): RawSection {
  const seen = new Set<string>();
  const meetings: RawMeeting[] = [];
  for (const m of section.meetingTimes ?? []) {
    if (m.sessionCode !== session) continue;
    const room = m.building?.buildingCode ?? "";
    // "ZZ" is the timetable's code for a time that is held for tests, not a class.
    const kind = room === "ZZ" ? "test" : room;
    const meeting: RawMeeting = [m.start.day, minutes(m.start), minutes(m.end), kind];
    if (seen.has(meeting.join())) continue;
    seen.add(meeting.join());
    meetings.push(meeting);
  }
  meetings.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const links = (section.linkedMeetingSections ?? []).map((l) => l.teachMethod + l.sectionNumber);
  const online = isOnlineSection(section) ? 1 : 0;
  return links.length > 0
    ? [sectionName(section), online, meetings, links.sort()]
    : [sectionName(section), online, meetings];
}

export const instructorNames = (section: TimetableSection): string[] =>
  (section.instructors ?? [])
    .map((p) => `${p.firstName ?? ""} ${p.lastName ?? ""}`.replace(/\s+/g, " ").trim())
    .filter(Boolean);

/** Room in one section, as the timetable last reported it. */
export type SectionSeats = {
  /** Seats someone could take right now. */
  left: number;
  of: number;
  waiting: number;
  /** `waitlist`: no seats, but you can queue. `closed`: the department has shut it. */
  status: "open" | "waitlist" | "full" | "closed";
};

export function seatsIn(section: TimetableSection): SectionSeats {
  const of = section.maxEnrolment ?? 0;
  const waiting = section.currentWaitlist ?? 0;
  const empty = Math.max(0, of - (section.currentEnrolment ?? 0));
  const closed = section.openLimitInd === "C";
  // Seats that open up go to the people already waiting.
  const left = closed ? 0 : Math.max(0, empty - waiting);
  const status = closed
    ? "closed"
    : left > 0
      ? "open"
      : section.waitlistInd === "Y"
        ? "waitlist"
        : "full";
  return { left, of, waiting, status };
}

/** Two sections that meet at the same time are one choice, with the seats of both. */
export function addSeats(a: SectionSeats, b: SectionSeats): SectionSeats {
  const best = ["open", "waitlist", "full", "closed"] as const;
  return {
    left: a.left + b.left,
    of: a.of + b.of,
    waiting: a.waiting + b.waiting,
    status: best.find((status) => a.status === status || b.status === status)!,
  };
}

/** One course as it stands now. */
export type LiveCourse = {
  /** When the timetable was asked. */
  at: string;
  sections: RawSection[];
  seats: Record<string, SectionSeats>;
  /** Section to whoever teaches it. */
  teachers: Record<string, string[]>;
};

const running = (courses: TimetableCourse[], session: string) =>
  courses
    .filter((c) => c.cancelInd !== "Y" && c.sessions.includes(session))
    .map((c) => ({ ...c, sections: c.sections.filter((s) => s.cancelInd !== "Y") }));

export function readLiveCourse(
  courses: TimetableCourse[],
  code: string,
  session: string,
  at: Date,
): LiveCourse {
  // The search matches the start of a code, and a few courses are listed twice in a term.
  const sections = running(courses, session)
    .filter((c) => c.code === code)
    .flatMap((c) => c.sections);
  return {
    at: at.toISOString(),
    sections: sections
      .map((s) => compactSection(s, session))
      .sort((a, b) => a[0].localeCompare(b[0])),
    seats: Object.fromEntries(sections.map((s) => [sectionName(s), seatsIn(s)])),
    teachers: Object.fromEntries(
      sections
        .map((s) => [sectionName(s), instructorNames(s)])
        .filter(([, who]) => who!.length > 0),
    ),
  };
}

/** Seats left in every course of a term. */
export type SeatsNow = { at: string; left: Record<string, number> };

/**
 * A course has room when each part of it does: a lecture with 40 seats is no use if every lab is
 * full. So this is the seats left in whichever part has the fewest.
 */
export function readSeats(courses: TimetableCourse[], session: string, at: Date): SeatsNow {
  const left: Record<string, number> = {};
  for (const { code, sections } of running(courses, session)) {
    const kinds = new Map<string, number>();
    for (const s of sections)
      kinds.set(s.teachMethod, (kinds.get(s.teachMethod) ?? 0) + seatsIn(s).left);
    if (kinds.size > 0) left[code] = Math.max(left[code] ?? 0, Math.min(...kinds.values()));
  }
  return { at: at.toISOString(), left };
}
