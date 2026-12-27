import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, Copy, Link2, MessageCircle, Plus, Share2, Sparkles, X } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { PageBackdrop } from "@/components/PageBackdrop";
import { CourseRail } from "@/components/CourseRail";
import { GlanceFacts } from "@/components/CourseGlance";
import { KeyDates } from "@/components/KeyDates";
import { WeekPlan } from "@/components/WeekPlan";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getCourse, type Course } from "@/lib/courses";
import { getFeed } from "@/lib/feed";
import { runsThisTerm, THIS_TERM } from "@/lib/glance";
import { requirementRole } from "@/lib/program-requirements";
import { needText, readiness } from "@/lib/readiness";
import { useAuth } from "@/hooks/use-auth";
import { useCourseUI } from "@/hooks/use-course-ui";
import { useExclusions } from "@/hooks/use-exclusions";
import { useMajor } from "@/hooks/use-major";
import { useTaken } from "@/hooks/use-taken";
import { useFullCourses } from "@/hooks/use-timetable";
import { useYear } from "@/hooks/use-year";
import { useShortlist, useToggleShortlist } from "@/lib/ratings";
import { shortlistEvent } from "@/lib/eagle-reactions";
import { reactEagle } from "@/lib/study-eagle";
import { pageHead, siteUrl } from "@/lib/site";
import { FEATURES } from "@/lib/features";
import { copyText, shareLink } from "@/lib/share";
import { parseShortlistCodesWithStats, parseShortlistSearch } from "@/lib/validation";
import { QueryErrorState } from "@/components/QueryErrorState";
import { announce } from "@/lib/a11y";
import { ShareStoryButton } from "@/components/ShareStoryButton";
import { renderShortlistStory } from "@/lib/story-card";
import { getCourseImage } from "@/lib/subject-images";

export const Route = createFileRoute("/list")({
  validateSearch: parseShortlistSearch,

  head: () =>
    pageHead({
      title: "My plan",
      description:
        "Your UTM courses in one week that works, with live seats and professors. Share it with friends before you enrol on ACORN.",
      path: "/list",
      index: false,
    }),
  component: ListPage,
});

