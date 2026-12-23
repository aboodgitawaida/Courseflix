import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, Search, Sparkles, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { readMajor, useMajor } from "@/hooks/use-major";
import { prefersReducedMotion } from "@/hooks/use-reveal";
import { saveYear, useYear, YEARS, yearLabel } from "@/hooks/use-year";
import { CATEGORY_META, MAJOR_CATEGORIES, MAJORS, getMajor, type Major } from "@/lib/majors";
import { announce } from "@/lib/a11y";
import { OPEN_PROGRAM_PICKER_EVENT, openProgramPicker } from "@/lib/program-picker";
import { normalize, subjectsCalled } from "@/lib/subject-names";

const PROMPT_DISMISSED_KEY = "courseflix.programPromptDismissed";

function tellThemItWorked(major: Major | null, year: number | null) {
  const message = major
    ? `Your lineup is ready: ${major.name}${year ? `, ${yearLabel(year).toLowerCase()}` : ""}.`
    : "Showing courses from all of UTM.";
  toast.success(major ? `${major.emoji} ${message}` : message);
  announce(message);
}

/** Programs whose name, area or subject matches, however a student would type it. */
function findPrograms(query: string): Major[] {
  const text = normalize(query);
  if (!text) return MAJORS;
  const subjects = subjectsCalled(text);
  return MAJORS.filter(
    (m) =>
      normalize(m.name).includes(text) ||
      normalize(m.category).includes(text) ||
      m.core.some((subject) => subjects.includes(subject) || subject.toLowerCase() === text),
  );
}

