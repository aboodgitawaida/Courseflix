import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import {
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { GlanceFacts } from "@/components/CourseGlance";
import { useCourseUI } from "@/hooks/use-course-ui";
import { useMajor } from "@/hooks/use-major";
import { useDescriptions } from "@/lib/course-description";
import { getCourse } from "@/lib/courses";
import { THIS_TERM } from "@/lib/glance";
import { getMajor } from "@/lib/majors";
import { useProfessorNames } from "@/lib/professor-names";
import { BIRD_COURSE_THRESHOLD, useBirdCourses } from "@/lib/ratings";
import { searchCatalogue, suggestSpelling, type SearchHit } from "@/lib/search";
import { TOP_TEN } from "@/lib/term-details";

const SEASON = THIS_TERM.split(" ")[0]!.toLowerCase();
/** Tapping one types it, which also shows how searches can be worded. */
const IDEAS = [
  `Easy electives this ${SEASON}`,
  "No prerequisites",
  "Online",
  "Easy science",
  "Easy humanities",
  "Hardest courses",
];
const MOST_POPULAR: SearchHit[] = TOP_TEN.flatMap(([code]) => {
  const course = getCourse(code);
  return course ? [{ course }] : [];
});

function SearchResult({ hit, onSelect }: { hit: SearchHit; onSelect: (code: string) => void }) {
  const { course, why } = hit;
  return (
    <CommandItem
      value={course.code}
      onSelect={() => onSelect(course.code)}
      className="cursor-pointer flex-col items-start gap-1 rounded-xl"
    >
      <span className="flex w-full items-baseline gap-2.5">
        <span className="shrink-0 font-mega text-sm font-bold tracking-tight">{course.code}</span>
        <span className="min-w-0 flex-1 truncate text-sm">{course.title}</span>
      </span>
      {why && <span className="text-xs text-foreground/80">{why}</span>}
      <GlanceFacts course={course} />
    </CommandItem>
  );
}

function Idea({ label, onPick }: { label: string; onPick: (query: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onPick(label)}
      className="rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold transition hover:border-brand/60 hover:bg-brand/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 active:scale-[0.97]"
    >
      {label}
    </button>
  );
}

export function CommandPalette() {
  const { searchOpen, setSearchOpen, openPreview } = useCourseUI();
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { major } = useMajor();
  const program = getMajor(major);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(!searchOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen, setSearchOpen]);

  // A phone's keyboard covers the page instead of shrinking it, so the box is told what's left.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!searchOpen || !viewport) return;
    const root = document.documentElement;
    const fit = () => root.style.setProperty("--search-height", `${viewport.height}px`);
    fit();
    viewport.addEventListener("resize", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      root.style.removeProperty("--search-height");
    };
  }, [searchOpen]);

  // Both load the first time search opens, so matches can include them.
  const descriptions = useDescriptions(searchOpen);
  const professors = useProfessorNames(searchOpen);
  const { data: birdMentions } = useBirdCourses();
  const query = useDeferredValue(q);
  const searching = query.trim() !== "";
  const sources = useMemo(
    () => ({ descriptions, professors, birdMentions, birdThreshold: BIRD_COURSE_THRESHOLD }),
    [descriptions, professors, birdMentions],
  );
  const answer = useMemo(() => searchCatalogue(query, sources), [query, sources]);
  const hits = searching ? answer.hits : MOST_POPULAR;
  // The top result is always the one Enter opens, until an arrow key or the mouse picks another.
  const [picked, setPicked] = useState("");
  const selected = hits.some((h) => h.course.code === picked)
    ? picked
    : (hits[0]?.course.code ?? "");
  const nothing = searching && answer.hits.length === 0;
  const spelling = useMemo(() => (nothing ? suggestSpelling(query) : null), [nothing, query]);

  // New results start at the top, not wherever the last ones were scrolled to.
  useEffect(() => {
    list.current?.scrollTo({ top: 0 });
    setPicked("");
  }, [answer]);

  const pick = (text: string) => {
    setQ(text);
    input.current?.focus();
  };
  const open = (code: string) => {
    // The words stay in the box: opening search again goes back to these results.
    setSearchOpen(false);
    openPreview(code);
  };
  const ideas = program ? [`${program.core[0]} this ${SEASON}`, ...IDEAS] : IDEAS;

  return (
    <CommandDialog
      open={searchOpen}
      onOpenChange={(v) => {
        setSearchOpen(v);
        if (!v) setQ("");
      }}
      value={selected}
      onValueChange={setPicked}
    >
      <CommandInput
        ref={input}
        value={q}
        onValueChange={setQ}
        placeholder="Course, professor or “easy electives”"
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          // Fast typists press Enter before the results catch up: answer what they typed.
          if (e.key !== "Enter" || e.nativeEvent.isComposing || q === query) return;
          e.preventDefault();
          const top = searchCatalogue(q, sources, 1).hits[0];
          if (top) open(top.course.code);
        }}
      />
      <CommandList ref={list}>
        <p className="sr-only" role="status" aria-live="polite">
          {searching
            ? `${answer.total} course${answer.total === 1 ? "" : "s"} found`
            : `Most popular courses in ${THIS_TERM}`}
        </p>
        {!searching && (
          <div className="flex flex-wrap gap-2 px-3 pb-1 pt-4">
            {ideas.map((idea) => (
              <Idea key={idea} label={idea} onPick={pick} />
            ))}
          </div>
        )}
        {searching && !nothing && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 pb-1 pt-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {answer.total} course{answer.total === 1 ? "" : "s"}
            </span>
            {answer.understood.map((label) => (
              <span key={label} className="fact fact-understood">
                <Sparkles aria-hidden="true" />
                {label}
              </span>
            ))}
            {answer.note && <span className="w-full text-foreground/80">{answer.note}</span>}
          </p>
        )}
        {nothing ? (
          <div className="px-4 py-8 text-center">
            <p className="font-display text-lg font-bold">Nothing for “{query.trim()}”</p>
            {spelling ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Did you mean{" "}
                <button
                  type="button"
                  onClick={() => pick(spelling)}
                  className="font-semibold text-foreground underline decoration-brand decoration-2 underline-offset-4"
                >
                  {spelling}
                </button>
                ?
              </p>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Try a code like PSY100, a subject, a professor’s last name, or one of these.
              </p>
            )}
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {IDEAS.slice(0, 4).map((idea) => (
                <Idea key={idea} label={idea} onPick={pick} />
              ))}
            </div>
          </div>
        ) : (
          <CommandGroup heading={searching ? undefined : `Most popular in ${THIS_TERM}`}>
            {hits.map((hit) => (
              <SearchResult key={hit.course.code} hit={hit} onSelect={open} />
            ))}
          </CommandGroup>
        )}
        {answer.total > answer.hits.length && (
          <p className="px-4 pb-5 pt-2 text-center text-xs text-muted-foreground">
            Showing the first {answer.hits.length}. Add a word to narrow it down.
          </p>
        )}
      </CommandList>
    </CommandDialog>
  );
}
