import { formatDay, THIS_TERM } from "./glance";

// From UTM's registrar: https://www.utm.utoronto.ca/registrar/future-dates
const CLASSES_START: Record<string, string> = { "Winter 2027": "2027-01-11" };

/** "Starts January 11" until they do, then null. */
export function classesStartNote(now = new Date()): string | null {
  const start = CLASSES_START[THIS_TERM];
  if (!start) return null;
  const today = now.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  if (today >= start) return null;
  return `Starts ${formatDay(start)}`;
}
