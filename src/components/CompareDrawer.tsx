import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { GitCompare, X } from "lucide-react";
import { RedditFact, TermFact } from "@/components/CourseGlance";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useCourseUI } from "@/hooks/use-course-ui";
import { parseHours } from "@/lib/course-facts";
import { countUnlocks, getCourse, type Course } from "@/lib/courses";
import { creditsLabel, entryNote, hasNoPrereqs, isOnline } from "@/lib/glance";
import { useProfessorNames } from "@/lib/professor-names";
import { useCourseStats } from "@/lib/ratings";
import { getRedditOpinion } from "@/lib/reddit-signals";
import { hasEnoughReviews, reviewCountLabel } from "@/lib/review-threshold";

const MOST = 3;

function RedditCell({ course }: { course: Course }) {
  const opinion = getRedditOpinion(course.code);
  if (!opinion) return <>Not enough posts yet</>;
  return (
    <>
      <RedditFact code={course.code} />
      <span className="mt-1 block text-xs text-muted-foreground">{opinion.votes} opinions</span>
    </>
  );
}

function ReviewsCell({ course }: { course: Course }) {
  const { data: stats } = useCourseStats(course.code);
  const count = stats?.rating_count ?? 0;
  if (hasEnoughReviews(stats)) return <>{stats.avg_rating.toFixed(1)}/5</>;
  return <>{count > 0 ? reviewCountLabel(count) : "None yet"}</>;
}

function HoursCell({ course }: { course: Course }) {
  const time = parseHours(course.hours, course.credits);
  return <>{time ? `${time.value} ${time.detail}` : "Not listed"}</>;
}

function TeachersCell({ course }: { course: Course }) {
  const names = useProfessorNames(true);
  const list = names?.get(course.code);
  if (!names) return <>…</>;
  if (!list?.length) return <>Not named yet</>;
  return (
    <>
      {list.slice(0, 3).join(", ")}
      {list.length > 3 && ` +${list.length - 3} more`}
    </>
  );
}

const ROWS: Array<{ label: string; Cell: (props: { course: Course }) => React.ReactNode }> = [
  { label: "Reddit says", Cell: RedditCell },
  {
    label: "When",
    Cell: ({ course }) => (
      <>
        <TermFact code={course.code} />
        {isOnline(course.code) && <span className="mt-1 block text-xs">Online</span>}
      </>
    ),
  },
  {
    label: "Take first",
    Cell: ({ course }) => <>{hasNoPrereqs(course) ? "Nothing" : course.prereqRaw}</>,
  },
  { label: "Who can enrol", Cell: ({ course }) => <>{entryNote(course.code) ?? "Anyone"}</> },
  { label: "Class time", Cell: HoursCell },
  { label: "Professors", Cell: TeachersCell },
  {
    label: "Counts as",
    Cell: ({ course }) => (
      <>
        {course.area}
        {course.credits > 0 && `, ${creditsLabel(course.credits)}`}
      </>
    ),
  },
  {
    label: "Opens up",
    Cell: ({ course }) => {
      const n = countUnlocks(course.code);
      return <>{n === 0 ? "No other courses" : `${n} course${n === 1 ? "" : "s"}`}</>;
    },
  },
  { label: "Student reviews", Cell: ReviewsCell },
];

/** A bar that collects courses, and the side by side it opens. */
export function CompareDrawer() {
  const { compare, toggleCompare, clearCompare } = useCourseUI();
  const [open, setOpen] = useState(false);
  const courses = compare.map(getCourse).filter((c): c is Course => c !== undefined);
  if (courses.length === 0) return null;
  const ready = courses.length > 1;

  return (
    <>
      <div
        role="region"
        aria-label="Compare courses"
        className="compare-bar above-tabbar fixed bottom-3 left-1/2 z-[var(--z-nav)] flex w-[min(calc(100%-1.5rem),40rem)] -translate-x-1/2 items-center gap-2 rounded-3xl border border-white/15 bg-[#17171c] p-2 shadow-2xl shadow-black/60 animate-fade-in-up"
      >
        <ul className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          {courses.map((c) => (
            <li
              key={c.code}
              className="inline-flex items-center rounded-full bg-white/10 pl-3 text-xs font-bold"
            >
              {c.code}
              <button
                type="button"
                onClick={() => toggleCompare(c.code)}
                aria-label={`Remove ${c.code} from comparison`}
                className="grid h-9 w-8 place-items-center rounded-full text-white/60 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
          {!ready && (
            <li className="flex items-center px-1 text-xs text-muted-foreground">
              Add another to compare
            </li>
          )}
        </ul>
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={!ready}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-primary-foreground transition hover:bg-brand-glow disabled:bg-white/10 disabled:text-white/40"
        >
          <GitCompare aria-hidden="true" className="h-4 w-4" />
          Compare
        </button>
      </div>

      <Dialog open={open && ready} onOpenChange={setOpen}>
        <DialogContent className="preview-dialog flex max-w-4xl flex-col gap-0 overflow-hidden border-white/10 bg-[#121216] p-0 sm:rounded-[2rem]">
          <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pr-14 pt-5 sm:px-7 sm:pr-16">
            <DialogTitle className="font-mega text-xl font-extrabold tracking-tight">
              Side by side
            </DialogTitle>
            <DialogDescription className="sr-only">
              {courses.map((c) => c.code).join(", ")} compared.
            </DialogDescription>
            <button
              type="button"
              onClick={clearCompare}
              className="rounded-full border border-white/15 px-3.5 py-2 text-xs font-semibold transition hover:border-brand/50"
            >
              Clear all
            </button>
          </div>
          {/* On a phone each label sits above its values, so nothing scrolls sideways. */}
          <div
            role="table"
            aria-label="Course comparison"
            className="compare-table min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-7"
            style={{ "--courses": courses.length } as React.CSSProperties}
          >
            <div role="row" className="compare-row compare-head">
              <span role="columnheader" className="compare-label max-sm:sr-only">
                Course
              </span>
              {courses.map((c) => (
                <div key={c.code} role="columnheader" className="min-w-0">
                  <Link
                    to="/course/$code"
                    params={{ code: c.code }}
                    onClick={() => setOpen(false)}
                    className="font-mega text-sm font-extrabold tracking-tight underline decoration-brand/60 decoration-2 underline-offset-4 transition hover:decoration-brand sm:text-lg"
                  >
                    {c.code}
                  </Link>
                  <span className="mt-1 block text-xs font-normal leading-snug text-muted-foreground">
                    {c.title}
                  </span>
                </div>
              ))}
            </div>
            {ROWS.map(({ label, Cell }) => (
              <div key={label} role="row" className="compare-row">
                <span role="rowheader" className="compare-label">
                  {label}
                </span>
                {courses.map((c) => (
                  <div
                    key={c.code}
                    role="cell"
                    className="min-w-0 text-[13px] leading-snug text-foreground/85 [overflow-wrap:anywhere] sm:text-sm"
                  >
                    <Cell course={c} />
                  </div>
                ))}
              </div>
            ))}
            {courses.length < MOST && (
              <p className="pt-4 text-xs text-muted-foreground">
                You can compare up to {MOST} at a time.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
