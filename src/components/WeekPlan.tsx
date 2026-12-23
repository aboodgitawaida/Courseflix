import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, ExternalLink, Plus } from "lucide-react";
import { RedditFact } from "@/components/CourseGlance";
import { useCourseUI } from "@/hooks/use-course-ui";
import { useMajor } from "@/hooks/use-major";
import { useSaveCourse } from "@/hooks/use-save-course";
import {
  dayName,
  findClashes,
  fitsAround,
  formatMeetings,
  formatRange,
  planWeeks,
  sectionsOf,
  useClassTimes,
  type CourseSections,
  type Week,
} from "@/lib/class-times";
import { shortCode, type Course } from "@/lib/courses";
import { easyElectives } from "@/lib/feed";
import { formatDay, THIS_TERM } from "@/lib/glance";
import { UTM_LINKS } from "@/lib/links";
import { copyText } from "@/lib/share";
import { TIMETABLE_RETRIEVED } from "@/lib/term-offerings";

const COLOURS = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#a855f7", "#ec4899", "#14b8a6"];
const HOUR = 46;
const FITTING = 4;
/** A usual full load. A longer list starts with its first five in the week. */
const FULL_LOAD = 5;

const joinWords = (words: string[]) =>
  words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/** Which sections to take so a term's courses don't overlap. */
