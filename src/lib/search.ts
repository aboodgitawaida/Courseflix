import { COURSES, matchesFilter, type Course } from "./courses";
import { hasNoPrereqs, isOnline, openThisTerm, runsThisTerm, THIS_TERM } from "./glance";
import { byPopularity } from "./popularity";
import { getRedditOpinion, getRedditSignal } from "./reddit-signals";
import { readSection, type RawSection, type Section } from "./class-times";
import { normalize, SUBJECT_PHRASES } from "./subject-names";
import { OFFERED, RUNS_FULL_YEAR, TERMS } from "./term-offerings";

// Search that reads a query the way a student types it: "mat 135", "stats", "intro psych",
// "easy electives this winter", "no prereqs online", a professor's name.

export type SearchHit = {
  course: Course;
  /** Why it is here, when that isn't obvious. */ why?: string;
};
export type SearchAnswer = {
  hits: SearchHit[];
  total: number;
  /** The parts of the query taken as conditions, e.g. "Winter 2027". */
  understood: string[];
  /** Anything the person should know about these results. */
  note?: string;
  /** The query named a course or a subject, so the results are what was asked for. */
  named?: boolean;
};
export type SearchExtras = {
  descriptions?: Record<string, string>;
  /** Who teaches each course this year. */
  professors?: ReadonlyMap<string, string[]>;
  /** How many of our own reviewers call a course easy marks. */
  birdMentions?: ReadonlyMap<string, number>;
  /** That many make it a bird course. */
  birdThreshold?: number;
  /** A professor's Rate My Professors score. */
  scoreOf?: (name: string) => number | undefined;
  /** Seats left in each course this term. */
  seats?: Record<string, number>;
  /** When each course meets this term. */
  times?: Record<string, RawSection[]>;
};

const FALL = TERMS.find((term) => term.startsWith("Fall"));

/** Short forms, and the words to look for instead. */
const SHORT_FORMS: Record<string, string> = {
  ai: "artificial intelligence",
  calc: "calculus",
  crim: "criminology",
  intro: "introduction",
  ml: "machine learning",
  orgo: "organic chemistry",
  os: "operating systems",
  physio: "physiology",
  prob: "probability",
  ds: "data",
};

type Condition = { label: string; test: (c: Course) => boolean };
const REDDIT_EASY = "Easy, per Reddit";
const REDDIT_HARD = "Hard, per Reddit";

const TERM_CONDITIONS: Array<[RegExp, Condition]> = [
  [
    /\b(?:this|next|second|winter) (?:term|semester|sem)\b|\bwinter(?: \d{4})?\b/,
    { label: THIS_TERM, test: (c) => runsThisTerm(c.code) },
  ],
  ...(FALL
    ? ([
        [
          /\b(?:first|fall) (?:term|semester|sem)\b|\bfall(?: \d{4})?\b/,
          { label: FALL, test: (c: Course) => OFFERED[FALL].has(c.code) },
        ],
      ] as Array<[RegExp, Condition]>)
    : []),
  [
    /\b(?:full year|year long|yearlong)\b/,
    { label: "Full year", test: (c) => RUNS_FULL_YEAR.has(c.code) },
  ],
];

const level = (label: string, test: (l: number) => boolean): Condition => ({
  label,
  test: (c) => test(c.level),
});
const CONDITIONS: Array<[RegExp, Condition]> = [
  [
    /\b(?:no|without|zero) (?:pre ?req(?:uisite)?s?|requirements?)\b|\bopen to (?:all|anyone|everyone)\b/,
    { label: "No prerequisites", test: hasNoPrereqs },
  ],
  [
    /\b(?:online|asynchronous|async|virtual|remote)\b/,
    { label: `Online in ${THIS_TERM}`, test: (c) => isOnline(c.code) },
  ],
  [/\b(?:first|1st) ?years?\b|\b100 ?levels?\b|\byear 1\b/, level("100-level", (l) => l <= 100)],
  [/\b(?:second|2nd) ?years?\b|\b200 ?levels?\b|\byear 2\b/, level("200-level", (l) => l === 200)],
  [/\b(?:third|3rd) ?years?\b|\b300 ?levels?\b|\byear 3\b/, level("300-level", (l) => l === 300)],
  [/\b(?:fourth|4th) ?years?\b|\b400 ?levels?\b|\byear 4\b/, level("400-level", (l) => l >= 400)],
  [/\bupper ?years?\b/, level("300-level and up", (l) => l >= 300)],
];
// Read after the subject names, so "computer science" has already been taken out.
const AREAS: Array<[RegExp, Condition]> = [
  [/\bsocial sciences?\b/, { label: "Social Science", test: (c) => matchesFilter(c, "social") }],
  [/\bsciences?\b/, { label: "Science", test: (c) => matchesFilter(c, "science") }],
  [
    /\bhumanities\b|\bhumanity\b/,
    { label: "Humanities", test: (c) => matchesFilter(c, "humanities") },
  ],
];

