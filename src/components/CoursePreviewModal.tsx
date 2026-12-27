import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Copy, ExternalLink, GitCompare, Plus, Star } from "lucide-react";
import { CourseFacts } from "@/components/CourseFacts";
import { TermFact } from "@/components/CourseGlance";
import { PrereqTree } from "@/components/PrereqTree";
import { ReadyCheck } from "@/components/ReadyCheck";
import { RarityFx, RedditSays } from "@/components/RarityFx";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useCoursePeople } from "@/hooks/use-course-people";
import { useCourseUI } from "@/hooks/use-course-ui";
import { useMajor } from "@/hooks/use-major";
import { useSaveCourse } from "@/hooks/use-save-course";
import { formatMeetings, sectionsOf, useClassTimes } from "@/lib/class-times";
import { useCourseDescription } from "@/lib/course-description";
import { getCourseFacts } from "@/lib/course-facts";
import { useCourseRarity } from "@/lib/course-rarity";
import { countUnlocks, getArt, getCourse, type Course } from "@/lib/courses";
import { creditsLabel, entryNote, isOnline, runsThisTerm, THIS_TERM } from "@/lib/glance";
import { recordSubjectInterest } from "@/lib/interest";
import { calendarUrl } from "@/lib/links";
import { requirementRole } from "@/lib/program-requirements";
import { useCourseStats } from "@/lib/ratings";
import { getRedditOpinion } from "@/lib/reddit-signals";
import { hasEnoughReviews, reviewCountLabel } from "@/lib/review-threshold";
import { copyText } from "@/lib/share";
import { goldenEagle } from "@/lib/study-eagle";
import { OFFLINE_SUBJECT_IMAGE, getCourseImage } from "@/lib/subject-images";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#121216]";

export function CoursePreviewModal() {
  const { previewCode, closePreview } = useCourseUI();
  const course = previewCode ? getCourse(previewCode) : undefined;
  // Opening a gold (bird) course makes him power up into gold.
  const { rarity } = useCourseRarity(course?.code ?? "");
  const goldCode = course?.code;
  useEffect(() => {
    if (rarity === "gold" && goldCode) goldenEagle("birdCourse");
  }, [rarity, goldCode]);

  useEffect(() => {
    if (course) recordSubjectInterest(course.subject);
  }, [course]);

  return (
    <Dialog open={Boolean(course)} onOpenChange={(v) => !v && closePreview()}>
      <DialogContent
        data-eagle-avoid
        className="preview-dialog max-w-3xl overflow-hidden border-white/10 bg-[#121216] p-0 shadow-2xl shadow-brand/10 sm:rounded-[2rem]"
        // The Study Eagle and messages sit above the preview; tapping one shouldn't count as a click outside that closes the preview.
        onInteractOutside={(event) => {
          if (
            (event.target as Element | null)?.closest?.(
              ".study-eagle, .study-eagle-tuck, .study-eagle-panel, [data-sonner-toaster]",
            )
          ) {
            event.preventDefault();
          }
        }}
        // Esc inside the eagle's chat closes the chat, not the preview.
        onEscapeKeyDown={(event) => {
          if (document.activeElement?.closest?.(".study-eagle-panel")) event.preventDefault();
        }}
      >
        {/* Keyed, so following a prerequisite starts the next course from the top. */}
        {course && <Preview key={course.code} course={course} onClose={closePreview} />}
      </DialogContent>
    </Dialog>
  );
}

