import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { TopNav } from "@/components/TopNav";
import { CourseCard } from "@/components/CourseCard";
import { RatingSection } from "@/components/RatingSection";
import { ClassTimes } from "@/components/ClassTimes";
import { TermFact } from "@/components/CourseGlance";
import { LinkedCodes, PrereqTree } from "@/components/PrereqTree";
import { CourseFacts } from "@/components/CourseFacts";
import { ReadyCheck } from "@/components/ReadyCheck";
import { RedditNotes } from "@/components/RedditNotes";
import { FriendsOnCourse } from "@/components/FriendsOnCourse";
import { countUnlocks, getCourse, getRelatedCourses } from "@/lib/courses";
import { getCourseFacts } from "@/lib/course-facts";
import { loadRedditNotes } from "@/lib/reddit-notes";
import { getRedditOpinion } from "@/lib/reddit-signals";
import { useSaveCourse } from "@/hooks/use-save-course";
import { useCourseStats } from "@/lib/ratings";
import { OFFLINE_SUBJECT_IMAGE, getCourseImage } from "@/lib/subject-images";
import { calendarUrl } from "@/lib/links";
import {
  ArrowLeft,
  Plus,
  Check,
  Share2,
  GitCompare,
  GraduationCap,
  Star,
  ArrowUpRight,
  ExternalLink,
} from "lucide-react";
import { Spotlight } from "@/components/Spotlight";
import { useCourseUI } from "@/hooks/use-course-ui";
import { useMajor } from "@/hooks/use-major";
import { useReveal } from "@/hooks/use-reveal";
import { Burst } from "@/components/Burst";
import { useEffect, useState } from "react";
import { jsonLd, pageHead, siteUrl } from "@/lib/site";
import { redditSearchUrl, rmpUtmSearchUrl, timetableUrl } from "@/lib/links";
import {
  creditsLabel,
  entryNote,
  formatDay,
  isOnline,
  runsThisTerm,
  termNote,
  THIS_TERM,
} from "@/lib/glance";
import { requirementRole } from "@/lib/program-requirements";
import { parsePrereqs } from "@/lib/prereqs";
import { scheduleLabel } from "@/lib/schedule";
import { shareLink } from "@/lib/share";
import { TERMS, TIMETABLE_RETRIEVED } from "@/lib/term-offerings";
import { MIN_REVIEWS_TO_QUOTE, hasEnoughReviews, reviewCountLabel } from "@/lib/review-threshold";
import { loadClassTimes } from "@/lib/class-times";
import { loadDescriptions } from "@/lib/course-description";
import { recordSubjectInterest } from "@/lib/interest";
import { useCourseRarity } from "@/lib/course-rarity";
import { goldenEagle } from "@/lib/study-eagle";
import { RarityFx, RedditSays } from "@/components/RarityFx";

export const Route = createFileRoute("/course/$code")({
  loader: async ({ params }) => {
    const course = getCourse(params.code);
    if (!course) throw notFound();
    // Runs on the server for a first visit, so the browser gets this course's data and
    // not the files covering all of them.
    const [descriptions, { getCoursePeople }, times, { COURSE_RULES }, notes] = await Promise.all([
      loadDescriptions(),
      import("@/lib/course-people"),
      loadClassTimes(),
      import("@/lib/course-rules"),
      loadRedditNotes(course.code),
    ]);
    const [excludes = "", alongside = ""] = COURSE_RULES[course.code] ?? [];
    return {
      course,
      description: descriptions[course.code] ?? "",
      people: getCoursePeople(course.code),
      sections: times[THIS_TERM]?.[course.code] ?? [],
      excludes,
      alongside,
      notes,
      related: getRelatedCourses(course).map((c) => c.code),
    };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return pageHead({
        title: "Course not found",
        description: "That course code isn't in the UTM catalogue.",
        index: false,
      });
    }
    const { course, description } = loaderData;
    const path = `/course/${course.code}`;
    const page = pageHead({
      title: `${course.code}: ${course.title}`,
      description: description
        ? `${course.code} at UTM. ${description}`
        : `${course.code} ${course.title} at UTM: prerequisites, instructors and student reviews.`,
      path,
      type: "article",
    });
    return {
      ...page,
      scripts: [
        jsonLd({
          "@type": "Course",
          name: course.title,
          courseCode: course.code,
          description: description || `${course.code} ${course.title}`,
          url: siteUrl(path),
          numberOfCredits: course.credits,
          ...(course.prereqRaw ? { coursePrerequisites: course.prereqRaw } : {}),
          provider: {
            "@type": "CollegeOrUniversity",
            name: "University of Toronto Mississauga",
            sameAs: "https://www.utm.utoronto.ca",
          },
        }),
      ],
    };
  },
  notFoundComponent: () => (
    <div className="min-h-screen bg-background text-foreground">
      <TopNav />
      <div className="px-10 py-24 text-center">
        <h1 className="font-display text-4xl">Course not found</h1>
        <Link to="/" className="text-brand mt-4 inline-block">
          ← Back to browse
        </Link>
      </div>
    </div>
  ),
  component: CoursePage,
});

