import type { Course } from "./courses";
import { hasNoPrereqs } from "./glance";
import { isCode, parsePrereqs, splitCodes, type Need } from "./prereqs";

/** Whether someone has what a course asks for, going by the courses they've taken. */
export type Readiness =
  | { state: "ready" }
  /** Some needs have no course of theirs in them. */
  | { state: "missing"; needs: Need[] }
  /** The calendar asks for something we can't check, like a mark or a number of credits. */
  | {
      state: "unsure";
      conditions: string[];
      /** Every course those conditions name is covered, so only the unknown part is left. */
      likely: boolean;
    };

/** "PSY201H5 (or equivalent)" is read as PSY201H5. The page still shows the full sentence. */
const plain = (raw: string) => raw.replace(/\s*\(or equivalent\)/gi, "");

/** Each thing a sentence joins with "and" that names courses must name one they've taken. */
const covered = (condition: string, taken: ReadonlySet<string>) =>
  condition.split(/\band\b|[;&]/i).every((part) => {
    const codes = splitCodes(part).filter(isCode);
    return codes.length === 0 || codes.some((code) => taken.has(code));
  });

export function readiness(course: Course, taken: ReadonlySet<string>): Readiness {
  if (hasNoPrereqs(course)) return { state: "ready" };
  const needs = parsePrereqs(plain(course.prereqRaw));
  if (!needs)
    return {
      state: "unsure",
      conditions: [course.prereqRaw],
      likely: covered(course.prereqRaw, taken),
    };

  const missing: Need[] = [];
  const conditions: string[] = [];
  for (const need of needs) {
    if (need.some((option) => option.every((part) => taken.has(part)))) continue;
    // "Grade 12 Biology" or "9.0 credits": they may well have it, so it isn't missing.
    const other = need.find((option) => option.every((part) => !isCode(part) || taken.has(part)));
    // Asking a department for permission is always possible, and never the plan.
    if (other && !other.some((part) => /permission/i.test(part)))
      conditions.push(other.filter((part) => !isCode(part)).join(" and "));
    else missing.push(need);
  }
  if (missing.length > 0) return { state: "missing", needs: missing };
  if (conditions.length === 0) return { state: "ready" };
  return { state: "unsure", conditions, likely: conditions.every((c) => covered(c, taken)) };
}

/** "MAT102H5 or MAT137Y5". Only the courses, since the rest is on the course's page. */
export function needText(need: Need, most = 3): string {
  const options = need
    .filter((option) => option.some(isCode))
    .map((option) => option.filter(isCode).join(" with "));
  const shown = options.slice(0, most);
  const more = options.length - shown.length;
  return shown.join(" or ") + (more > 0 ? ` or ${more} other${more === 1 ? "" : "s"}` : "");
}