function Preview({ course, onClose }: { course: Course; onClose: () => void }) {
  const { major } = useMajor();
  const { saved, toggleSaved, saving } = useSaveCourse(course.code);
  const description = useCourseDescription(course.code);
  const { data: stats } = useCourseStats(course.code);
  const rarityInfo = useCourseRarity(course.code);
  const { rarity } = rarityInfo;
  const art = getArt(course.subject);
  const [imageSrc, setImageSrc] = useState(() => getCourseImage(course.subject));
  const people = useCoursePeople(course.code);
  const quoted = hasEnoughReviews(stats) ? stats : null;
  const reviewCount = stats?.rating_count ?? 0;
  const role = requirementRole(major, course.code);
  const closed = entryNote(course.code);
  const { compare, toggleCompare } = useCourseUI();
  const comparing = compare.includes(course.code);

  return (
    <div className="flex max-h-[inherit] flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          className={`preview-art relative isolate flex min-h-52 flex-col justify-end bg-gradient-to-br px-5 pb-4 pt-14 sm:min-h-72 sm:px-7 ${art.gradient} ${rarity ? `rarity-${rarity}` : ""}`}
        >
          <img
            src={imageSrc}
            alt=""
            decoding="async"
            onError={() => setImageSrc(OFFLINE_SUBJECT_IMAGE)}
            className="absolute inset-0 -z-10 h-full w-full object-cover opacity-35"
          />
          {rarity && (
            <div className="rfx-flat absolute inset-0 -z-10">
              <RarityFx rarity={rarity} />
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 -z-10 h-4/5 bg-gradient-to-t from-[#121216] via-[#121216]/70 to-transparent" />
          <RedditSays info={rarityInfo} code={course.code} size="lg" className="mb-3 self-start" />
          <DialogTitle
            className={`font-mega text-4xl font-black tracking-[-0.05em] md:text-6xl ${rarity ? "rarity-title" : ""}`}
          >
            {course.code}
          </DialogTitle>
          <DialogDescription className="mt-1 text-lg font-medium leading-snug text-white/90">
            {course.title}
          </DialogDescription>
        </div>

        <div className="space-y-6 px-5 pb-7 pt-1 sm:px-7">
          <div className="flex flex-wrap items-center gap-1.5">
            <TermFact code={course.code} />
            <span className="fact">{course.area}</span>
            {course.credits > 0 && <span className="fact">{creditsLabel(course.credits)}</span>}
            {isOnline(course.code) && <span className="fact">Online</span>}
            {closed && <span className="fact fact-warn">{closed}</span>}
            {role && (
              <span className="fact fact-yours">
                <Check aria-hidden="true" />
                {role === "core" ? "Your major needs it" : "Counts for your major"}
              </span>
            )}
            {reviewCount > 0 && (
              <span className="fact">
                <Star aria-hidden="true" className="fill-current text-brand" />
                {quoted
                  ? `${quoted.avg_rating.toFixed(1)}/5 from ${reviewCountLabel(reviewCount)}`
                  : reviewCountLabel(reviewCount)}
              </span>
            )}
          </div>

          <p className="min-h-[3lh] text-[15px] leading-relaxed text-foreground/80">
            {description}
          </p>

          <CourseFacts
            compact
            facts={getCourseFacts({
              reddit: getRedditOpinion(course.code),
              people: people ?? [],
              hours: course.hours,
              credits: course.credits,
              unlocks: countUnlocks(course.code),
            })}
          />

          <div className="grid gap-6 sm:grid-cols-2">
            <Teachers people={people} />
            <Times code={course.code} />
          </div>

          <div>
            <h3 className="mb-3 font-display text-lg font-bold">Before and after</h3>
            <ReadyCheck code={course.code} />
            <PrereqTree code={course.code} />
          </div>

          <a
            href={calendarUrl(course.code)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-sm py-1 text-sm text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70"
          >
            Official UTM calendar entry <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Always in reach, however long the course is. */}
      <div className="flex shrink-0 items-center gap-2 border-t border-white/10 bg-[#121216] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-7 sm:pb-3">
        <button
          type="button"
          onClick={() => void toggleSaved()}
          disabled={saving}
          aria-pressed={saved}
          className={`shine inline-flex min-h-12 flex-[1.35] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-brand px-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-brand/30 transition hover:bg-brand-glow active:scale-[0.98] sm:flex-none sm:px-6 ${FOCUS}`}
        >
          {saved ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {saved ? "In your plan" : "Add to my plan"}
        </button>
        <Link
          to="/course/$code"
          params={{ code: course.code }}
          onClick={onClose}
          className={`inline-flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-3 text-sm font-semibold transition hover:border-brand/50 active:scale-[0.98] sm:flex-none sm:px-6 ${FOCUS}`}
        >
          Full page <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
        <button
          type="button"
          onClick={() => {
            toggleCompare(course.code);
            // Back to browsing, where the bar shows what's been picked so far.
            if (!comparing && compare.length < 3) onClose();
          }}
          aria-pressed={comparing}
          aria-label={`${comparing ? "Stop comparing" : "Compare"} ${course.code}`}
          title="Compare"
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border transition hover:border-brand/50 sm:ml-auto ${comparing ? "border-brand bg-brand/20" : "border-white/15 bg-white/5"} ${FOCUS}`}
        >
          <GitCompare className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => void copyText(course.code, `${course.code} copied. Paste it into ACORN.`)}
          aria-label={`Copy ${course.code} for ACORN`}
          title="Copy code for ACORN"
          className={`hidden h-12 w-12 shrink-0 place-items-center rounded-full border border-white/15 bg-white/5 transition hover:border-brand/50 sm:grid ${FOCUS}`}
        >
          <Copy className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

const MOST_TEACHERS = 3;

function Teachers({ people }: { people: ReturnType<typeof useCoursePeople> }) {
  const now = people?.filter((p) => p.teaching.some((t) => t.term === THIS_TERM)) ?? [];
  const shown = (now.length > 0 ? now : (people ?? [])).slice(0, MOST_TEACHERS);
  const more = (now.length > 0 ? now : (people ?? [])).length - shown.length;
  return (
    <div>
      <h3 className="font-display text-lg font-bold">Who teaches it</h3>
      <ul className="mt-2 space-y-1.5 text-sm">
        {shown.map((p) => (
          <li key={p.name} className="flex items-baseline justify-between gap-3">
            <span>{p.name}</span>
            {p.rmp?.score && (
              <span className="shrink-0 text-xs font-semibold text-amber-300">
                {p.rmp.score.rating.toFixed(1)}/5
                <span className="font-normal text-muted-foreground"> on RMP</span>
              </span>
            )}
          </li>
        ))}
        {more > 0 && <li className="text-xs text-muted-foreground">+{more} more</li>}
        {people?.length === 0 && (
          <li className="text-muted-foreground">Nobody named on the timetable yet</li>
        )}
        {!people && <li className="h-5 w-2/3 animate-pulse rounded bg-white/10" />}
      </ul>
    </div>
  );
}

const MOST_TIMES = 3;

function Times({ code }: { code: string }) {
  const running = runsThisTerm(code);
  const { data: times } = useClassTimes(running);
  const sections = sectionsOf(times, THIS_TERM, code);
  const main = sections.filter((s) => s.kind === (sections[0]?.kind ?? "LEC"));
  const more = main.length - MOST_TIMES;
  return (
    <div>
      <h3 className="font-display text-lg font-bold">When it meets</h3>
      <ul className="mt-2 space-y-1.5 text-sm">
        {!running && <li className="text-muted-foreground">Not this term</li>}
        {running && !times && <li className="h-5 w-2/3 animate-pulse rounded bg-white/10" />}
        {running && times && main.length === 0 && (
          <li className="text-muted-foreground">Times not posted yet</li>
        )}
        {main.slice(0, MOST_TIMES).map((s) => (
          <li key={s.name}>
            {s.meetings.length > 0
              ? formatMeetings(s.meetings)
              : s.online
                ? "Online, no set times"
                : "Time not posted yet"}
          </li>
        ))}
        {more > 0 && (
          <li className="text-xs text-muted-foreground">
            +{more} more time{more === 1 ? "" : "s"} on the full page
          </li>
        )}
      </ul>
    </div>
  );
}