export function WeekPlan({ courses, own }: { courses: Course[]; own: boolean }) {
  const { data: times, isError } = useClassTimes(courses.length > 0);
  const { major } = useMajor();
  const [choice, setChoice] = useState(0);
  // What's been switched on or off by hand; everything else follows the full load.
  const [switched, setSwitched] = useState<Record<string, boolean>>({});

  const listed = useMemo<CourseSections[]>(
    () =>
      times
        ? courses.map((c) => ({ code: c.code, sections: sectionsOf(times, THIS_TERM, c.code) }))
        : [],
    [times, courses],
  );
  const schedulable = useMemo(
    () => listed.filter((c) => c.sections.some((s) => s.meetings.length > 0)),
    [listed],
  );
  const timed = useMemo(
    () => schedulable.filter((c, i) => switched[c.code] ?? i < FULL_LOAD),
    [schedulable, switched],
  );
  const plan = useMemo(() => planWeeks(timed), [timed]);
  const clashes = useMemo(() => (plan.weeks.length === 0 ? findClashes(timed) : []), [plan, timed]);
  const week = plan.weeks[Math.min(choice, plan.weeks.length - 1)];
  const suggestions = useMemo(() => {
    if (!times || !week || !own) return [];
    const have = new Set(courses.map((c) => c.code));
    const found: Course[] = [];
    for (const c of easyElectives(major)) {
      if (found.length === FITTING) break;
      if (have.has(c.code)) continue;
      const sections = sectionsOf(times, THIS_TERM, c.code);
      if (sections.length > 0 && fitsAround(week, { code: c.code, sections })) found.push(c);
    }
    return found;
  }, [times, week, own, courses, major]);

  if (isError) return null; // the list itself still works
  if (!times) return <div className="h-72 animate-pulse rounded-3xl bg-white/5" />;

  const untimed = listed.filter((c) => !schedulable.includes(c)).map((c) => c.code);
  const included = new Set(timed.map((c) => c.code));
  const togetherWord = timed.length > 1 ? "They fit together" : "Your week";
  const colour = new Map(courses.map((c, i) => [c.code, COLOURS[i % COLOURS.length]!]));

  return (
    <section aria-labelledby="week-title" className="space-y-5">
      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="week-title" className="font-display text-2xl font-bold tracking-tight">
              {week && timed.length > 0
                ? togetherWord
                : timed.length === 0
                  ? "Your week"
                  : "These clash"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
              {timed.length === 0
                ? schedulable.length === 0
                  ? "None of these have set class times."
                  : "Tap a course to put it in your week."
                : week
                  ? describe(week)
                  : clashes.length > 0
                    ? `${joinWords(clashes.map(([a, b]) => `${a} and ${b}`))} overlap in every section.`
                    : plan.certain
                      ? "Any two can work, but there’s no way to take them all at once."
                      : "We couldn’t find a week that works. Try taking one out."}
            </p>
          </div>
          {plan.weeks.length > 1 && (
            <div className="flex shrink-0 items-center gap-1">
              <StepButton
                label="Previous week"
                onClick={() => setChoice((n) => (n + plan.weeks.length - 1) % plan.weeks.length)}
              >
                <ChevronLeft className="h-4 w-4" />
              </StepButton>
              <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                {Math.min(choice, plan.weeks.length - 1) + 1}/{plan.weeks.length}
              </span>
              <StepButton
                label="Next week"
                onClick={() => setChoice((n) => (n + 1) % plan.weeks.length)}
              >
                <ChevronRight className="h-4 w-4" />
              </StepButton>
            </div>
          )}
        </div>

        {schedulable.length > 1 && (
          <ul aria-label="Courses in this week" className="mt-4 flex flex-wrap gap-2">
            {schedulable.map(({ code }) => {
              const on = included.has(code);
              return (
                <li key={code}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setSwitched((now) => ({ ...now, [code]: !on }));
                      setChoice(0);
                    }}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition ${
                      on
                        ? "border-white/25 bg-white/10"
                        : "border-dashed border-white/20 text-muted-foreground hover:border-white/40"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 rounded-full ${on ? "" : "opacity-30"}`}
                      style={{ background: colour.get(code) }}
                    />
                    {code}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {week && timed.length > 0 && (
          <>
            <Grid week={week} colour={colour} />
            <ul className="mt-5 space-y-2.5 text-sm">
              {[...new Set(week.picks.map((p) => p.code))].map((code) => (
                <li key={code} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-1 h-3 w-3 shrink-0 rounded-full"
                    style={{ background: colour.get(code) }}
                  />
                  <span className="min-w-0">
                    <span className="font-semibold">{code}</span>
                    {week.picks
                      .filter((p) => p.code === code)
                      .sort((a, b) => a.section.name.localeCompare(b.section.name))
                      .map(({ section }) => (
                        <span
                          key={section.name}
                          className="block text-xs leading-relaxed text-muted-foreground"
                        >
                          {section.name}: {formatMeetings(section.meetings) || "no set time"}
                          {section.online && ", online"}
                        </span>
                      ))}
                  </span>
                </li>
              ))}
            </ul>
            {sharedSlots(week).map((code) => (
              <p key={code} className="mt-3 text-xs text-muted-foreground">
                {code} lists its tutorial and practical in the same slot. UTM pairs them that way.
              </p>
            ))}
            <button
              type="button"
              onClick={() => void copyText(asText(week), "Sections copied. Paste them anywhere.")}
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 text-sm font-semibold transition hover:border-brand/50"
            >
              <Copy aria-hidden="true" className="h-4 w-4" /> Copy these sections
            </button>
          </>
        )}
        {untimed.length > 0 && timed.length > 0 && (
          <p className="mt-4 text-xs text-muted-foreground">
            Not shown, no set times: {untimed.join(", ")}
          </p>
        )}
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          {THIS_TERM} times as of {formatDay(TIMETABLE_RETRIEVED)}. We can’t see open seats.{" "}
          <a
            href={UTM_LINKS.timetable}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-foreground/80 underline decoration-white/25 underline-offset-4 transition hover:decoration-brand"
          >
            Check the official timetable <ExternalLink aria-hidden="true" className="h-3 w-3" />
          </a>
        </p>
      </div>

      {suggestions.length > 0 && (
        <div className="rounded-3xl border border-amber-400/25 bg-amber-400/[0.05] p-4 sm:p-6">
          <h2 className="font-display text-xl font-bold tracking-tight">
            Easy electives that still fit
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Around the week above.</p>
          <ul className="mt-3 divide-y divide-white/[0.08]">
            {suggestions.map((c) => (
              <Suggestion
                key={c.code}
                course={c}
                // It joins the week as it is, instead of taking an older course's place.
                onAdded={() =>
                  setSwitched((now) => ({
                    ...now,
                    ...Object.fromEntries([...included, c.code].map((code) => [code, true])),
                  }))
                }
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function StepButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-white/5 transition hover:border-brand/50"
    >
      {children}
    </button>
  );
}

function Suggestion({ course, onAdded }: { course: Course; onAdded: () => void }) {
  const { openPreview } = useCourseUI();
  const { toggleSaved, saving } = useSaveCourse(course.code);
  return (
    <li className="flex items-center gap-3 py-2.5">
      {/* On the left: the Study Eagle perches on the right edge. */}
      <button
        type="button"
        onClick={() => void toggleSaved().then((added) => added && onAdded())}
        disabled={saving}
        aria-label={`Add ${course.code} to shortlist`}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/5 transition hover:border-brand/60 hover:bg-brand/20"
      >
        <Plus className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => openPreview(course.code)}
        className="min-w-0 flex-1 rounded-lg text-left"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mega text-sm font-bold tracking-tight">{course.code}</span>
          <RedditFact code={course.code} />
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{course.title}</span>
      </button>
    </li>
  );
}

const campusMeetings = (week: Week) =>
  week.picks.flatMap(({ code, section }) =>
    section.meetings.map((m) => ({ ...m, code, kind: section.kind, online: section.online })),
  );

function describe(week: Week): string {
  const days = new Set(
    campusMeetings(week)
      .filter((m) => !m.online)
      .map((m) => m.day),
  );
  const free = [1, 2, 3, 4, 5].filter((d) => !days.has(d)).map(dayName);
  const trips = `${days.size} day${days.size === 1 ? "" : "s"} on campus`;
  if (days.size === 0) return "Nothing on campus.";
  const hours = week.gapMinutes / 60;
  const gaps =
    hours === 0 ? "No gaps between classes." : `${hours} h between classes over the week.`;
  return `${trips}${free.length > 0 ? `, ${joinWords(free)} free` : ""}. ${gaps}`;
}

/** Courses whose own sections overlap in this week. */
function sharedSlots(week: Week): string[] {
  const all = campusMeetings(week);
  const shared = all.filter((a) =>
    all.some(
      (b) => a !== b && a.code === b.code && a.day === b.day && a.start < b.end && b.start < a.end,
    ),
  );
  return [...new Set(shared.map((m) => m.code))];
}

const asText = (week: Week) =>
  week.picks
    .map(({ code, section }) => `${code} ${section.name}  ${formatMeetings(section.meetings)}`)
    .sort()
    .join("\n");

function Grid({ week, colour }: { week: Week; colour: Map<string, string> }) {
  const meetings = campusMeetings(week);
  const first = Math.floor(Math.min(...meetings.map((m) => m.start)) / 60);
  const last = Math.ceil(Math.max(...meetings.map((m) => m.end)) / 60);
  const days = [1, 2, 3, 4, 5, 6, 7].filter((d) => d <= 5 || meetings.some((m) => m.day === d));
  const hours = Array.from({ length: last - first }, (_, i) => first + i);
  return (
    // The list below says the same in words, so screen readers skip the drawing.
    <div aria-hidden="true" className="mt-5 flex gap-1.5">
      <div className="w-6 shrink-0 pt-6 text-right text-[10px] tabular-nums text-muted-foreground">
        {hours.map((h) => (
          <div key={h} style={{ height: HOUR }} className="-translate-y-1.5">
            {h % 12 || 12}
          </div>
        ))}
      </div>
      {days.map((day) => (
        <div key={day} className="min-w-0 flex-1">
          <div className="h-6 text-center text-[11px] font-semibold text-muted-foreground">
            {dayName(day)}
          </div>
          <div
            className="week-day relative overflow-hidden rounded-xl"
            style={{ height: hours.length * HOUR, "--hour": `${HOUR}px` } as React.CSSProperties}
          >
            {meetings
              .filter((m) => m.day === day)
              .map((m, _, today) => {
                // A lab's tutorial and practical can share a slot; they split its width.
                const shared = today.filter((o) => o.start < m.end && m.start < o.end);
                return { ...m, column: shared.indexOf(m), columns: shared.length };
              })
              .map((m) => (
                <div
                  key={`${m.code}${m.kind}${m.start}`}
                  title={`${m.code} ${m.kind} ${formatRange(m.start, m.end)}`}
                  className="absolute overflow-hidden rounded-lg px-1 py-1 text-[10px] font-bold leading-tight sm:px-2 sm:text-xs"
                  style={{
                    left: `calc(${(100 * m.column) / m.columns}% + 2px)`,
                    width: `calc(${100 / m.columns}% - 4px)`,
                    top: ((m.start - first * 60) / 60) * HOUR + 1,
                    height: ((m.end - m.start) / 60) * HOUR - 2,
                    color: "#fff", // on its own colour in both themes
                    background: `color-mix(in srgb, ${colour.get(m.code)} 72%, #000)`,
                    borderLeft: `3px solid ${colour.get(m.code)}`,
                  }}
                >
                  {/* Two in one slot are too narrow for a code; their colour says which course. */}
                  {m.columns === 1 && shortCode(m.code)}
                  <span className="block font-medium opacity-85">
                    {m.online ? "Online" : m.kind}
                  </span>
                </div>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}