function ListPage() {
  const { ids } = Route.useSearch();
  const { signedIn, loading: authLoading } = useAuth();
  const { data: saved = [], isLoading, error: shortlistError, refetch } = useShortlist();
  const toggle = useToggleShortlist();

  const shared = !!ids;
  const onDevice = !shared && !signedIn && !authLoading;
  const { codes, skipped: skippedCount } = useMemo(() => {
    const raw: string[] = shared ? ids!.split(",") : (saved as string[]);
    return parseShortlistCodesWithStats(raw, (code) => Boolean(getCourse(code)));
  }, [shared, ids, saved]);

  const courses = useMemo(
    () => codes.map(getCourse).filter((c): c is Course => c !== undefined),
    [codes],
  );
  const now = useMemo(() => courses.filter((c) => runsThisTerm(c.code)), [courses]);
  const later = courses.filter((c) => !runsThisTerm(c.code));
  const shareUrl = siteUrl(`/list?ids=${encodeURIComponent(courses.map((c) => c.code).join(","))}`);
  const shareText = `My UTM course plan 👇\n${courses.map((c) => `• ${c.code} — ${c.title}`).join("\n")}\n\n${shareUrl}`;

  useEffect(() => {
    if (shared || !signedIn || isLoading || shortlistError) return;
    const event = shortlistEvent(courses.length);
    if (event) reactEagle(event, { count: courses.length });
  }, [courses.length, isLoading, shared, shortlistError, signedIn]);

  useEffect(() => {
    if (!shared && !authLoading && !isLoading && !shortlistError) {
      announce(`${courses.length} saved course${courses.length === 1 ? "" : "s"} loaded.`);
    }
  }, [authLoading, courses.length, isLoading, shared, shortlistError]);

  async function remove(code: string) {
    try {
      await toggle.mutateAsync({ code, saved: true });
      toast.success(`${code} removed`, {
        action: {
          label: "Undo",
          onClick: () => void toggle.mutateAsync({ code, saved: false }).catch(() => {}),
        },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Could not remove ${code}`);
    }
  }

  const [adding, setAdding] = useState(false);
  const missing = shared ? courses.filter((c) => !saved.includes(c.code)) : [];
  async function saveAll() {
    setAdding(true);
    try {
      for (const c of missing) await toggle.mutateAsync({ code: c.code, saved: false });
      toast.success(`${missing.length} added to your plan`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save them all");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-x-clip text-foreground">
      <PageBackdrop />
      <TopNav />

      <div className="relative mx-auto max-w-7xl px-5 pb-20 pt-6 sm:px-6 md:px-10 md:pt-10">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-brand">
              <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
              {shared ? "Shared plan" : "My plan"}
            </p>
            <h1 className="mt-2 font-mega text-[clamp(2.2rem,6vw,4.5rem)] font-black leading-[0.95] tracking-[-0.05em] animate-fade-in-up">
              {shared ? "A friend’s" : "My"}{" "}
              <span className="font-serif-accent text-gradient-brand pr-[0.05em] text-[1.12em] font-normal">
                plan.
              </span>
            </h1>
            <p className="mt-2 text-sm text-muted-foreground" role="status" aria-live="polite">
              {courses.length} course{courses.length === 1 ? "" : "s"}
              {courses.length > 0 && `, ${credits(courses)}`}
            </p>
          </div>
          {courses.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {shared && missing.length > 0 && (
                <button
                  type="button"
                  onClick={() => void saveAll()}
                  disabled={adding}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-primary-foreground transition hover:bg-brand-glow disabled:opacity-60"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  {adding ? "Saving…" : `Save ${missing.length} to my plan`}
                </button>
              )}
              {FEATURES.wrapped && (
                <Link
                  to="/wrapped"
                  search={shared ? { ids } : {}}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 text-sm font-semibold transition hover:border-brand/50"
                >
                  <Sparkles aria-hidden="true" className="h-4 w-4" /> Wrapped
                </Link>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 text-sm font-semibold transition hover:border-brand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60">
                  <Share2 aria-hidden="true" className="h-4 w-4" /> Share
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem
                    className="min-h-11"
                    onSelect={() =>
                      void shareLink({
                        title: "My UTM courses",
                        text: "Here’s what I’m thinking of taking at UTM",
                        url: shareUrl,
                      })
                    }
                  >
                    <Link2 className="mr-2 h-4 w-4" /> Send the link
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="min-h-11"
                    onSelect={() => void copyText(shareText, "Copied as text")}
                  >
                    <Copy className="mr-2 h-4 w-4" /> Copy as text
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild className="min-h-11">
                    <a
                      href={`https://www.reddit.com/r/UTM/submit?title=${encodeURIComponent("My UTM course plan")}&text=${encodeURIComponent(shareText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle className="mr-2 h-4 w-4" /> Post to r/UTM
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <ShareStoryButton
                label="Story"
                render={() => renderShortlistStory(courses, { shared })}
                fileName="courseflix-lineup.png"
              />
            </div>
          )}
        </div>

        {shared && skippedCount > 0 && (
          <p className="mt-3 max-w-2xl text-xs text-amber-200">
            {skippedCount} shared entr{skippedCount === 1 ? "y was" : "ies were"} skipped because
            {skippedCount === 1 ? " it was" : " they were"} invalid, unavailable, or duplicated.
          </p>
        )}

        {!shared && isLoading && (
          <div className="mt-8 space-y-3">
            <div className="h-20 animate-pulse rounded-2xl bg-primary/10" />
            <div className="h-20 animate-pulse rounded-2xl bg-primary/10" />
          </div>
        )}

        {!shared && !authLoading && !isLoading && courses.length === 0 && shortlistError && (
          <QueryErrorState message="Could not load your plan." onRetry={() => void refetch()} />
        )}

        {!shared && courses.length > 0 && <OnlyOneCounts codes={codes} />}
        {courses.length > 0 && (
          <div className="mt-7 grid items-start gap-8 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
            {now.length > 0 && (
              <>
                <Group
                  title={THIS_TERM}
                  courses={now}
                  onRemove={shared ? undefined : remove}
                  busy={toggle.isPending}
                />
                <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
                  <WeekPlan courses={now} own={!shared} />
                </div>
              </>
            )}
            <div className="min-w-0 space-y-8">
              {!shared && <KeyDates />}
              {later.length > 0 && (
                <Group
                  title={now.length > 0 ? "Not this term" : `Not in ${THIS_TERM}`}
                  courses={later}
                  onRemove={shared ? undefined : remove}
                  busy={toggle.isPending}
                />
              )}
              {onDevice && !isLoading && (
                <div className="rounded-3xl border border-white/10 bg-foreground/[0.03] p-5">
                  <h2 className="font-display text-xl font-bold tracking-tight">Keep this plan</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    It’s saved in this browser only. A free account keeps it on every device.
                  </p>
                  <Link
                    to="/auth"
                    search={{ redirect: "/list", mode: "signup" }}
                    className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-primary-foreground transition hover:bg-brand-glow"
                  >
                    Make a free account
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {!shared && !authLoading && !isLoading && courses.length === 0 && !shortlistError && (
        <NothingYet onDevice={onDevice} />
      )}
    </div>
  );
}

const credits = (courses: Course[]) => {
  const total = courses.reduce((sum, c) => sum + c.credits, 0);
  return `${total} credit${total === 1 || total === 0.5 ? "" : "s"}`;
};

function Group({
  title,
  courses,
  onRemove,
  busy,
}: {
  title: string;
  courses: Course[];
  onRemove?: (code: string) => Promise<void>;
  busy: boolean;
}) {
  const { openPreview } = useCourseUI();
  const { major } = useMajor();
  const { taken } = useTaken();
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>
        <span className="text-xs text-muted-foreground">{credits(courses)}</span>
      </div>
      <ul className="mt-3 space-y-2.5">
        {courses.map((c) => {
          const role = requirementRole(major, c.code);
          const ready = onRemove && taken.size > 0 ? readiness(c, taken) : null;
          return (
            <li
              key={c.code}
              className="flex items-stretch overflow-hidden rounded-2xl border border-white/10 bg-foreground/[0.03] transition hover:border-foreground/25"
            >
              <button
                type="button"
                onClick={() => openPreview(c.code)}
                className="flex min-w-0 flex-1 gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/70"
              >
                <img
                  src={getCourseImage(c.subject)}
                  alt=""
                  loading="lazy"
                  className="w-16 shrink-0 object-cover opacity-70 sm:w-24"
                />
                <span className="min-w-0 flex-1 py-3">
                  <span className="block font-mega text-base font-extrabold tracking-tight">
                    {c.code}
                  </span>
                  <span className="mb-2 mt-0.5 block text-sm leading-snug text-foreground/80">
                    {c.title}
                  </span>
                  <GlanceFacts course={c} />
                  {role && (
                    <span className="mt-2 block text-xs font-semibold text-emerald-300">
                      {role === "core" ? "Your major needs it" : "Counts for your major"}
                    </span>
                  )}
                  {ready?.state === "missing" && (
                    <span className="mt-2 block text-xs font-semibold text-amber-300">
                      You still need{" "}
                      {ready.needs
                        .map((need) => needText(need, 2))
                        .filter(Boolean)
                        .join(", and ") || "something first"}
                    </span>
                  )}
                </span>
              </button>
              {onRemove && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onRemove(c.code)}
                  aria-label={`Remove ${c.code}`}
                  className="grid w-12 shrink-0 place-items-center text-muted-foreground transition hover:bg-white/5 hover:text-foreground disabled:cursor-wait disabled:opacity-60"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Two courses that cover the same ground only give one credit, which is easy to miss. */
function OnlyOneCounts({ codes }: { codes: string[] }) {
  const { taken } = useTaken();
  const pairs = useExclusions(codes, taken);
  if (pairs.length === 0) return null;
  return (
    <div
      role="status"
      className="mt-6 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm leading-relaxed"
    >
      {pairs.map(([a, b]) => (
        <p key={a + b}>
          <strong className="font-semibold">
            Only one of {a} and {b} counts.
          </strong>{" "}
          {taken.has(b) ? `You’ve taken ${b}.` : "UTM lists them as exclusions of each other."}
        </p>
      ))}
    </div>
  );
}

/** An empty list is where people start, so it offers somewhere to start from. */
function NothingYet({ onDevice }: { onDevice: boolean }) {
  const { major } = useMajor();
  const year = useYear();
  const { taken } = useTaken();
  const full = useFullCourses();
  const rows = useMemo(
    () =>
      getFeed(major, { year, full, taken })
        .filter((row) => !row.ranked)
        .slice(0, 2),
    [major, year, full, taken],
  );
  return (
    <div className="relative -mt-10 pb-20">
      <div className="mx-auto max-w-7xl px-5 sm:px-6 md:px-10">
        <p className="max-w-xl text-base leading-relaxed text-foreground/80">
          Nothing here yet. Tap + on any course and we’ll check that your picks fit together in one
          week.
          {onDevice && (
            <>
              {" "}
              <Link
                to="/auth"
                search={{ redirect: "/list" }}
                className="font-semibold text-foreground underline decoration-brand decoration-2 underline-offset-4"
              >
                Sign in
              </Link>{" "}
              if you saved some before.
            </>
          )}
        </p>
      </div>
      <div className="mt-8 space-y-8">
        {rows.map((row, i) => (
          <CourseRail key={row.title} rail={row} index={i} progressive />
        ))}
      </div>
    </div>
  );
}
