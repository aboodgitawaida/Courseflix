import { Fragment } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { countUnlocks, getCourse, getNextSteps } from "@/lib/courses";
import { hasNoPrereqs } from "@/lib/glance";
import { isCode, parsePrereqs, splitCodes, type Need, type Option } from "@/lib/prereqs";
import { useCourseUI } from "@/hooks/use-course-ui";

const PILL =
  "inline-flex min-h-11 items-center rounded-2xl border px-3.5 py-2 font-mega text-sm font-bold tracking-tight";

/** A course to look at, or plain text for one we don't have (another campus, an old code). */
function CodePill({ code, next = false }: { code: string; next?: boolean }) {
  const { openPreview } = useCourseUI();
  const course = getCourse(code);
  if (!course) return <span className={`${PILL} border-white/10 opacity-70`}>{code}</span>;
  return (
    <button
      type="button"
      onClick={() => openPreview(course.code)}
      title={course.title}
      aria-label={`${course.code}, ${course.title}`}
      className={`${PILL} transition duration-300 hover:-translate-y-0.5 hover:border-brand/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 ${
        next
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
          : "border-white/15 bg-white/[0.05]"
      }`}
    >
      {code}
    </button>
  );
}

/** Text with every course code in it tappable. */
export function LinkedCodes({ text }: { text: string }) {
  const { openPreview } = useCourseUI();
  return (
    <>
      {splitCodes(text).map((part, i) =>
        isCode(part) && getCourse(part) ? (
          <button
            key={i}
            type="button"
            onClick={() => openPreview(part)}
            className="rounded py-0.5 font-semibold text-foreground underline decoration-brand/60 decoration-2 underline-offset-4 transition hover:decoration-brand"
          >
            {part}
          </button>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function OptionPills({ option }: { option: Option }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {option.map((part, i) => (
        <Fragment key={part}>
          {i > 0 && <span className="text-xs font-semibold text-muted-foreground">with</span>}
          {isCode(part) ? (
            <CodePill code={part} />
          ) : (
            <span className="inline-flex min-h-11 items-center rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-sm">
              <span>
                <LinkedCodes text={part} />
              </span>
            </span>
          )}
        </Fragment>
      ))}
    </span>
  );
}

function NeedBox({ need }: { need: Need }) {
  if (need.length === 1) return <OptionPills option={need[0]!} />;
  return (
    <div className="rounded-3xl border border-dashed border-white/20 p-3">
      <p className="mb-2 text-xs font-semibold text-muted-foreground">Any one of these</p>
      <div className="flex flex-wrap items-center gap-2">
        {need.map((option) => (
          <OptionPills key={option.join()} option={option} />
        ))}
      </div>
    </div>
  );
}

function Step({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground lg:whitespace-nowrap">
        {label}
      </p>
      {children}
    </div>
  );
}

const Arrow = () => (
  <>
    <ArrowRight aria-hidden="true" className="hidden h-5 w-5 shrink-0 text-brand lg:block" />
    <ArrowDown aria-hidden="true" className="h-5 w-5 text-brand lg:hidden" />
  </>
);

const MOST_NEXT = 6;

/** What to take first, this course, and what it opens. */
export function PrereqTree({ code }: { code: string }) {
  const course = getCourse(code);
  if (!course) return null;

  const open = hasNoPrereqs(course);
  const needs = open ? [] : parsePrereqs(course.prereqRaw);
  const next = getNextSteps(course.code).slice(0, MOST_NEXT);
  const more = countUnlocks(course.code) - next.length;
  if (open && next.length === 0)
    return (
      <p className="text-sm text-foreground/80">
        No prerequisites, and no other course asks for it.
      </p>
    );

  return (
    // The Study Eagle's chat panel keeps clear of anything marked data-eagle-avoid.
    <div
      className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-5"
      data-eagle-avoid
      data-prereq-tree
    >
      <Step label="Take first" className="lg:max-w-[46%] lg:shrink-0">
        {open ? (
          <p className="text-sm text-foreground/80">Nothing. Anyone can start here.</p>
        ) : needs ? (
          <div className="flex flex-col items-start gap-2">
            {needs.map((need, i) => (
              <Fragment key={i}>
                {i > 0 && (
                  <span className="pl-1 text-xs font-semibold text-muted-foreground">and</span>
                )}
                <NeedBox need={need} />
              </Fragment>
            ))}
          </div>
        ) : (
          <p className="max-w-prose text-sm leading-relaxed text-foreground/80">
            <LinkedCodes text={course.prereqRaw} />
          </p>
        )}
      </Step>
      <Arrow />
      <Step label="This course" className="lg:shrink-0">
        <span className={`${PILL} glow-ring border-brand/60 bg-brand/15 shadow-lg shadow-brand/20`}>
          {course.code}
        </span>
      </Step>
      {next.length > 0 && (
        <>
          <Arrow />
          <Step label="Opens up" className="lg:flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {next.map((n) => (
                <CodePill key={n} code={n} next />
              ))}
              {more > 0 && (
                <span className="text-sm font-semibold text-muted-foreground">+{more} more</span>
              )}
            </div>
          </Step>
        </>
      )}
    </div>
  );
}