/** Asked about often, and only known once the live timetable has answered. */
const HAS_SEATS =
  /\b(?:(?:with |has |have )?(?:open |available |free |empty )(?:seats?|spots?|space|courses|classes)|(?:seats?|spots?|space) (?:left|open|available)|not full|still open)\b/;

const DAY_NAMES = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const DAY = "(mon|tues?|wed(?:nes)?|thur?s?|fri)(?:days?)?";
const NO_DAY = new RegExp(`\\b(?:no|not on|without) ${DAY}\\b|\\b${DAY} (?:off|free)\\b`);
const NO_MORNINGS = /\b(?:no (?:early )?mornings?|not early|no 9 ?ams?|afternoons?(?: only)?)\b/;
const EVENINGS = /\b(?:evenings?|nights?|after (?:5|work))\b/;
const WHO_TEACHES =
  /\bwho(?: is|s)? (?:teaches|teaching|the prof(?:essor)?(?: for)?)\b|\bprofs? (?:for|of)\b/;
/** Whether a search needs professors' scores, or when courses meet. Both are big files. */
export const asksWho = (query: string) => WHO_TEACHES.test(normalize(query));
export const asksWhen = (query: string) =>
  [NO_DAY, NO_MORNINGS, EVENINGS].some((pattern) => pattern.test(normalize(query)));

/** A course fits when each part of it has a section that does. */
const eachPart = (raw: RawSection[] | undefined, fits: (section: Section) => boolean) => {
  const sections = (raw ?? []).map(readSection);
  const kinds = new Set(sections.map((s) => s.kind));
  return kinds.size > 0 && [...kinds].every((k) => sections.some((s) => s.kind === k && fits(s)));
};

const ASKS_PREREQS = /\b(?:pre ?req(?:uisite)?s?|requirements?)(?: (?:for|to|of))?\b|\bbefore\b/;

const EASY =
  /\b(?:bird(?:y|ie)?(?: courses?)?|birds|easy|easiest|easier|gpa boosters?|gpa booster|light workload|chill)\b/;
const HARD = /\b(?:danger zone|danger|hardest|hard|difficult|killer)\b/;
/** Things students ask for that no source we have can answer. */
const UNKNOWN: Array<[RegExp, string]> = [
  [
    /\bno (?:final )?(?:exams?|finals?)\b|\bwithout (?:an? )?(?:exam|final)s?\b/,
    "We don't know which courses have exams. The syllabus or your professor will.",
  ],
  [
    /\bno (?:essays?|papers?|writing|group (?:work|projects?)|midterms?|tests?)\b/,
    "We don't know how each course is graded. The syllabus or your professor will.",
  ],
];
const FILLER = new Set(
  (
    "a about an and any are at be best can class classes course courses credit credits do does " +
    "elective electives find for from get good has have how i in is it like list me most my need " +
    "next nice of on or please prof professor professors really semester should show some take " +
    "taking taught teach teacher teaches teaching term that the there this to utm want what whats " +
    "where which who whos with without year profs instructor review reviews rating ratings rated " +
    "worth doing should seat seats spot spots"
  ).split(" "),
);

type Indexed = { course: Course; title: string; words: string[]; code: string };
let index: Indexed[] | null = null;
const getIndex = () =>
  (index ??= COURSES.map((course) => {
    const title = normalize(course.title);
    return { course, title, words: title.split(" "), code: course.code.toLowerCase() };
  }));

