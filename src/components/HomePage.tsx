import { TopNav } from "@/components/TopNav";
import { Hero } from "@/components/Hero";
import { ProgramPromptCard } from "@/components/ProgramPicker";
import { openProgramPicker } from "@/lib/program-picker";
import { CourseRail } from "@/components/CourseRail";
import { CreatorSection } from "@/components/CreatorSection";
import { FilterChips } from "@/components/FilterChips";
import { CinematicIntro } from "@/components/CinematicIntro";
import { Spotlight } from "@/components/Spotlight";
import { Marquee } from "@/components/Marquee";
import { FeatureBento } from "@/components/FeatureBento";
import { BracketBanner } from "@/components/BracketBanner";
import { FEATURES } from "@/lib/features";
import { TierView } from "@/components/TierView";
import { ArrowRight, ChevronDown, Star } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { BIRD_COURSE_THRESHOLD, useBirdCourses } from "@/lib/ratings";
import { COURSES, getRailsForMajor, getFeaturedDeckForMajor, type FilterId } from "@/lib/courses";
import { announce } from "@/lib/a11y";
import { getMajor } from "@/lib/majors";
import { useMajor } from "@/hooks/use-major";
import { Fragment, useEffect, useState, useMemo } from "react";

/** Rows a phone shows before "Show more". Wider screens always show them all. */
const PHONE_ROWS = 3;

