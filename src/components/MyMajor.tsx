import { useMemo, useState } from "react";
import { Check, ExternalLink, GraduationCap, Plus, Search } from "lucide-react";
import { RedditFact, TermFact } from "@/components/CourseGlance";
import { PageBackdrop } from "@/components/PageBackdrop";
import { TopNav } from "@/components/TopNav";
import { useCourseUI } from "@/hooks/use-course-ui";
import { useMajor } from "@/hooks/use-major";
import { useSaveCourse } from "@/hooks/use-save-course";
import { useTaken } from "@/hooks/use-taken";
import { useSeatsNow } from "@/hooks/use-timetable";
import { getCourse, matchesFilter, type Course } from "@/lib/courses";
import { needsApproval, runsThisTerm, THIS_TERM } from "@/lib/glance";
import { UTM_LINKS } from "@/lib/links";
import { getMajor, type Major } from "@/lib/majors";
import { openProgramPicker } from "@/lib/program-picker";
import { getRequirements, type ProgramRequirements } from "@/lib/program-requirements";
import { useShortlist } from "@/lib/ratings";
import { needText, readiness } from "@/lib/readiness";
import { searchCatalogue } from "@/lib/search";

const courses = (codes: Iterable<string>) =>
  [...codes].map(getCourse).filter((c): c is Course => c !== undefined);

/** They have every course it asks for. A mark or credit count may still be left to check. */
function couldTake(course: Course, taken: ReadonlySet<string>) {
  const answer = readiness(course, taken);
  return answer.state === "ready" || (answer.state === "unsure" && answer.likely);
}

/** What a program asks for, what's done, and what could come next. */
export function MyMajor() {
  const { major: id } = useMajor();
  const major = getMajor(id);
  const rules = getRequirements(id);
  return (
    <div className="relative min-h-screen overflow-x-clip text-foreground">
      <PageBackdrop />
      <TopNav />
      <main className="relative mx-auto max-w-7xl px-5 pb-24 pt-6 sm:px-6 md:px-10 md:pt-10">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-brand">
          <GraduationCap aria-hidden="true" className="h-4 w-4" /> My major
        </p>
        {major && rules ? (
          <Checklist major={major} rules={rules} />
        ) : (
          <>
            <h1 className="mt-2 max-w-3xl font-mega text-[clamp(2.2rem,6vw,4.5rem)] font-black leading-[0.95] tracking-[-0.05em]">
              What can you{" "}
              <span className="font-serif-accent text-gradient-brand pr-[0.05em] text-[1.12em] font-normal">
                take next?
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-foreground/80">
              Pick your program and tick what you’ve taken. You’ll see what’s left, what you can
              take in {THIS_TERM}, and what needs another course first.
            </p>
            <button
              type="button"
              onClick={openProgramPicker}
              className="mt-7 inline-flex min-h-12 items-center rounded-full bg-brand px-6 text-sm font-semibold text-primary-foreground shadow-xl shadow-brand/30 transition hover:bg-brand-glow"
            >
              Pick your program
            </button>
          </>
        )}
      </main>
    </div>
  );
}