const KNOWN_SUBJECTS = new Set(COURSES.map((c) => c.subject));

/** "mat 135", "bio153h5", "psy100" and "csc" as the start of a course code. */
function readCode(text: string): { prefix: string; rest: string } | null {
  const full = text.match(/\b([a-z]{3}) ?(\d{1,3})(?: ?([hy])(\d)?)?\b/);
  if (full && KNOWN_SUBJECTS.has(full[1]!.toUpperCase())) {
    const prefix = `${full[1]}${full[2]}${full[2]!.length === 3 ? (full[3] ?? "") + (full[4] ?? "") : ""}`;
    return { prefix, rest: text.replace(full[0], " ").trim() };
  }
  return null;
}

type Order = (a: Scored, b: Scored) => number;
/** A whole subject: first year first, then the courses the most people take. */
const byLevel: Order = (a, b) =>
  Math.max(a.course.level, 100) - Math.max(b.course.level, 100) || byPopularity(a.course, b.course);
const mostTaken: Order = (a, b) => byPopularity(a.course, b.course);
/** Open to anyone this term, then running this term, then the rest. */
const startable = ({ course: { code } }: Scored) =>
  Number(runsThisTerm(code)) + Number(openThisTerm(code));
/** For when nobody asked for a course in particular. */
const runningFirst: Order = (a, b) => startable(b) - startable(a);