function YearButtons({ year, onPick }: { year: number | null; onPick: (year: number) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {YEARS.map((n) => {
        const active = year !== null && Math.min(year, 4) === n;
        return (
          <button
            key={n}
            type="button"
            onClick={() => onPick(n)}
            aria-pressed={active}
            className={`rounded-2xl border px-4 py-4 text-left transition active:scale-[0.97] ${
              active
                ? "border-brand bg-brand/15"
                : "border-white/[0.08] bg-white/[0.04] hover:border-brand/50 hover:bg-white/[0.07]"
            }`}
          >
            <span className="block font-mega text-2xl font-extrabold leading-none">
              {n}
              {n === 4 && "+"}
            </span>
            <span className="mt-1.5 block text-xs font-semibold text-muted-foreground">
              {yearLabel(n)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ProgramChip({
  major,
  active,
  onPick,
}: {
  major: Major;
  active?: boolean;
  onPick: (major: Major) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(major)}
      aria-pressed={active}
      className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-sm font-semibold transition active:scale-[0.97] ${
        active
          ? "border-brand bg-brand/15 text-foreground"
          : "border-white/[0.08] bg-white/[0.04] hover:border-brand/50 hover:bg-white/[0.07]"
      }`}
    >
      <span aria-hidden className="text-base leading-none">
        {major.emoji}
      </span>
      <span>{major.name}</span>
    </button>
  );
}

/** Top-bar button showing the current program; opens the picker sheet. */
export function ProgramButton() {
  const { major } = useMajor();
  const current = getMajor(major);
  return (
    <button
      type="button"
      onClick={openProgramPicker}
      aria-label={current ? `Program: ${current.name}. Change program` : "Pick your program"}
      className="flex h-9 min-w-0 max-w-[200px] items-center gap-1.5 rounded-full max-sm:ml-auto border border-white/[0.08] bg-white/[0.04] px-3 text-xs font-semibold backdrop-blur-md transition hover:border-brand/50 hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-white/30"
    >
      <span aria-hidden className="text-sm leading-none">
        {current?.emoji ?? "✨"}
      </span>
      {!current && <span className="sm:hidden">Program</span>}
      <span className="hidden min-w-0 truncate sm:block">
        {current?.name ?? "Pick your program"}
      </span>
      <ChevronDown aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    </button>
  );
}

/** Program, then year. Mounted once in the root layout. */
export function ProgramPickerSheet() {
  const { major, setMajor } = useMajor();
  const year = useYear();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // Set once a program is chosen, which moves on to the year.
  const [chosen, setChosen] = useState<Major | null>(null);

  useEffect(() => {
    const onOpen = () => {
      setChosen(null);
      setOpen(true);
    };
    window.addEventListener(OPEN_PROGRAM_PICKER_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_PROGRAM_PICKER_EVENT, onOpen);
  }, []);

  const groups = useMemo(() => {
    const found = findPrograms(query);
    return MAJOR_CATEGORIES.map((category) => ({
      category,
      majors: found.filter((m) => m.category === category),
    })).filter((g) => g.majors.length > 0);
  }, [query]);

  function finish(program: Major | null, theirYear: number | null) {
    setOpen(false);
    setQuery("");
    tellThemItWorked(program, theirYear);
  }

  function choose(next: Major | null) {
    const same = next !== null && next.id === major;
    setMajor(next?.id ?? null);
    // Tapping the program they already have is how to change the year.
    if (next && (same || year === null)) setChosen(next);
    else finish(next, year);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        // Closing at the year question still keeps the program.
        if (!value && chosen) finish(chosen, year);
        else setOpen(value);
        if (!value) setQuery("");
      }}
    >
      <DialogContent
        className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden rounded-3xl border-white/[0.08] p-0 max-sm:w-[calc(100%-1.5rem)] sm:max-w-2xl"
        onCloseAutoFocus={(e) => {
          // Straight to the result on the home page, instead of back to the button.
          const lineup = document.getElementById("lineup");
          if (!lineup || !readMajor()) return;
          e.preventDefault();
          lineup.focus({ preventScroll: true });
          lineup.scrollIntoView({
            behavior: prefersReducedMotion() ? "auto" : "smooth",
            block: "start",
          });
        }}
      >
        {chosen ? (
          <>
            <div className="p-5 pb-4 pr-12">
              <DialogTitle className="font-display text-2xl font-bold">
                {chosen.emoji} What year are you in?
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm text-muted-foreground">
                {chosen.name} courses for your year come first.
              </DialogDescription>
            </div>
            <div className="px-5 pb-5">
              <YearButtons
                year={year}
                onPick={(n) => {
                  saveYear(n);
                  finish(chosen, n);
                }}
              />
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] p-4">
              <button
                type="button"
                onClick={() => setChosen(null)}
                className="rounded-full px-3 py-2 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
              >
                ← Change program
              </button>
              <button
                type="button"
                onClick={() => finish(chosen, year)}
                className="rounded-full border border-white/[0.1] px-4 py-2 text-xs font-semibold transition hover:border-brand/50"
              >
                Skip
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="border-b border-white/[0.06] p-5 pb-4">
              <DialogTitle className="pr-8 font-display text-2xl font-bold">
                What are you studying?
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm text-muted-foreground">
                We’ll show what your program asks for first. Change it anytime.
              </DialogDescription>
              <label className="mt-4 flex h-12 items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3 focus-within:border-brand/60">
                <Search aria-hidden className="h-4 w-4 text-muted-foreground" />
                <span className="sr-only">Search programs</span>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Try psych, comp sci or accounting"
                  className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
                />
              </label>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {groups.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No program called “{query.trim()}”. Pick the closest one, or browse everything.
                </p>
              )}
              {groups.map(({ category, majors }) => (
                <section key={category}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                    {CATEGORY_META[category].emoji} {category}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {majors.map((m) => (
                      <ProgramChip key={m.id} major={m} active={m.id === major} onPick={choose} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] p-4">
              <span className="text-xs text-muted-foreground">
                {major ? "Tap your program again to change your year." : "Not sure yet?"}
              </span>
              <button
                type="button"
                onClick={() => choose(null)}
                className="shrink-0 rounded-full border border-white/[0.1] px-4 py-2.5 text-xs font-semibold transition hover:border-brand/50"
              >
                {major ? "Clear program" : "Just browsing"}
              </button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function readDismissed() {
  try {
    return localStorage.getItem(PROMPT_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Inline "make this feed yours" card for visitors without a program. Sits
 * inside the feed so new users see courses first and are never blocked.
 */
export function ProgramPromptCard() {
  const { major, setMajor, hydrated } = useMajor();
  const year = useYear();
  const [dismissed, setDismissed] = useState(true);
  // Picked in this card, so the year is asked here too.
  const [chosen, setChosen] = useState<Major | null>(null);
  const [category, setCategory] = useState<Major["category"] | null>(null);

  useEffect(() => setDismissed(readDismissed()), []);

  if (!hydrated || (major && !chosen) || dismissed) return null;

  function pick(program: Major) {
    setMajor(program.id);
    if (year === null) setChosen(program);
    else tellThemItWorked(program, year);
  }

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(PROMPT_DISMISSED_KEY, "1");
    } catch {
      // Dismissal only lasts this visit when storage is unavailable.
    }
  }

  const programs = category ? MAJORS.filter((m) => m.category === category) : [];

  return (
    <section
      aria-labelledby="program-prompt-title"
      className="glass relative mx-6 rounded-3xl border-brand/30 p-5 animate-fade-in-up md:mx-10 md:p-7"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-brand">
        <Sparkles aria-hidden className="h-3.5 w-3.5" /> Make this feed yours
      </p>
      <h3
        id="program-prompt-title"
        className="mt-2 pr-8 font-display text-2xl font-bold md:text-3xl"
      >
        {chosen
          ? `${chosen.emoji} And what year are you in?`
          : category
            ? `${CATEGORY_META[category].emoji} Which one?`
            : "What are you studying?"}
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {chosen
          ? `${chosen.name} courses for your year come first.`
          : "We’ll show what your program asks for, and what you can take now."}
      </p>

      {chosen && (
        <div className="mt-4 max-w-md">
          <YearButtons
            year={year}
            onPick={(n) => {
              saveYear(n);
              setChosen(null);
              tellThemItWorked(chosen, n);
            }}
          />
        </div>
      )}
      <div className={chosen ? "hidden" : "mt-4 flex flex-wrap gap-2"}>
        {category ? (
          <>
            {programs.map((m) => (
              <ProgramChip key={m.id} major={m} onPick={pick} />
            ))}
            <button
              type="button"
              onClick={() => setCategory(null)}
              className="rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-muted-foreground transition hover:text-foreground"
            >
              ← Back
            </button>
          </>
        ) : (
          <>
            {MAJOR_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className="flex items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2.5 text-sm font-semibold transition hover:border-brand/50 hover:bg-white/[0.07] active:scale-[0.97]"
              >
                <span aria-hidden className="text-base leading-none">
                  {CATEGORY_META[c].emoji}
                </span>
                {CATEGORY_META[c].short}
              </button>
            ))}
            <button
              type="button"
              onClick={openProgramPicker}
              className="rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-brand transition hover:text-brand-glow"
            >
              Search all programs →
            </button>
          </>
        )}
      </div>
    </section>
  );
}