function Checklist({ major, rules }: { major: Major; rules: ProgramRequirements }) {
  const { taken } = useTaken();
  const seats = useSeatsNow();
  const core = useMemo(() => courses(rules.core), [rules]);
  const lists = useMemo(() => rules.choose.map(courses).filter((l) => l.length > 0), [rules]);
  const done = core.filter((c) => taken.has(c.code)).length;

  // Required ones first, then lower years, and courses with no seats at the end.
  const next = useMemo(() => {
    const required = new Set(rules.core);
    const rank = (c: Course) =>
      Number(seats?.[c.code] === 0) * 100 +
      Number(!required.has(c.code)) * 10 +
      Number(readiness(c, taken).state === "unsure") * 5 +
      c.level / 100;
    return [...new Map([...core, ...lists.flat()].map((c) => [c.code, c])).values()]
      .filter(
        (c) =>
          !taken.has(c.code) &&
          runsThisTerm(c.code) &&
          !needsApproval(c.code) &&
          couldTake(c, taken),
      )
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, 8);
  }, [core, lists, rules, taken, seats]);

  return (
    <>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h1 className="max-w-4xl font-mega text-[clamp(1.9rem,5vw,3.75rem)] font-black leading-[1] tracking-[-0.04em]">
          {major.name}
        </h1>
        <button
          type="button"
          onClick={openProgramPicker}
          className="inline-flex min-h-11 items-center rounded-full border border-white/15 bg-white/5 px-5 text-sm font-semibold transition hover:border-brand/50"
        >
          Change program
        </button>
      </div>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        {taken.size === 0
          ? "Tick everything you’ve taken, and this page works out what’s next."
          : "Ticks are kept in this browser. Courses you’ve rated count on their own."}
      </p>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-10 max-lg:order-1">
          {core.length > 0 && (
            <section aria-labelledby="core">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="core" className="font-display text-2xl font-bold tracking-tight">
                  Everyone takes these
                </h2>
                <span className="text-sm font-semibold tabular-nums text-muted-foreground">
                  {done} of {core.length} done
                </span>
              </div>
              <div
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/10"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-brand to-brand-2 transition-[width] duration-500"
                  style={{ width: `${(done / core.length) * 100}%` }}
                />
              </div>
              <Rows courses={core} taken={taken} />
            </section>
          )}
          {lists.map((list, i) => (
            <PickList key={i} list={list} taken={taken} />
          ))}
        </div>

        <aside className="min-w-0 space-y-5 max-lg:contents lg:sticky lg:top-24">
          <section
            aria-labelledby="next"
            className="min-w-0 rounded-3xl border border-brand/30 bg-brand/[0.07] p-5"
          >
            <h2 id="next" className="font-display text-xl font-bold tracking-tight">
              You could take next
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {next.length > 0
                ? `They run in ${THIS_TERM}, and you’ve ticked the courses they ask for.`
                : taken.size === 0
                  ? `Tick what you’ve taken and your options for ${THIS_TERM} show up here.`
                  : `Nothing else in this program is open to you in ${THIS_TERM}. Tick anything you’ve missed to check again.`}
            </p>
            {next.length > 0 && (
              <ul className="mt-3 divide-foreground/[0.08] max-lg:-mx-5 max-lg:flex max-lg:gap-3 max-lg:overflow-x-auto max-lg:px-5 max-lg:pb-1 lg:divide-y">
                {next.map((c) => (
                  <Next key={c.code} course={c} taken={taken} />
                ))}
              </ul>
            )}
          </section>
          <Breadth taken={taken} />
          <p className="px-1 text-xs max-lg:order-3 leading-relaxed text-muted-foreground">
            These are the Major’s courses. A Specialist or Minor asks for different ones, and rules
            about marks and credits aren’t checked here. The official rules say how many to pick
            from each list. <SourceLink href={rules.url}>Official rules ({rules.post})</SourceLink>{" "}
            <SourceLink href={UTM_LINKS.degreeExplorer}>Degree Explorer</SourceLink>
          </p>
        </aside>
      </div>
    </>
  );
}

const SourceLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="mr-2 inline-flex items-center gap-1 py-1 font-semibold text-foreground/80 underline decoration-foreground/25 underline-offset-4 transition hover:decoration-brand"
  >
    {children}
    <ExternalLink aria-hidden="true" className="h-3 w-3" />
  </a>
);

const LONG_LIST = 6;

function PickList({ list, taken }: { list: Course[]; taken: ReadonlySet<string> }) {
  const [all, setAll] = useState(false);
  // Theirs first, then what runs this term.
  const sorted = useMemo(
    () =>
      [...list].sort(
        (a, b) =>
          Number(taken.has(b.code)) - Number(taken.has(a.code)) ||
          Number(runsThisTerm(b.code)) - Number(runsThisTerm(a.code)),
      ),
    // Ticking one shouldn't move the row out from under the finger that ticked it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list],
  );
  const done = list.filter((c) => taken.has(c.code)).length;
  const shown = all ? sorted : sorted.slice(0, LONG_LIST);
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-2xl font-bold tracking-tight">
          Pick from {list.length === 1 ? "this" : `these ${list.length}`}
        </h2>
        {done > 0 && (
          <span className="shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">
            {done} done
          </span>
        )}
      </div>
      <Rows courses={shown} taken={taken} />
      {list.length > LONG_LIST && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="mt-2 rounded-full px-2 py-2 text-sm font-semibold text-foreground/80 underline decoration-foreground/25 underline-offset-4 transition hover:decoration-brand"
        >
          {all ? "Show fewer" : `Show all ${list.length}`}
        </button>
      )}
    </section>
  );
}

