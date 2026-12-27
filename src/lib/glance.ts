import type { Course } from "./courses";
import { BY_APPROVAL, ONLINE, RESTRICTED } from "./term-details";
import { OFFERED, RUNS_FULL_YEAR, TERMS } from "./term-offerings";

// The few facts that decide whether a course is worth a closer look, in plain words.

/** The term people are choosing courses for. */
export const THIS_TERM = TERMS[0]!;

export const runsThisTerm = (code: string) => OFFERED[THIS_TERM].has(code);

export type TermNote = {
  label: string;
  /** Can still be started this term. */
  open: boolean;
};

/** When a course runs, short enough for a card. */
export function termNote(code: string): TermNote {
  if (runsThisTerm(code)) return { label: THIS_TERM, open: true };
  if (RUNS_FULL_YEAR.has(code)) return { label: "Full year, starts in fall", open: false };
  const other = TERMS.find((term) => OFFERED[term].has(code));
  if (other) return { label: `${other.replace(/ \d{4}$/, "")} only`, open: false };
  return { label: "Not on this year's timetable", open: false };
}

/** Nothing has to be taken first, by anyone. */
export function hasNoPrereqs(course: Course): boolean {
  if (course.prereqs.length > 0) return false;
  return (
    course.prereqRaw === "" || /^(?:none\b|open to all students(?! who\b))/i.test(course.prereqRaw)
  );
}

export const needsApproval = (code: string) => BY_APPROVAL.has(code);

/** Who can enrol this term, when it isn't everyone. */
export function entryNote(code: string): string | null {
  if (!runsThisTerm(code)) return null;
  if (RESTRICTED.has(code)) return "Only certain programs can enrol";
  if (BY_APPROVAL.has(code)) return "Needs the department's approval";
  return null;
}

/** Can be started this term by a student in any program, as far as the timetable says. */
export const openThisTerm = (code: string) =>
  runsThisTerm(code) && !RESTRICTED.has(code) && !BY_APPROVAL.has(code);

export const isOnline = (code: string) => ONLINE.has(code);

/** 0.5 -> "0.5 credit", 1 -> "1 credit" */
export const creditsLabel = (credits: number) => `${credits} credit${credits > 1 ? "s" : ""}`;

/** "9:48 am", in the reader's own time. */
export const clockTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();

/** "2026-12-22" -> "December 22" */
export const formatDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-CA", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
