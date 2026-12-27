import { Feather, Flame, Scale } from "lucide-react";
import type { Course } from "@/lib/courses";
import { entryNote, hasNoPrereqs, isOnline, runsThisTerm, termNote } from "@/lib/glance";
import { getRedditOpinion } from "@/lib/reddit-signals";
import { useSeatsNow } from "@/hooks/use-timetable";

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

/** Below this many seats, how many are left matters. */
const FEW_SEATS = 15;

/** When the course runs, and whether there's room. The dot is green when it can be started. */
export function TermFact({ code }: { code: string }) {
  const { label, open } = termNote(code);
  const left = useSeatsNow()?.[code];
  const full = open && left === 0;
  return (
    <span className="fact">
      <span
        className={`fact-dot ${full ? "fact-dot-full" : open ? "fact-dot-open" : ""}`}
        aria-hidden="true"
      />
      {label}
      {full && <span className="fact-full">Full</span>}
      {open && left !== undefined && left > 0 && left <= FEW_SEATS && (
        <span className="fact-few">
          {left} seat{left === 1 ? "" : "s"} left
        </span>
      )}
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