const Rows = ({ courses, taken }: { courses: Course[]; taken: ReadonlySet<string> }) => (
  <ul className="mt-4 divide-y divide-foreground/[0.07] overflow-hidden rounded-3xl border border-white/10 bg-foreground/[0.03]">
    {courses.map((c) => (
      <Row key={c.code} course={c} taken={taken} />
    ))}
  </ul>
);

function Row({ course, taken }: { course: Course; taken: ReadonlySet<string> }) {
  const { rated, toggle } = useTaken();
  const { openPreview } = useCourseUI();
  const done = taken.has(course.code);
  const answer = readiness(course, taken);
  return (
    <li className="flex items-stretch">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`I’ve taken ${course.code}`}
        disabled={rated.has(course.code)}
        onClick={() => toggle(course.code)}
        className="grid w-14 shrink-0 place-items-center transition hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/70"
      >
        <span
          className={`grid h-6 w-6 place-items-center rounded-lg border-2 transition ${
            done ? "border-emerald-400 bg-emerald-400 text-black" : "border-foreground/30"
          }`}
        >
          {done && <Check aria-hidden="true" className="h-4 w-4" strokeWidth={3} />}
        </span>
      </button>
      <button
        type="button"
        onClick={() => openPreview(course.code)}
        className="min-w-0 flex-1 py-3 pr-4 text-left transition hover:bg-foreground/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/70"
      >
        <span className={done ? "opacity-80" : ""}>
          <span className="font-mega text-sm font-extrabold tracking-tight">{course.code}</span>
          <span className="ml-2 text-sm text-foreground/80">{course.title}</span>
        </span>
        {!done && (
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <TermFact code={course.code} />
            <RedditFact code={course.code} />
            {answer.state === "missing" && taken.size > 0 && (
              <span className="text-xs text-muted-foreground">
                Needs{" "}
                {answer.needs
                  .map((n) => needText(n, 2))
                  .filter(Boolean)
                  .join(", and ") || "more"}
              </span>
            )}
          </span>
        )}
      </button>
    </li>
  );
}