export function searchCatalogue(
  query: string,
  extras: SearchExtras = {},
  limit = 40,
): SearchAnswer {
  let text = ` ${normalize(query)} `;
  if (text.trim() === "") return { hits: [], total: 0, understood: [] };

  const conditions: Condition[] = [];
  let note: string | undefined;
  const take = (pattern: RegExp) => {
    if (!pattern.test(text)) return false;
    text = text.replace(pattern, " ").replace(/\s+/g, " ");
    return true;
  };

  let asked = false; // for something no source can answer
  for (const [pattern, message] of UNKNOWN) {
    if (!take(pattern)) continue;
    note = message;
    asked = true;
  }
  const { seats, times } = extras;
  if (take(HAS_SEATS) && seats)
    conditions.push({ label: "Seats left", test: (c) => (seats[c.code] ?? 0) > 0 });
  const day = text.match(NO_DAY);
  if (day && take(NO_DAY)) {
    const at = DAY_NAMES.findIndex((name) => name.startsWith((day[1] ?? day[2])!.slice(0, 3)));
    if (times)
      conditions.push({
        label: `No ${DAY_NAMES[at]![0]!.toUpperCase()}${DAY_NAMES[at]!.slice(1)} classes`,
        test: (c) =>
          eachPart(times[c.code], (s) => s.online || s.meetings.every((m) => m.day !== at + 1)),
      });
  }
  if (take(NO_MORNINGS) && times)
    conditions.push({
      label: "Nothing before noon",
      test: (c) =>
        eachPart(times[c.code], (s) => s.online || s.meetings.every((m) => m.start >= 720)),
    });
  if (take(EVENINGS) && times)
    conditions.push({
      label: "Evening classes",
      test: (c) =>
        eachPart(
          times[c.code],
          (s) => s.meetings.length > 0 && s.meetings.every((m) => m.start >= 1020),
        ),
    });

  for (const [pattern, condition] of CONDITIONS) if (take(pattern)) conditions.push(condition);
  // Read after "no prerequisites", so what's left is a question about one course.
  const asks = take(WHO_TEACHES) ? "teachers" : take(ASKS_PREREQS) ? "prereqs" : null;
  let otherTerm = false;
  for (const [pattern, condition] of TERM_CONDITIONS) {
    if (!take(pattern)) continue;
    // "Online in Winter 2027" already says when.
    if (condition.label === THIS_TERM && conditions.some((c) => c.label.endsWith(THIS_TERM)))
      continue;
    conditions.push(condition);
    otherTerm ||= condition.label !== THIS_TERM;
  }

  let mood: "easy" | "hard" | null = null;
  if (take(EASY)) mood = "easy";
  else if (take(HARD)) mood = "hard";

  const code = readCode(text);
  if (code) text = ` ${code.rest} `;

  let subjects: string[] | null = null;
  let subjectName = "";
  for (const { name, subjects: codes } of SUBJECT_PHRASES) {
    if (!text.includes(` ${name} `)) continue;
    subjects = codes;
    subjectName = name;
    text = text.replace(` ${name} `, "  ");
    break;
  }
  // "csc", "eds", "vcc": the subject code itself.
  if (!subjects && !code) {
    const own = text
      .trim()
      .split(" ")
      .find((w) => KNOWN_SUBJECTS.has(w.toUpperCase()));
    if (own) {
      subjects = [own.toUpperCase()];
      subjectName = own;
      text = text.replace(` ${own} `, "  ");
    }
  }
  for (const [pattern, condition] of AREAS) if (take(pattern)) conditions.push(condition);

  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(w))
    .flatMap((w) => (SHORT_FORMS[w] ?? w).split(" "));

  if (asked && !mood && !code && !subjects && words.length === 0) {
    mood = "easy";
    note += " These are the ones Reddit calls easy.";
  }

  const isEasy = (c: Course) =>
    getRedditSignal(c.code)?.kind === "easy" ||
    (extras.birdThreshold !== undefined &&
      (extras.birdMentions?.get(c.code) ?? 0) >= extras.birdThreshold);
  const isHard = (c: Course) => getRedditSignal(c.code)?.kind === "hard" && !isEasy(c);
  if (mood) {
    conditions.unshift({
      label: mood === "easy" ? REDDIT_EASY : REDDIT_HARD,
      test: mood === "easy" ? isEasy : isHard,
    });
  }

  const understood = conditions.map((c) => c.label);
  const passes = (c: Course) => conditions.every((condition) => condition.test(c));
  const browsing = !code && !subjects && words.length === 0;
  const nowFirst: Order = otherTerm ? () => 0 : runningFirst;
  const order: Order = mood
    ? (a, b) => nowFirst(a, b) || byOpinions(a, b)
    : browsing
      ? (a, b) => nowFirst(a, b) || mostTaken(a, b)
      : words.length === 0
        ? byLevel
        : mostTaken;
  /** "who teaches csc148" is answered in the result itself. */
  const reply = (c: Course) => {
    if (!code || !asks) return undefined;
    if (asks === "prereqs")
      return hasNoPrereqs(c) ? "Nothing to take first" : `Take first: ${c.prereqRaw}`;
    const people = (extras.professors?.get(c.code) ?? [])
      .map((name) => ({ name, score: extras.scoreOf?.(name) }))
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .map(({ name, score }) => (score ? `${name} ${score.toFixed(1)}★` : name));
    return people.length > 0 ? `Taught by ${people.join(", ")}` : undefined;
  };
  const answer = (found: Scored[], extra?: string): SearchAnswer => {
    if (code && asks) for (const hit of found) hit.why = reply(hit.course) ?? hit.why;
    found.sort((a, b) => b.score - a.score || order(a, b));
    return {
      hits: found.slice(0, limit).map(({ course, why }) => (why ? { course, why } : { course })),
      total: found.length,
      understood,
      named: Boolean(code || subjects),
      ...((extra ?? note) ? { note: [note, extra].filter(Boolean).join(" ") } : {}),
    };
  };

  if (browsing) return answer(COURSES.filter(passes).map((course) => ({ course, score: 0 })));

  const found: Scored[] = [];
  for (const entry of getIndex()) {
    if (!passes(entry.course)) continue;
    const hit = match(entry, { code: code?.prefix, subjects, subjectName, words }, extras);
    if (hit) found.push({ course: entry.course, ...hit });
  }
  if (found.length > 0) return answer(found);

  // Nothing met every condition: say so and drop the conditions rather than show a blank page.
  if (conditions.length > 0) {
    const looser = getIndex().flatMap((entry) => {
      const hit = match(entry, { code: code?.prefix, subjects, subjectName, words }, extras);
      return hit ? [{ course: entry.course, ...hit }] : [];
    });
    if (looser.length > 0) {
      const missing = understood.join(" + ");
      understood.length = 0;
      return answer(looser, `Nothing matches ${missing} here, so these are all the matches.`);
    }
  }
  return { hits: [], total: 0, understood, ...(note ? { note } : {}) };
}

