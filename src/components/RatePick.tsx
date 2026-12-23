import { useId, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { getCourse, type Course } from "@/lib/courses";
import { searchCatalogue } from "@/lib/search";
import { getMajor } from "@/lib/majors";
import { pickGroups } from "@/lib/pick-courses";
import { openProgramPicker } from "@/lib/program-picker";

const PLAIN = "border-white/[0.08] bg-white/[0.04]";

/** Step one: tick everything you've taken. */
export function RatePick({
  major,
  ticked,
  rated,
  onToggle,
}: {
  major: string | null;
  ticked: ReadonlySet<string>;
  /** Courses this person has already rated, with the stars they gave. */
  rated: ReadonlyMap<string, number>;
  onToggle: (code: string) => void;
}) {
  const program = getMajor(major);
  const groups = useMemo(() => pickGroups(major), [major]);
  const [open, setOpen] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const results = useMemo(
    () => searchCatalogue(query, {}, 12).hits.map((hit) => hit.course),
    [query],
  );
  // Found through search, or ticked before switching program.
  const extras = useMemo(() => {
    const listed = new Set(groups.flatMap((g) => g.courses.map((c) => c.code)));
    return [...ticked]
      .filter((code) => !listed.has(code))
      .map(getCourse)
      .filter((c): c is Course => !!c);
  }, [groups, ticked]);

  const tile = (course: Course) => (
    <Tile
      key={course.code}
      course={course}
      ticked={ticked.has(course.code)}
      stars={rated.get(course.code)}
      onToggle={() => onToggle(course.code)}
    />
  );

  return (
    <div className="grid gap-8 md:gap-10">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="glass flex items-center justify-between gap-3 rounded-3xl p-4">
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {program ? `${program.emoji} ${program.name}` : "What are you studying?"}
            </p>
            <p className="text-sm text-muted-foreground">
              {program ? "Its courses are listed first." : "See your program's courses here."}
            </p>
          </div>
          <button
            type="button"
            onClick={openProgramPicker}
            className={`h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition ${
              program
                ? `border ${PLAIN} hover:border-brand/60`
                : "bg-brand text-primary-foreground shadow-lg shadow-brand/30 hover:bg-brand-glow"
            }`}
          >
            {program ? "Change" : "Pick program"}
          </button>
        </div>
        <label className="glass flex min-h-14 items-center gap-3 rounded-3xl px-5 focus-within:border-brand">
          <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
          <span className="sr-only">Find any other course</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Type a code, press Enter, type the next one.
              const [first] = results;
              if (e.key !== "Enter" || !first) return;
              if (!ticked.has(first.code) && !rated.has(first.code)) onToggle(first.code);
              setQuery("");
            }}
            placeholder="Find any other course"
            autoComplete="off"
            enterKeyHint="done"
            className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="-mr-3 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
      </div>

      {query.trim() ? (
        <Group title="Search results">
          {results.length > 0 ? (
            <Tiles>{results.map(tile)}</Tiles>
          ) : (
            <p className="text-sm text-muted-foreground">
              No UTM course matches “{query.trim()}”. Try a code, like PSY100.
            </p>
          )}
        </Group>
      ) : (
        <>
          {extras.length > 0 && (
            <Group title="Added by you" count={extras.length}>
              <Tiles>{extras.map(tile)}</Tiles>
            </Group>
          )}
          {groups.map(({ key, title, courses, likely }) => {
            const all = open.includes(key);
            const shown = all
              ? courses
              : courses.filter((c) => likely.has(c.code) || ticked.has(c.code));
            return (
              <Group
                key={key}
                title={title}
                count={courses.filter((c) => ticked.has(c.code)).length}
              >
                <Tiles>{shown.map(tile)}</Tiles>
                {(all || shown.length < courses.length) && likely.size < courses.length && (
                  <button
                    type="button"
                    aria-expanded={all}
                    onClick={() =>
                      setOpen((keys) => (all ? keys.filter((k) => k !== key) : [...keys, key]))
                    }
                    className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-brand transition hover:underline"
                  >
                    {all ? "Show fewer" : `Show all ${courses.length}`}
                    <span className="sr-only">: {title}</span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 transition ${all ? "rotate-180" : ""}`}
                    />
                  </button>
                )}
              </Group>
            );
          })}
        </>
      )}
    </div>
  );
}

function Group({
  title,
  count = 0,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex items-baseline gap-3">
        <h2 id={id} className="font-display text-xl font-bold md:text-2xl">
          {title}
        </h2>
        {count > 0 && <span className="text-sm font-semibold text-brand">{count} ticked</span>}
      </div>
      {children}
    </section>
  );
}

const Tiles = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:gap-3 lg:grid-cols-4">{children}</div>
);

function Tile({
  course,
  ticked,
  stars,
  onToggle,
}: {
  course: Course;
  ticked: boolean;
  stars?: number;
  onToggle: () => void;
}) {
  const rated = stars !== undefined;
  return (
    <label
      className={`relative flex min-h-20 flex-col justify-center rounded-2xl border py-2.5 pl-3.5 pr-10 transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand ${
        ticked ? "border-brand bg-brand/15" : PLAIN
      } ${rated ? "opacity-60" : "cursor-pointer hover:border-brand/60 active:scale-[0.97]"}`}
    >
      <input
        type="checkbox"
        checked={ticked || rated}
        disabled={rated}
        onChange={onToggle}
        className="sr-only"
      />
      <span className="text-sm font-bold">{course.code}</span>{" "}
      <span
        className={`line-clamp-2 text-xs leading-snug ${ticked ? "text-foreground/80" : "text-muted-foreground"}`}
      >
        {course.title}
      </span>
      {rated && (
        <span className="mt-0.5 text-xs font-semibold text-brand">You gave it {stars}★</span>
      )}
      <span
        aria-hidden="true"
        className={`absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full border transition ${
          ticked || rated
            ? "border-brand bg-brand text-primary-foreground"
            : "border-foreground/25 bg-transparent"
        }`}
      >
        {(ticked || rated) && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </span>
    </label>
  );
}
