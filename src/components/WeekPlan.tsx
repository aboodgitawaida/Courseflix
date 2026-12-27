import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Plus,
} from "lucide-react";
import { RedditFact } from "@/components/CourseGlance";
import { SeatCount, TeacherScore } from "@/components/Seats";
import { useCourseUI } from "@/hooks/use-course-ui";
import { useMajor } from "@/hooks/use-major";
import { useProfessorScore } from "@/hooks/use-professor-score";
import { useSaveCourse } from "@/hooks/use-save-course";
import { useTaken } from "@/hooks/use-taken";
import { useLiveCourses, useSeatsNow } from "@/hooks/use-timetable";
import { useWeekChoices, type WeekChoices } from "@/hooks/use-week-choices";
import {
  dayName,
  findClashes,
  fitsAround,
  formatMeetings,
  formatRange,
  kindName,
  liveSections,
  planWishedWeeks,
  sectionsOf,
  useClassTimes,
  type CourseSections,
  type Section,
  type Week,
  type Wish,
} from "@/lib/class-times";
import { shortCode, type Course } from "@/lib/courses";
import { easyElectives } from "@/lib/feed";
import { clockTime, formatDay, THIS_TERM } from "@/lib/glance";
import { lastDayToAdd } from "@/lib/key-dates";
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

const WISHES: Array<{ id: Wish; label: string; missed: string }> = [
  { id: "profs", label: "Best-rated profs", missed: "the best-rated profs" },
  { id: "late", label: "Nothing before 10", missed: "nothing before 10" },
  { id: "friday", label: "Fridays off", missed: "Fridays off" },
];