type Scored = { course: Course; score: number; why?: string };

/** The most talked-about first: that is how sure "easy" or "hard" is. */
const byOpinions = (a: Scored, b: Scored) =>
  (getRedditOpinion(b.course.code)?.votes ?? 0) - (getRedditOpinion(a.course.code)?.votes ?? 0) ||
  byPopularity(a.course, b.course);

function match(
  { course, title, words: titleWords, code }: Indexed,
  want: { code?: string; subjects: string[] | null; subjectName: string; words: string[] },
  extras: SearchExtras,
): { score: number; why?: string } | null {
  let score = 0;
  let why: string | undefined;
  if (want.code) {
    if (code === want.code) score += 100;
    else if (code.startsWith(want.code)) score += 80;
    else return null;
  }
  if (want.subjects) {
    if (want.subjects.includes(course.subject)) score += 40;
    // "statistics" also finds the statistics course psychology runs.
    else if (title.includes(want.subjectName) && want.subjectName.length > 3) score += 12;
    else return null;
  }
  for (const word of want.words) {
    const points = matchWord(word, titleWords, title);
    if (points > 0) {
      score += points;
      continue;
    }
    if (/^\d{2,}$/.test(word) && code.includes(word)) {
      score += 30;
      continue;
    }
    const teacher = extras.professors?.get(course.code)?.find((name) =>
      normalize(name)
        .split(" ")
        .some((part) => part.startsWith(word)),
    );
    if (teacher && word.length > 1) {
      score += 14;
      why = `Taught by ${teacher}`;
      continue;
    }
    const about = extras.descriptions?.[course.code];
    if (about && word.length > 3 && inText(normalize(about), word)) {
      score += 1;
      continue;
    }
    return null;
  }
  return why ? { score, why } : { score };
}

const inText = (text: string, word: string) =>
  formsOf(word).some((form) => text.includes(` ${form}`));

/** "dinosaurs" also looks for "dinosaur", and "psychological" for "psycholog…". */
const formsOf = (word: string) =>
  word.length > 7
    ? [word, word.slice(0, -3)]
    : /[^s]s$/.test(word)
      ? [word, word.slice(0, -1)]
      : [word];

function matchWord(word: string, titleWords: string[], title: string): number {
  if (titleWords.some((w) => formsOf(word).some((form) => w.startsWith(form)))) return 20;
  return word.length > 3 && title.includes(word) ? 10 : 0;
}

/** Words worth suggesting for a misspelt search. */
let vocabulary: Set<string> | null = null;
function getVocabulary() {
  if (vocabulary) return vocabulary;
  vocabulary = new Set(SUBJECT_PHRASES.map((s) => s.name).filter((n) => !n.includes(" ")));
  for (const { words } of getIndex()) for (const w of words) if (w.length > 4) vocabulary.add(w);
  return vocabulary;
}

/** The nearest real word for each misspelt one, or null when there is nothing close. */
export function suggestSpelling(query: string): string | null {
  const known = getVocabulary();
  let changed = false;
  const fixed = normalize(query)
    .split(" ")
    .map((word) => {
      if (word.length < 4 || known.has(word) || FILLER.has(word)) return word;
      const allowed = word.length > 6 ? 2 : 1;
      let best: { word: string; distance: number } | null = null;
      for (const candidate of known) {
        if (candidate[0] !== word[0] || Math.abs(candidate.length - word.length) > allowed)
          continue;
        const d = distance(word, candidate, allowed);
        if (d <= allowed && (!best || d < best.distance)) best = { word: candidate, distance: d };
      }
      if (!best) return word;
      changed = true;
      return best.word;
    });
  return changed ? fixed.join(" ") : null;
}

/** Edits between two words, counting swapped neighbours as one. Gives up above `max`. */
function distance(a: string, b: string, max: number): number {
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let d = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d = Math.min(d, before[j - 2]! + 1);
      row.push(d);
    }
    if (Math.min(...row) > max) return max + 1;
    before = last;
    last = row;
  }
  return last[b.length]!;
}
