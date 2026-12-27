import { THIS_TERM } from "./glance";

// Every date is from the registrar's own list, read on 2026-12-27.
export const DATES_URL = "https://www.utm.utoronto.ca/registrar/dates";

export type KeyDate = {
  /** The day, or the first day of several. */
  day: string;
  until?: string;
  label: string;
  /** What it means for a student, when the label alone doesn't say. */
  detail?: string;
};
const TERM_DATES: Record<string, KeyDate[]> = {
  "Winter 2027": [
    { day: "2027-01-11", label: "Classes start" },
    {
      day: "2027-01-24",
      label: "Last day to add a course or change sections",
      detail:
        "Waitlists end the same day. It’s also the last day to drop for a full refund if you pay per course.",
    },
    { day: "2027-02-15", until: "2027-02-19", label: "Family Day and Reading Week" },
    {
      day: "2027-03-21",
      label: "Last day to drop without it on your record",
      detail: "The course comes off your transcript and GPA.",
    },
    {
      day: "2027-04-12",
      label: "Classes end",
      detail: "Also the last day to ask for Credit/No Credit or a late withdrawal.",
    },
    { day: "2027-04-14", until: "2027-04-29", label: "Final exams" },
  ],
};

export const TERM_KEY_DATES = TERM_DATES[THIS_TERM] ?? [];

const today = (now: Date) => now.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

/** The dates that haven't passed yet, soonest first. */
export const datesAhead = (now = new Date()): KeyDate[] =>
  TERM_KEY_DATES.filter(({ day, until }) => (until ?? day) >= today(now));

const monthDay = (day: string, month: "short" | "long") =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-CA", {
    month,
    day: "numeric",
    timeZone: "UTC",
  });
/** "Jan 24", or "Feb 15–19" for several days. */
export function formatKeyDate({ day, until }: KeyDate): string {
  const from = monthDay(day, "short").replace(".", "");
  if (!until) return from;
  const to = monthDay(until, "short").replace(".", "");
  return from.split(" ")[0] === to.split(" ")[0] ? `${from}–${to.split(" ")[1]}` : `${from}–${to}`;
}

/** The last day to add a course, while that's still ahead. */
export function lastDayToAdd(now = new Date()): string | null {
  const date = TERM_KEY_DATES.find((d) => /add a course/.test(d.label));
  return date && date.day >= today(now) ? monthDay(date.day, "long") : null;
}

/** "Starts January 11" until classes do, then how long is left to add one, then nothing. */
export function classesStartNote(now = new Date()): string | null {
  const start = TERM_KEY_DATES.find((d) => d.label === "Classes start");
  if (start && start.day > today(now)) return `Starts ${monthDay(start.day, "long")}`;
  const lastDay = lastDayToAdd(now);
  return lastDay && `Add courses until ${lastDay}`;
}
