import { datesAhead, formatKeyDate, TERM_KEY_DATES, type KeyDate } from "./key-dates";
import { normalize } from "./subject-names";

// Questions typed into search that aren't about a course: when something is due, what's left in a
// degree, how to enrol. Each gets a straight answer and the page that has the rest.

export type QuickAnswer = {
  title: string;
  detail: string;
  to: "/list" | "/major";
  link: string;
};

const date = (label: RegExp) => TERM_KEY_DATES.find((d) => label.test(d.label));
const about = (d: KeyDate | undefined): QuickAnswer | null =>
  d
    ? {
        title: `${d.label}: ${formatKeyDate(d)}`,
        detail: d.detail ?? "From the registrar’s dates.",
        to: "/list",
        link: "All key dates",
      }
    : null;

const ANSWERS: Array<[RegExp, () => QuickAnswer | null]> = [
  [/\breading week\b/, () => about(date(/Reading Week/))],
  [
    /\b(add|swap|change|switch|waitlists?|refund|enrol|enroll|enrolment|enrollment)\b.*\b(deadline|date|last day|until|end|ends|close|closes|by)\b|\b(deadline|last day|when)\b.*\b(add|swap|change|switch|waitlists?|refund|enrol|enroll|enrolment|enrollment)\b/,
    () => about(date(/add a course/)),
  ],
  [/\bdrop\b|\bwithdraw/, () => about(date(/Last day to drop/))],
  [
    /\b(when|what day|start|starts|begin|begins)\b.*\b(class|classes|school|term|semester)\b.*|\b(class|classes|school|term|semester)\b.*\b(start|starts|begin|begins)\b/,
    () => about(date(/Classes start/)),
  ],
  [
    /\b(when|dates?|schedule|period|season)\b.*\b(exams?|finals?)\b|\b(exams?|finals?)\b.*\b(when|dates?|schedule|period|season|start)\b/,
    () => about(date(/Final exams/)),
  ],
  [/\b(deadlines?|key dates|important dates)\b/, () => about(datesAhead()[0])],
  [
    /\bbreadth\b|\bdistribution\b/,
    () => ({
      title: "You need 1.0 credit in each of three areas",
      detail: "Humanities, Social Science and Science. My major keeps count for you.",
      to: "/major",
      link: "See what’s left",
    }),
  ],
  [
    /\bcredits? (left|needed|remaining|to graduate)\b|\bhow many credits\b|\bgraduat(e|ion)\b|\bdegree\b|\b(program|major) requirements?\b|\bmy (major|program)\b|\bwhat should i take\b|\bwhat (do i|to) take next\b/,
    () => ({
      title: "See what’s left in your program",
      detail: "Tick what you’ve taken, and My major shows what you can take next.",
      to: "/major",
      link: "Open My major",
    }),
  ],
  [
    /\bacorn\b|\b(enrol|enroll|enrolment|enrollment|register|registration)\b|\b(my )?(timetable|schedule)\b|\bplan my\b/,
    () => ({
      title: "Plan your week first, then enrol on ACORN",
      detail: "My plan picks sections with seats that don’t clash, ready to copy.",
      to: "/list",
      link: "Open My plan",
    }),
  ],
];

export function quickAnswer(query: string): QuickAnswer | null {
  const text = normalize(query);
  if (text.length < 4) return null;
  for (const [pattern, answer] of ANSWERS) if (pattern.test(text)) return answer();
  return null;
}
