import { REQUIREMENT_ROWS } from "./program-requirements-data";

export type ProgramRequirements = {
  /** The program's code on ACORN and in the calendar, e.g. "ERMAJ1160". */
  post: string;
  /** The official page with the full rules. */
  url: string;
  /** Courses every student in the program takes. */
  core: string[];
  /** Lists the program asks you to pick from. */
  choose: string[][];
};

/** What the UTM calendar asks for in a program's Major, or null for a program we don't have. */
export function getRequirements(majorId: string | null): ProgramRequirements | null {
  const row = majorId ? REQUIREMENT_ROWS[majorId] : undefined;
  if (!row) return null;
  const [post = "", core = "", ...choose] = row;
  return {
    post,
    url: `https://utm.calendar.utoronto.ca/program/${post.toLowerCase()}`,
    core: core ? core.split(" ") : [],
    choose: choose.map((group) => group.split(" ")),
  };
}

/** Whether a program's requirements name a course: for everyone, or as one of several choices. */
export function requirementRole(majorId: string | null, code: string): "core" | "choice" | null {
  const row = majorId ? REQUIREMENT_ROWS[majorId] : undefined;
  if (!row) return null;
  if (row[1]?.includes(code)) return "core";
  return row.slice(2).some((group) => group.includes(code)) ? "choice" : null;
}
