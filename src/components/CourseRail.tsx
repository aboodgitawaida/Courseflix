import { useEffect, useRef, useState, memo, useMemo } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { getCourse, type Course } from "@/lib/courses";
import type { Rail } from "@/lib/feed";
import { CourseCard } from "./CourseCard";
import { CourseCardSkeleton } from "./CourseCardSkeleton";
import { useReveal } from "@/hooks/use-reveal";

const FIRST_BATCH = 6;
const NEXT_BATCH = 8;

export const CourseRail = memo(function CourseRail({
  rail,
  loading = false,
  index = 0,
  gold = false,
  danger = false,
  progressive = false,
}: {
  rail: Rail;
  loading?: boolean;
  index?: number;
  gold?: boolean;
  /** Red, horror-styled row for the danger zone. */
  danger?: boolean;
  /** Mount a few cards at first and the rest as the row is scrolled, for rows of 30+ cards. */
  progressive?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const scroll = (dir: 1 | -1) => {
    ref.current?.scrollBy({ left: dir * 320, behavior: "smooth" });
  };
  const courses = useMemo(
    () => rail.codes.map(getCourse).filter((c): c is Course => c !== undefined),
    [rail.codes],
  );

  const [shown, setShown] = useState(progressive ? FIRST_BATCH : courses.length);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const hasMore = progressive && shown < courses.length;
  useEffect(() => {
    const root = ref.current;
    const sentinel = sentinelRef.current;
    if (!hasMore || !root || !sentinel || typeof IntersectionObserver === "undefined") {
      if (hasMore) setShown(courses.length);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setShown((n) => n + NEXT_BATCH);
      },
      { root, rootMargin: "0px 700px 0px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, shown, courses.length]);

  const revealRef = useReveal<HTMLElement>();
  const number = String(index + 1).padStart(2, "0");

  return (
    <section
      ref={revealRef}
      className="rail-cv reveal relative"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div className="mb-1 flex items-end gap-4 px-6 md:gap-6 md:px-10">
        <span
          aria-hidden="true"
          className="text-outline hidden font-mega text-5xl font-black leading-[0.8] sm:block md:text-7xl"
        >
          {number}
        </span>
        <div
          className={`min-w-0 flex-1 border-b ${gold ? "border-amber-400/40" : danger ? "border-red-500/40" : "border-white/[0.08]"} pb-3`}
        >
          <h2
            className={
              danger
                ? "row-title-danger text-2xl md:text-4xl"
                : `font-display text-xl font-bold tracking-tight md:text-3xl ${gold ? "row-title-gold" : "text-white"}`
            }
          >
            {rail.title}
          </h2>
          {(rail.blurb || rail.link) && (
            <p className="mt-1 text-sm text-neutral-400">
              {rail.blurb}{" "}
              {rail.link && (
                <a
                  href={rail.link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="whitespace-nowrap font-semibold text-foreground/80 underline decoration-white/25 underline-offset-4 transition hover:decoration-brand"
                >
                  {rail.link.label}
                  <ArrowUpRight aria-hidden="true" className="ml-0.5 inline h-3.5 w-3.5" />
                </a>
              )}
            </p>
          )}
        </div>
        <span className="hidden shrink-0 pb-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground md:block">
          {courses.length} courses
        </span>
      </div>

      <div className="relative">
        <button
          onClick={() => scroll(-1)}
          aria-label={`Scroll ${rail.title} left`}
          className={`glass absolute left-3 top-1/2 z-[var(--z-rail)] hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full transition duration-300 md:grid ${hover ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-2"} hover:bg-brand hover:text-primary-foreground`}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          onClick={() => scroll(1)}
          aria-label={`Scroll ${rail.title} right`}
          className={`glass absolute right-3 top-1/2 z-[var(--z-rail)] hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full transition duration-300 md:grid ${hover ? "opacity-100 translate-x-0" : "opacity-0 translate-x-2"} hover:bg-brand hover:text-primary-foreground`}
        >
          <ChevronRight className="h-5 w-5" />
        </button>

        <div
          ref={ref}
          className="scroll-rail rail-fade flex gap-4 overflow-x-auto overflow-y-visible px-6 py-6 md:px-10"
        >
          {loading
            ? Array.from({ length: 6 }).map((_, i) => <CourseCardSkeleton key={`skeleton-${i}`} />)
            : courses.slice(0, shown).map((c, i) =>
                rail.ranked ? (
                  <div key={c.code} className="top-ten-item">
                    <span aria-hidden="true" className="top-ten-number">
                      {i + 1}
                    </span>
                    <CourseCard course={c} />
                  </div>
                ) : (
                  <CourseCard key={c.code} course={c} />
                ),
              )}
          {hasMore && <div ref={sentinelRef} aria-hidden="true" className="w-px shrink-0" />}
        </div>
      </div>
    </section>
  );
});
