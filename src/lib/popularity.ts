import { BY_ENROLMENT } from "./term-details";

const RANK = new Map(BY_ENROLMENT.map((code, i) => [code, i]));

/** Position by number of students this year, most first. Small courses share last place. */
export const popularityRank = (code: string) => RANK.get(code) ?? BY_ENROLMENT.length;

export const byPopularity = (a: { code: string }, b: { code: string }) =>
  popularityRank(a.code) - popularityRank(b.code) || a.code.localeCompare(b.code);
