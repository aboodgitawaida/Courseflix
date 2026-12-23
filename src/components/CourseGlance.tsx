import { Feather, Flame, Scale } from "lucide-react";
import type { Course } from "@/lib/courses";
import { entryNote, hasNoPrereqs, isOnline, runsThisTerm, termNote } from "@/lib/glance";
import { getRedditOpinion } from "@/lib/reddit-signals";

// Small facts about a course that read the same everywhere: search, compare, my list.

const REDDIT = {
  easy: { icon: Feather, tone: "fact-easy" },
  hard: { icon: Flame, tone: "fact-hard" },
  split: { icon: Scale, tone: "fact-split" },
} as const;

/** What Reddit calls the course, e.g. "Easy 88%". Nothing when too few people have said. */
export function RedditFact({ code }: { code: string }) {
  const opinion = getRedditOpinion(code);
  if (!opinion) return null;
  const { icon: Icon, tone } = REDDIT[opinion.kind];
  const verdict = { easy: "Easy", hard: "Hard", split: "Mixed" }[opinion.kind];
  return (
    <span className={`fact ${tone}`}>
      <Icon aria-hidden="true" />
      {verdict}
      {opinion.kind !== "split" && <span className="tabular-nums"> {opinion.percent}%</span>}
      <span className="sr-only">, according to {opinion.votes} opinions on Reddit</span>
    </span>
  );
}

/** When the course runs. The dot is green when it can still be started. */
export function TermFact({ code }: { code: string }) {
  const { label, open } = termNote(code);
  return (
    <span className="fact">
      <span className={`fact-dot ${open ? "fact-dot-open" : ""}`} aria-hidden="true" />
      {label}
    </span>
  );
}

/** The facts that decide whether to look closer, most useful first. */
export function GlanceFacts({ course }: { course: Course }) {
  const closed = entryNote(course.code);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <RedditFact code={course.code} />
      <TermFact code={course.code} />
      {closed ? (
        <span className="fact">{closed}</span>
      ) : (
        hasNoPrereqs(course) && <span className="fact">No prerequisites</span>
      )}
      {isOnline(course.code) && runsThisTerm(course.code) && <span className="fact">Online</span>}
    </span>
  );
}
