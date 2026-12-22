import { OFFERED, RUNS_FULL_YEAR, TERMS } from "./term-offerings";

const CHRONOLOGICAL = [...TERMS].reverse();

/** When a course runs this academic year, or null if it isn't on the timetable. */
export function scheduleLabel(code: string): string | null {
  const terms: string[] = CHRONOLOGICAL.filter((term) => OFFERED[term].has(code));
  if (RUNS_FULL_YEAR.has(code)) {
    if (terms.length === 0) return `Full year (${CHRONOLOGICAL.join(" to ")})`;
    terms.push("full year"); // a few courses offer both
  }
  return terms.length > 0 ? `Runs ${terms.join(" & ")}` : null;
}