export function HomePage() {
  const { major, hydrated } = useMajor();
  const currentMajor = getMajor(major);
  const [filter, setFilter] = useState<FilterId>("all");
  const [allRows, setAllRows] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash !== "#creator") return;
    const t = setTimeout(() => {
      document.getElementById("creator")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 200);
    return () => clearTimeout(t);
  }, [hydrated, currentMajor]);

  const rails = useMemo(() => getRailsForMajor(major, filter), [major, filter]);
  const deck = useMemo(() => getFeaturedDeckForMajor(major), [major]);
  const { data: birdMentions } = useBirdCourses();
  const studentBirds = useMemo(() => {
    const known = new Set(COURSES.map((c) => c.code));
    const codes = [...(birdMentions ?? [])]
      .filter(([code, n]) => n >= BIRD_COURSE_THRESHOLD && known.has(code))
      .sort((a, b) => b[1] - a[1])
      .map(([code]) => code);
    return codes.length === 0
      ? null
      : {
          title: "🪶 Students call these bird courses",
          blurb: "Courses that reviewers say are easy marks, based on what students wrote",
          codes,
        };
  }, [birdMentions]);
  const inMajorCount = rails[0]?.codes.length ?? 0;
  const moreRows = allRows ? 0 : rails.length - PHONE_ROWS;

  return (
    <div className="relative min-h-screen overflow-x-clip text-foreground">
      <CinematicIntro />
      <Spotlight />
      <TopNav />
      <Hero deck={deck} major={currentMajor?.name ?? "your program"} />
      <div className="hidden md:block">
        <Marquee />
      </div>

      <div className="px-6 pt-6 md:px-10 md:pt-10">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
          Your feed
        </p>
        <h2 className="mt-3 font-mega text-4xl font-extrabold leading-[0.95] md:text-6xl">
          Tonight's{" "}
          <span className="font-serif-accent text-gradient-brand text-[1.15em]">lineup.</span>
        </h2>
      </div>
      <FilterChips value={filter} onChange={setFilter} />
      {FEATURES.bracket && <BracketBanner />}

      {currentMajor && inMajorCount < 3 && (
        <div className="glass mx-6 mt-6 rounded-3xl border-brand/30 p-5 md:mx-10 md:p-7">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="text-xs font-semibold tracking-widest text-brand uppercase mb-1">
                {currentMajor.emoji} {currentMajor.name}
              </div>
              <h3 className="font-display text-xl md:text-2xl font-bold">
                We're still seeding the full {currentMajor.name} catalog.
              </h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
                A few core courses are in — plus universally-loved breadth picks below so you can
                still browse.
              </p>
            </div>
            <button
              onClick={openProgramPicker}
              className="text-xs font-semibold text-brand hover:text-brand-glow underline underline-offset-4"
            >
              Change program
            </button>
          </div>
        </div>
      )}

      <main className="relative mt-6 flex flex-col gap-6 pb-12 md:mt-8 md:gap-16 md:pb-24">
        {(filter === "bird" || filter === "danger") && <TierView key={filter} kind={filter} />}
        {filter !== "bird" && filter !== "danger" && rails.length === 0 && (
          <p className="px-6 md:px-10 text-sm text-muted-foreground">
            No courses match this filter for your program yet — try another chip.
          </p>
        )}
        {filter !== "bird" && filter !== "danger" && (
          <>
            {studentBirds && <CourseRail rail={studentBirds} index={0} gold />}
            {rails.map((r, index) => (
              <Fragment key={r.title}>
                <div className={!allRows && index >= PHONE_ROWS ? "max-md:hidden" : undefined}>
                  <CourseRail rail={r} index={index} progressive />
                </div>
                {index === 0 && <ProgramPromptCard />}
                {index === 1 && filter === "all" && <RatePrompt />}
              </Fragment>
            ))}
            {moreRows > 0 && (
              <div className="px-6 md:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setAllRows(true);
                    announce(`${moreRows} more row${moreRows === 1 ? "" : "s"} shown.`);
                  }}
                  className="glass flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-semibold transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                >
                  Show {moreRows} more row{moreRows === 1 ? "" : "s"}
                  <ChevronDown aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <FeatureBento />
      <CreatorSection />

      <footer className="relative overflow-hidden border-t border-white/[0.08] px-6 pt-10 md:px-10 md:pt-20">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-[1.5fr_1fr_1fr] md:gap-10">
          <div className="col-span-2 max-w-sm md:col-span-1">
            <p className="font-mega text-2xl font-bold leading-tight">
              Stop guessing. <span className="text-brand">Start watching</span> your degree come
              together.
            </p>
          </div>
          <nav
            aria-label="Footer"
            className="grid content-start gap-2 text-sm text-muted-foreground"
          >
            <span className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-foreground/60">
              Explore
            </span>
            <Link to="/" className="transition hover:text-foreground">
              Browse
            </Link>
            <Link to="/list" className="transition hover:text-foreground">
              My shortlist
            </Link>
            <Link to="/rate" className="transition hover:text-foreground">
              Rate your courses
            </Link>
            <Link to="/friends" className="transition hover:text-foreground">
              Friends
            </Link>
            <Link to="/achievements" className="transition hover:text-foreground">
              Achievements
            </Link>
          </nav>
          <nav
            aria-label="Support"
            className="grid content-start gap-2 text-sm text-muted-foreground"
          >
            <span className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-foreground/60">
              Info
            </span>
            <Link to="/help" className="transition hover:text-foreground">
              Help
            </Link>
            <Link to="/terms" className="transition hover:text-foreground">
              Terms
            </Link>
            <Link to="/privacy" className="transition hover:text-foreground">
              Privacy
            </Link>
            <Link to="/settings" className="transition hover:text-foreground">
              Settings
            </Link>
          </nav>
        </div>

        <div
          aria-hidden="true"
          className="footer-wordmark mt-10 select-none whitespace-nowrap text-center text-[11.2vw] md:mt-20"
        >
          COURSEFLIX
        </div>

        <div className="flex flex-wrap justify-between gap-2 border-t border-white/[0.08] py-6 text-xs text-neutral-500">
          <span>Courseflix · unofficial · built by Abood Awaida</span>
          <span>
            Course data from the UTM Academic Calendar. Ratings come only from student reviews. Not
            affiliated with UofT or Netflix.
          </span>
        </div>
      </footer>
    </div>
  );
}

/** Student ratings are what the site runs on, so ask people who have courses behind them. */
function RatePrompt() {
  return (
    <Link
      to="/rate"
      className="glass group mx-6 flex items-center gap-4 rounded-3xl p-4 transition hover:border-brand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 md:mx-10 md:gap-6 md:p-6"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand/15 text-brand md:h-14 md:w-14">
        <Star aria-hidden="true" className="h-6 w-6 fill-current" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-bold leading-tight md:text-2xl">
          Taken a few courses?
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">
          Rate them all on one page, four taps each.
        </span>
      </span>
      <ArrowRight
        aria-hidden="true"
        className="h-5 w-5 shrink-0 text-brand transition group-hover:translate-x-1"
      />
    </Link>
  );
}