function CoursePage() {
  const { course, description, people, sections, excludes, alongside, notes, related } =
    Route.useLoaderData();
  const [c1, c2] = course.poster;
  const [imageSrc, setImageSrc] = useState(() =>
    // Blurred and dimmed behind the title, so a mid-size image looks the same.
    getCourseImage(course.subject).replace("w=400", "w=800"),
  );
  const bodyRef = useReveal<HTMLElement>();
  const relatedRef = useReveal<HTMLElement>();
  const schedule = scheduleLabel(course.code);

  const { data: stats } = useCourseStats(course.code);
  const { saved, toggleSaved } = useSaveCourse(course.code);
  const reviewCount = stats?.rating_count ?? 0;
  const quoted = hasEnoughReviews(stats) ? stats : null;
  const facts = getCourseFacts({
    reddit: getRedditOpinion(course.code),
    people,
    hours: course.hours,
    credits: course.credits,
    unlocks: countUnlocks(course.code),
  });
  const { major } = useMajor();
  const role = requirementRole(major, course.code);
  const { compare, toggleCompare } = useCourseUI();
  const comparing = compare.includes(course.code);
  const closed = entryNote(course.code);
  // "LEC0101" to whoever teaches it this term.
  const teachers = new Map<string, string[]>();
  for (const { name, teaching } of people)
    for (const section of teaching
      .filter((t) => t.term === (runsThisTerm(course.code) ? THIS_TERM : "Full year"))
      .flatMap((t) => t.sections))
      teachers.set(section, [...(teachers.get(section) ?? []), name]);
  const ratings = new Map(
    people.flatMap((p) => (p.rmp?.score ? [[p.name, p.rmp.score.rating] as const] : [])),
  );
  const said = Boolean(notes || getRedditOpinion(course.code));
  let step = 0;
  const number = () => String(++step).padStart(2, "0");
  const [burst, setBurst] = useState(0);
  const rarityInfo = useCourseRarity(course.code);
  const { rarity } = rarityInfo;
  // Opening a gold (bird) course makes him power up into gold.
  useEffect(() => {
    if (rarity === "gold") goldenEagle("birdCourse");
  }, [rarity, course.code]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("study-eagle-summarize", {
        detail: { course, context: "page", description },
      }),
    );
    recordSubjectInterest(course.subject);
  }, [course, description]);

  async function onShortlist() {
    if (await toggleSaved()) setBurst((n) => n + 1);
  }

  return (
    <div className="relative min-h-screen overflow-x-clip text-foreground">
      <Spotlight />
      <TopNav />

      <main>
        <section
          className={`relative isolate -mt-[4.25rem] overflow-hidden pt-[4.25rem] ${rarity ? `rarity-${rarity}` : ""}`}
        >
          <div
            className="absolute inset-0 -z-10 opacity-60"
            style={{ background: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)` }}
          />
          <img
            src={imageSrc}
            alt=""
            aria-hidden="true"
            fetchPriority="high"
            onError={() => setImageSrc(OFFLINE_SUBJECT_IMAGE)}
            className="hero-course-image absolute inset-0 -z-10 h-full w-full scale-105 object-cover opacity-40 blur-[2px]"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-background via-background/80 to-background/30" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-background via-background/40 to-background/20" />
          <div
            aria-hidden="true"
            className="mesh-blob -right-32 top-10 -z-10 h-[420px] w-[420px] bg-brand/20"
          />
          {rarity && (
            <div className="rfx-flat absolute inset-0 -z-10">
              <RarityFx rarity={rarity} />
            </div>
          )}

          <div className="relative px-6 pb-20 pt-6 md:px-10 md:pb-28 md:pt-14">
            <Link
              to="/"
              className="glass mb-7 md:mb-10 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium text-foreground/80 transition hover:-translate-x-0.5 hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" /> Browse
            </Link>
            <div className="relative z-20 flex flex-wrap items-center gap-2 animate-fade-in-up">
              <span className="rounded-full bg-brand px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-primary-foreground">
                {course.subject}
              </span>
              <RedditSays info={rarityInfo} code={course.code} size="lg" />
            </div>
            <h1 className="course-title mt-5 font-mega text-[clamp(2.8rem,9vw,8rem)] font-black leading-[0.9] tracking-[-0.05em]">
              <span className="word-mask">
                <span className="word-in" style={{ animationDelay: "0.1s" }}>
                  <span className={rarity ? "rarity-title" : undefined}>{course.code}</span>
                </span>
              </span>
            </h1>
            <p className="mt-4 max-w-3xl font-serif-accent text-3xl leading-tight text-foreground/90 animate-fade-in-up opacity-0 [animation-delay:0.3s] md:text-5xl">
              {course.title}
            </p>

            <div className="mt-6 flex flex-wrap gap-2 [&_.fact]:px-3 [&_.fact]:py-1.5 [&_.fact]:text-xs">
              <TermFact code={course.code} />
              {course.area !== course.subject && (
                <span className="fact">Counts as {course.area}</span>
              )}
              {course.credits > 0 && <span className="fact">{creditsLabel(course.credits)}</span>}
              {isOnline(course.code) && <span className="fact">Online</span>}
              {closed && <span className="fact fact-warn">{closed}</span>}
              {role && (
                <span className="fact fact-yours">
                  <Check aria-hidden="true" />
                  {role === "core" ? "Your major needs it" : "Counts for your major"}
                </span>
              )}
            </div>

            <div className="mt-8 flex flex-wrap gap-2 sm:gap-3 animate-fade-in-up opacity-0 [animation-delay:0.55s]">
              <span className="relative inline-flex">
                <button
                  onClick={onShortlist}
                  aria-pressed={saved}
                  className="shine inline-flex items-center gap-2 rounded-full bg-brand px-4 py-3.5 text-sm font-semibold sm:px-6 text-primary-foreground shadow-2xl shadow-brand/40 transition hover:bg-brand-glow active:scale-[0.98]"
                >
                  {saved ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {saved ? "In your plan" : "Add to my plan"}
                </button>
                <Burst trigger={burst} />
              </span>
              <button
                type="button"
                onClick={() => toggleCompare(course.code)}
                aria-pressed={comparing}
                className="glass inline-flex items-center gap-2 rounded-full px-4 py-3.5 text-sm font-semibold transition hover:border-brand/50 active:scale-[0.98] sm:px-5"
              >
                {comparing ? <Check className="h-4 w-4" /> : <GitCompare className="h-4 w-4" />}
                {comparing ? "Comparing" : "Compare"}
              </button>
              <button
                type="button"
                onClick={() =>
                  void shareLink({
                    title: course.code,
                    text: `${course.code}: ${course.title}`,
                    url: siteUrl(`/course/${course.code}`),
                  })
                }
                className="glass inline-flex items-center gap-2 rounded-full px-4 py-3.5 text-sm font-semibold transition hover:border-brand/50 active:scale-[0.98] sm:px-5"
              >
                <Share2 className="h-4 w-4" />
                <span className="max-sm:sr-only">Share</span>
              </button>
            </div>
          </div>
        </section>

        <section className="relative z-10 -mt-12 px-6 md:px-10">
          {quoted ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-eagle-avoid>
              <StatCard
                label="Overall"
                value={quoted.avg_rating.toFixed(1)}
                suffix="/5"
                fill={quoted.avg_rating / 5}
                accent
              />
              <StatCard
                label="Difficulty"
                value={quoted.avg_difficulty.toFixed(1)}
                suffix="/5"
                fill={quoted.avg_difficulty / 5}
              />
              <StatCard
                label="Workload"
                value={quoted.avg_workload.toFixed(1)}
                suffix="/5"
                fill={quoted.avg_workload / 5}
              />
              <StatCard
                label="Would take again"
                value={quoted.pct_would_take_again}
                suffix="%"
                fill={Number(quoted.pct_would_take_again) / 100}
              />
            </div>
          ) : (
            <CourseFacts facts={facts} reviewHref="#ratings" />
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            {quoted ? (
              `From ${reviewCountLabel(reviewCount)}.`
            ) : (
              <>
                {reviewCount > 0
                  ? `${reviewCountLabel(reviewCount)} so far. Averages appear after ${MIN_REVIEWS_TO_QUOTE}, so one opinion never decides a score.`
                  : `No student reviews yet. Averages appear after ${MIN_REVIEWS_TO_QUOTE}.`}{" "}
                <a href="#ratings" className="font-semibold text-brand hover:underline">
                  {reviewCount > 0 ? "Add yours" : "Write the first"}
                </a>
              </>
            )}
          </p>
        </section>

        <section
          ref={bodyRef}
          className="reveal mt-16 grid gap-10 px-6 md:mt-20 md:grid-cols-3 md:px-10"
        >
          <div className="space-y-14 md:col-span-2">
            <div>
              <SectionLabel n={number()}>About this course</SectionLabel>
              <p className="text-lg leading-relaxed text-foreground/80">{description}</p>
              <a
                href={calendarUrl(course.code)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-brand hover:underline"
              >
                {description.endsWith("…")
                  ? "Read the full description in the UTM calendar"
                  : "See the official UTM calendar entry"}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            {said && (
              <div>
                <SectionLabel n={number()}>What Reddit says</SectionLabel>
                <RedditNotes code={course.code} notes={notes} />
              </div>
            )}

            <div>
              <SectionLabel n={number()}>Times, profs and seats</SectionLabel>
              {sections.length > 0 ? (
                <ClassTimes
                  code={course.code}
                  raw={sections}
                  teachers={teachers}
                  ratings={ratings}
                />
              ) : (
                <p className="text-sm leading-relaxed text-foreground/80">
                  {runsThisTerm(course.code)
                    ? `Running in ${THIS_TERM}. Its times aren’t posted yet.`
                    : schedule
                      ? `${termNote(course.code).label}, so you can’t start it in ${THIS_TERM}.`
                      : "It isn’t on this year’s timetable, so nobody can take it right now."}
                </p>
              )}
            </div>

            <div>
              <SectionLabel n={number()}>Before and after</SectionLabel>
              <ReadyCheck code={course.code} />
              <PrereqTree code={course.code} />
              {/* The tree is a reading of this, so the calendar's own words stay beside it. */}
              {course.prereqRaw &&
                course.prereqRaw !== course.prereqs[0] &&
                parsePrereqs(course.prereqRaw) && (
                  <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                    In the calendar’s words: <LinkedCodes text={course.prereqRaw} />
                  </p>
                )}
              {(alongside || excludes) && (
                <dl className="mt-6 space-y-3 text-sm leading-relaxed text-foreground/80">
                  {alongside && (
                    <div>
                      <dt className="font-semibold text-foreground">Take it together with</dt>
                      <dd>
                        <LinkedCodes text={alongside} />
                      </dd>
                    </div>
                  )}
                  {excludes && (
                    <div>
                      <dt className="font-semibold text-foreground">
                        Doesn’t count if you’ve taken
                      </dt>
                      <dd>
                        <LinkedCodes text={excludes} />
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </div>

            <div id="ratings" className="scroll-mt-28">
              <RatingSection key={course.code} code={course.code} />
            </div>
          </div>

          <aside className="space-y-8 md:sticky md:top-24 md:self-start">
            <FriendsOnCourse code={course.code} />
            <div>
              <div className="flex items-center gap-2 mb-3">
                <GraduationCap className="h-5 w-5 text-brand" />
                <h3 className="font-display text-xl font-bold">Who teaches it</h3>
              </div>
              <div className="space-y-2">
                {people.length === 0 && (
                  <div className="glass rounded-2xl p-4 text-muted-foreground text-sm">
                    {schedule
                      ? "UTM hasn't named an instructor for this course yet."
                      : `This course isn't on the ${[...TERMS].reverse().join(" or ")} timetable.`}
                  </div>
                )}
                {people.map((p) => (
                  <div key={p.name} className="glass rounded-2xl p-4">
                    {(() => {
                      const { rmp } = p;
                      const score = rmp?.score;
                      return (
                        <>
                          <div className="flex items-center justify-between">
                            <div className="font-semibold">{p.name}</div>
                            <div className="flex items-center gap-2 text-xs font-semibold">
                              {score && (
                                <span
                                  className="flex items-center gap-1 text-amber-400"
                                  title={`${score.rating.toFixed(1)} out of 5`}
                                >
                                  <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                                  {score.rating.toFixed(1)}/5 RMP
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="mt-2 text-xs text-muted-foreground">
                            {p.teaching.map((t) => (
                              <div key={t.term}>
                                <span className="font-semibold text-brand">{t.term}</span> ·{" "}
                                {t.sections.join(", ")}
                              </div>
                            ))}
                          </div>
                          {rmp ? (
                            <div className="mt-2 space-y-1">
                              {!/mississauga/i.test(rmp.institution) && (
                                <div className="text-xs text-muted-foreground">
                                  {rmp.institution}
                                </div>
                              )}
                              <a
                                href={rmp.profileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex py-1.5 text-xs text-foreground/80 underline decoration-foreground/25 underline-offset-4 transition hover:decoration-brand"
                              >
                                {score
                                  ? `${score.reviewCount} review${score.reviewCount === 1 ? "" : "s"} on Rate My Professors, ${formatDay(score.retrievedAt)}`
                                  : "View on Rate My Professors"}
                              </a>
                            </div>
                          ) : (
                            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                              <a
                                href={rmpUtmSearchUrl(p.name)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-muted-foreground hover:text-brand hover:underline"
                              >
                                Find them on Rate My Professors
                              </a>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ))}
                {people.length > 0 && (
                  <a
                    href={timetableUrl(course.code)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 py-1 text-xs text-brand hover:underline"
                  >
                    As of {formatDay(TIMETABLE_RETRIEVED)}. Check the live timetable{" "}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            <div>
              <h3 className="font-display text-xl font-bold mb-3">Where this comes from</h3>
              <div className="space-y-2">
                {[
                  {
                    label: "UTM Academic Calendar",
                    href: calendarUrl(course.code),
                  },
                  {
                    label: "U of T Timetable Builder",
                    href: timetableUrl(course.code),
                  },
                  {
                    label: `r/UTM posts about ${course.code}`,
                    href: redditSearchUrl(course.code),
                  },
                ].map((l) => (
                  <a
                    key={l.label}
                    href={l.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="glass group flex items-center justify-between gap-2 rounded-2xl p-4 text-sm font-medium transition hover:border-brand/50 hover:text-brand"
                  >
                    {l.label}
                    <ArrowUpRight className="h-4 w-4 shrink-0 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </a>
                ))}
              </div>
            </div>
          </aside>
        </section>

        <section ref={relatedRef} className="reveal mt-24 pb-28">
          <div className="mb-2 px-6 md:px-10">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
              Because you're looking at {course.code}
            </p>
            <h2 className="mt-3 font-mega text-3xl font-extrabold leading-[0.95] md:text-5xl">
              More{" "}
              <span className="font-serif-accent text-gradient-brand text-[1.15em]">
                like this.
              </span>
            </h2>
          </div>
          <div className="scroll-rail rail-fade flex gap-4 overflow-x-auto px-6 pb-4 pt-6 md:px-10">
            {related.map((code) => {
              const c = getCourse(code);
              return c && <CourseCard key={code} course={c} />;
            })}
          </div>
        </section>
      </main>
    </div>
  );
}

function SectionLabel({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end gap-4 border-b border-white/[0.08] pb-3">
      <span
        aria-hidden="true"
        data-number={n}
        className="text-outline font-mega text-4xl font-black leading-[0.8] before:content-[attr(data-number)]"
      />
      <h2 className="font-display text-2xl font-bold tracking-tight md:text-3xl">{children}</h2>
    </div>
  );
}

function StatCard({
  label,
  value,
  suffix,
  fill,
  accent,
}: {
  label: string;
  value: number | string;
  suffix: string;
  fill: number;
  accent?: boolean;
}) {
  return (
    <div
      className={`glass relative overflow-hidden rounded-3xl p-5 ${accent ? "border-brand/40" : ""}`}
    >
      {accent && (
        <div
          aria-hidden="true"
          className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand/25 blur-2xl"
        />
      )}
      <div className="relative text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </div>
      <div
        className={`relative mt-2 font-mega text-3xl font-black md:text-4xl ${accent ? "text-brand" : "text-foreground"}`}
      >
        {value}
        <span className="ml-0.5 font-sans text-base font-semibold text-muted-foreground">
          {suffix}
        </span>
      </div>
      <div className="relative mt-4 h-1 overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-brand to-brand-2"
          style={{ width: `${Math.max(0, Math.min(1, fill)) * 100}%` }}
        />
      </div>
    </div>
  );
}