function Next({ course, taken }: { course: Course; taken: ReadonlySet<string> }) {
  const answer = readiness(course, taken);
  const { openPreview } = useCourseUI();
  const { saved, toggleSaved, saving } = useSaveCourse(course.code);
  return (
    <li className="flex items-center gap-3 py-2.5 max-lg:h-36 max-lg:w-[min(18rem,76vw)] max-lg:shrink-0 max-lg:rounded-2xl max-lg:border max-lg:border-white/10 max-lg:bg-background/50 max-lg:px-4">
      <button
        type="button"
        onClick={() => openPreview(course.code)}
        className="min-w-0 flex-1 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70"
      >
        <span className="block font-mega text-sm font-extrabold tracking-tight">{course.code}</span>
        <span className="mb-1.5 block truncate text-sm text-foreground/80">{course.title}</span>
        <span className="flex flex-wrap gap-1.5">
          <TermFact code={course.code} />
        </span>
        {answer.state === "unsure" && (
          <span className="mt-1.5 line-clamp-2 block text-xs leading-snug text-muted-foreground">
            Also asks for: {answer.conditions.join(", and ")}
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={() => void toggleSaved()}
        disabled={saving}
        aria-pressed={saved}
        aria-label={
          saved ? `Remove ${course.code} from your plan` : `Add ${course.code} to your plan`
        }
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border transition disabled:opacity-60 ${
          saved
            ? "border-brand bg-brand text-primary-foreground"
            : "border-white/15 bg-white/5 hover:border-brand/60"
        }`}
      >
        {saved ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      </button>
    </li>
  );
}

const AREAS = [
  { id: "humanities", name: "Humanities" },
  { id: "social", name: "Social Science" },
  { id: "science", name: "Science" },
] as const;
const NEEDED = 1;

type AreaId = (typeof AREAS)[number]["id"];

/** Credits per area. A course that fits two areas only counts in one, so in the emptier one. */
function areaCredits(list: Course[]): Record<AreaId, number> {
  const sums: Record<AreaId, number> = { humanities: 0, social: 0, science: 0 };
  const fits = (c: Course) => AREAS.map(({ id }) => id).filter((id) => matchesFilter(c, id));
  for (const c of [...list].sort((a, b) => fits(a).length - fits(b).length)) {
    const [emptiest] = fits(c).sort((a, b) => sums[a] - sums[b]);
    if (emptiest) sums[emptiest] += c.credits;
  }
  return sums;
}

/** Honours degrees ask for 1.0 credit in each area, whatever the major. */
function Breadth({ taken }: { taken: ReadonlySet<string> }) {
  const { toggle } = useTaken();
  const { data: planned = [] } = useShortlist();
  const [query, setQuery] = useState("");
  const found = useMemo(
    () =>
      query.trim().length > 1 ? searchCatalogue(query, {}, 5).hits.map((hit) => hit.course) : [],
    [query],
  );
  const all = courses(taken);
  const total = all.reduce((sum, c) => sum + c.credits, 0);
  const inPlan = courses(planned as string[]).filter((c) => !taken.has(c.code));
  const have = areaCredits(all);
  const withPlan = areaCredits([...all, ...inPlan]);
  return (
    <section
      aria-labelledby="breadth"
      className="max-lg:order-2 rounded-3xl border border-white/10 bg-foreground/[0.03] p-5"
    >
      <h2 id="breadth" className="font-display text-xl font-bold tracking-tight">
        Breadth
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Honours degrees need 1.0 credit in each area.
      </p>
      <ul className="mt-4 space-y-3">
        {AREAS.map(({ id, name }) => {
          const soon = withPlan[id] - have[id];
          return (
            <li key={id}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold">{name}</span>
                <span className="tabular-nums text-muted-foreground">
                  {have[id] >= NEEDED ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                      <Check aria-hidden="true" className="h-3.5 w-3.5" /> Done
                    </span>
                  ) : (
                    <>
                      {have[id].toFixed(1)} of 1.0
                      {soon > 0 && `, +${soon.toFixed(1)} planned`}
                    </>
                  )}
                </span>
              </div>
              <div
                className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-foreground/10"
                aria-hidden="true"
              >
                <div
                  className="bg-emerald-400"
                  style={{ width: `${Math.min(1, have[id]) * 100}%` }}
                />
                <div
                  className="bg-emerald-400/35"
                  style={{ width: `${Math.max(0, Math.min(1 - have[id], soon)) * 100}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <label className="mt-5 flex min-h-11 items-center gap-2.5 rounded-2xl border border-foreground/12 bg-white/5 px-3.5 focus-within:border-brand">
        <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="sr-only">Add another course you’ve taken</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Add electives you’ve taken"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
      </label>
      {found.length > 0 && (
        <ul className="mt-2 divide-y divide-foreground/[0.08]">
          {found.map((c) => {
            const done = taken.has(c.code);
            return (
              <li key={c.code}>
                <button
                  type="button"
                  aria-pressed={done}
                  onClick={() => {
                    toggle(c.code);
                    if (!done) setQuery("");
                  }}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl py-2 text-left text-sm transition hover:text-brand"
                >
                  {done ? (
                    <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-300" />
                  ) : (
                    <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
                  )}
                  <span className="min-w-0 truncate">
                    <strong className="font-semibold">{c.code}</strong> {c.title}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {total > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          {total.toFixed(1)} credits ticked so far, of the 20.0 an honours degree needs.
        </p>
      )}
    </section>
  );
}