/** Which sections to take so a term's courses don't overlap. */
export function WeekPlan({ courses, own }: { courses: Course[]; own: boolean }) {
  const codes = useMemo(() => courses.map((c) => c.code), [courses]);
  const { data: times, isError } = useClassTimes(courses.length > 0);
  const { live, loading } = useLiveCourses(codes);
  const seatsNow = useSeatsNow();
  const { taken } = useTaken();
  const scoreOf = useProfessorScore();
  const { major } = useMajor();
  const [choice, setChoice] = useState(0);
  const [mine, updateMine] = useWeekChoices();
  // A friend's list is only being looked at, so what's changed there isn't kept.
  const [theirs, setTheirs] = useState<WeekChoices>({ switched: {}, pinned: {}, wishes: [] });
  const { switched, pinned, wishes } = own ? mine : theirs;
  const change = (next: (now: WeekChoices) => WeekChoices) => {
    if (own) updateMine(next);
    else setTheirs(next);
    setChoice(0);
  };

  const listed = useMemo<CourseSections[]>(
    () =>
      times
        ? codes.map((code) => {
            const now = live.get(code);
            return {
              code,
              sections: now?.sections.length
                ? liveSections(now, scoreOf)
                : sectionsOf(times, THIS_TERM, code),
            };
          })
        : [],
    [times, codes, live, scoreOf],
  );
  const schedulable = useMemo(
    () => listed.filter((c) => c.sections.some((s) => s.meetings.length > 0)),
    [listed],
  );
  const timed = useMemo(
    () => schedulable.filter((c, i) => switched[c.code] ?? i < FULL_LOAD),
    [schedulable, switched],
  );
  const plan = useMemo(() => planWishedWeeks(timed, { wishes, pinned }), [timed, wishes, pinned]);
  const clashes = useMemo(() => (plan.weeks.length === 0 ? findClashes(timed) : []), [plan, timed]);
  const week = plan.weeks[Math.min(choice, plan.weeks.length - 1)];
  const suggestions = useMemo(() => {
    if (!times || !week || !own) return [];
    const have = new Set(codes);
    const found: Course[] = [];
    for (const c of easyElectives(major)) {
      if (found.length === FITTING) break;
      if (have.has(c.code) || taken.has(c.code) || seatsNow?.[c.code] === 0) continue;
      const sections = sectionsOf(times, THIS_TERM, c.code);
      if (sections.length > 0 && fitsAround(week, { code: c.code, sections })) found.push(c);
    }
    return found;
  }, [times, week, own, codes, major, seatsNow, taken]);

  if (isError) return null; // the list itself still works
  if (!times || (loading && live.size === 0))
    return <div className="h-72 animate-pulse rounded-3xl bg-white/5" />;

  const untimed = listed.filter((c) => !schedulable.includes(c)).map((c) => c.code);
  const included = new Set(timed.map((c) => c.code));
  const colour = new Map(courses.map((c, i) => [c.code, COLOURS[i % COLOURS.length]!]));
  const missed = WISHES.filter((w) => wishes.includes(w.id) && !plan.granted.includes(w.id));
  const hasPins = timed.some(({ code }) => pinned[code]);
  const checked = [...live.values()].map((l) => l.at).sort()[0];

  const pin = (code: string, kind: string, name: string) =>
    change((now) => {
      const { [kind]: _, ...rest } = now.pinned[code] ?? {};
      return {
        ...now,
        pinned: { ...now.pinned, [code]: name ? { ...rest, [kind]: name } : rest },
      };
    });

  return (
    <section aria-labelledby="week-title" className="space-y-5">
      <div className="rounded-3xl border border-white/10 bg-foreground/[0.03] p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="week-title" className="font-display text-2xl font-bold tracking-tight">
              {timed.length === 0
                ? "Your week"
                : !week
                  ? "These clash"
                  : timed.length > 1
                    ? "They fit together"
                    : "Your week"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
              {timed.length === 0
                ? schedulable.length === 0
                  ? "None of these have set class times."
                  : "Tap a course to put it in your week."
                : week
                  ? describe(week)
                  : hasPins
                    ? "The sections you picked don’t work together. Set one back to “Best fit”."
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

        {timed.length > 0 && (
          <ul aria-label="What matters to you" className="mt-4 flex flex-wrap gap-2">
            {WISHES.filter((w) => w.id !== "profs" || live.size > 0).map(({ id, label }) => {
              const on = wishes.includes(id);
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      change((now) => ({
                        ...now,
                        wishes: on ? now.wishes.filter((w) => w !== id) : [...now.wishes, id],
                      }))
                    }
                    className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition ${
                      on
                        ? "border-brand bg-brand text-primary-foreground"
                        : "border-white/15 bg-white/5 hover:border-foreground/40"
                    }`}
                  >
                    {on && <Check aria-hidden="true" className="h-3.5 w-3.5" />}
                    {label}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {week && missed.length > 0 && (
          <p className="mt-3 text-xs text-amber-200" role="status">
            No week with these courses has {joinWords(missed.map((w) => w.missed))}
            {plan.granted.length > 0 ? " as well" : ""}, so this is the closest.
          </p>
        )}

        {week && timed.length > 0 && <Grid week={week} colour={colour} />}

        {schedulable.length > 0 && (
          <ul className="mt-5 divide-y divide-foreground/[0.08]">
            {schedulable.map(({ code, sections }) => {
              const on = included.has(code);
              const picks =
                week?.picks
                  .filter((p) => p.code === code)
                  .map((p) => p.section)
                  .sort((a, b) => a.name.localeCompare(b.name)) ?? [];
              return (
                <li key={code} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`h-3 w-3 shrink-0 rounded-full ${on ? "" : "opacity-30"}`}
                      style={{ background: colour.get(code) }}
                    />
                    <span className={`font-semibold ${on ? "" : "text-muted-foreground"}`}>
                      {code}
                    </span>
                    {schedulable.length > 1 && (
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={`${code} in your week`}
                        onClick={() =>
                          change((now) => ({
                            ...now,
                            switched: { ...now.switched, [code]: !on },
                          }))
                        }
                        className="ml-auto inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 text-xs font-semibold text-muted-foreground transition hover:border-foreground/40 hover:text-foreground"
                      >
                        {on ? "Leave out" : "Put back"}
                      </button>
                    )}
                  </div>
                  {on && picks.length > 0 && (
                    <ul className="mt-1.5 space-y-1.5 pl-6">
                      {picks.map((section) => (
                        <SectionChoice
                          key={section.kind}
                          code={code}
                          section={section}
                          options={sections.filter((s) => s.kind === section.kind)}
                          pinned={pinned[code]?.[section.kind] === section.name}
                          onPick={(name) => pin(code, section.kind, name)}
                        />
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {week &&
          sharedSlots(week).map((code) => (
            <p key={code} className="mt-3 text-xs text-muted-foreground">
              {code} lists its tutorial and practical in the same slot. UTM pairs them that way.
            </p>
          ))}
        {untimed.length > 0 && timed.length > 0 && (
          <p className="mt-4 text-xs text-muted-foreground">
            Not shown, no set times: {untimed.join(", ")}
          </p>
        )}
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          {checked
            ? `Seats and times from U of T’s timetable at ${clockTime(checked)}. Some seats are held for certain programs.`
            : `${THIS_TERM} times as of ${formatDay(TIMETABLE_RETRIEVED)}. We can’t reach the live seat count right now.`}{" "}
          <a
            href={UTM_LINKS.timetable}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-foreground/80 underline decoration-foreground/25 underline-offset-4 transition hover:decoration-brand"
          >
            Official timetable
          </a>
        </p>
      </div>

      {week && timed.length > 0 && <Enrol week={week} crowded={plan.crowded} />}

      {suggestions.length > 0 && (
        <div className="rounded-3xl border border-amber-400/25 bg-amber-400/[0.05] p-4 sm:p-6">
          <h2 className="font-display text-xl font-bold tracking-tight">
            Easy electives that still fit
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Around the week above{seatsNow ? ", with seats left" : ""}.
          </p>
          <ul className="mt-3 divide-y divide-foreground/[0.08]">
            {suggestions.map((c) => (
              <Suggestion
                key={c.code}
                course={c}
                // It joins the week as it is, instead of taking an older course's place.
                onAdded={() =>
                  change((now) => ({
                    ...now,
                    switched: {
                      ...now.switched,
                      ...Object.fromEntries([...included, c.code].map((code) => [code, true])),
                    },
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

/** One lecture, tutorial or practical in the week. The whole row opens the list of others. */
function SectionChoice({
  code,
  section,
  options,
  pinned,
  onPick,
}: {
  code: string;
  section: Section;
  options: Section[];
  pinned: boolean;
  onPick: (name: string) => void;
}) {
  const choices = options.length > 1;
  return (
    <li
      className={`relative -mx-2 rounded-xl px-2 py-1.5 ${choices ? "transition focus-within:ring-2 focus-within:ring-brand/70 hover:bg-foreground/[0.06]" : ""}`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground/90">
            {formatMeetings(section.meetings) || "No set time"}
          </span>
          {section.online && ", online"} · {section.name}
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <TeacherScore section={section} />
            <SeatCount seats={section.seats} />
          </span>
        </div>
        {choices && (
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-foreground/70"
          >
            {pinned ? "Your pick" : "Change"} <ChevronDown className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      {choices && (
        // The browser's own list: big and familiar on a phone, and it works with a keyboard.
        <select
          aria-label={`${code} ${kindName(section.kind).toLowerCase()}`}
          value={pinned ? section.name : ""}
          onChange={(e) => onPick(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        >
          <option value="">Best fit (we choose)</option>
          {options.map((o) => (
            <option key={o.name} value={o.name}>
              {optionText(o)}
            </option>
          ))}
        </select>
      )}
    </li>
  );
}

function optionText({ name, meetings, teachers, rating, seats }: Section) {
  const seat = !seats
    ? null
    : seats.status === "open"
      ? `${seats.left} left`
      : seats.status === "closed"
        ? "closed"
        : seats.waiting > 0
          ? `full, ${seats.waiting} waiting`
          : "full";
  const who = teachers?.length ? `${teachers[0]}${rating ? ` ${rating.toFixed(1)}★` : ""}` : null;
  return [name, formatMeetings(meetings) || "no set time", who, seat].filter(Boolean).join(", ");
}

/** The last step happens on ACORN, so this hands over everything it asks for. */
function Enrol({ week, crowded }: { week: Week; crowded: string[] }) {
  const lastDay = lastDayToAdd();
  return (
    <div className="rounded-3xl border border-brand/30 bg-brand/[0.07] p-4 sm:p-6">
      <h2 className="font-display text-xl font-bold tracking-tight">Now enrol on ACORN</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Copy your sections, then add each one there.
        <span suppressHydrationWarning>{lastDay && ` The last day to add is ${lastDay}.`}</span>
      </p>
      {crowded.length > 0 && (
        <p className="mt-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm">
          <strong className="font-semibold">
            {joinWords(crowded)} {crowded.length === 1 ? "has" : "have"} no seats right now.
          </strong>{" "}
          Check ACORN for a waitlist, and have a backup.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void copyText(asText(week), "Sections copied. Paste them anywhere.")}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-primary-foreground transition hover:bg-brand-glow"
        >
          <Copy aria-hidden="true" className="h-4 w-4" /> Copy my sections
        </button>
        <a
          href={UTM_LINKS.acorn}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 text-sm font-semibold transition hover:border-brand/50"
        >
          Open ACORN <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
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
        aria-label={`Add ${course.code} to your plan`}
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
