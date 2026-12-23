import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, MessageSquarePlus } from "lucide-react";
import { AgainRating, ReviewDetails, ScaleRating, StarRating } from "@/components/RatingControls";
import { useSound } from "@/hooks/use-sound";
import { getArt, getCourse } from "@/lib/courses";
import { isReady, type DraftRating } from "@/lib/rating-draft";
import { DIFFICULTY, WORKLOAD } from "@/lib/rating-words";
import { OFFLINE_SUBJECT_IMAGE, getCourseImage } from "@/lib/subject-images";

/** How long a finished card stays up, so the last tap is seen to land. */
const LINGER_MS = 450;

type Answers = Partial<Omit<DraftRating, "code">>;

/**
 * One course at a time, always in the same spot, so rating a dozen is a rhythm of taps rather
 * than a long form. Answering the last question moves on by itself.
 */
export function RateDeck({
  ratings,
  current,
  editing,
  onAnswer,
  onShow,
  onBack,
  onFinish,
}: {
  ratings: DraftRating[];
  current: string | null;
  /** Fixing one course from the last step, so finishing it goes straight back there. */
  editing: boolean;
  onAnswer: (code: string, answers: Answers) => void;
  onShow: (code: string) => void;
  onBack: () => void;
  onFinish: () => void;
}) {
  const at = Math.max(
    0,
    ratings.findIndex((r) => r.code === current),
  );
  const rating = ratings[at]!;
  const done = ratings.filter(isReady).length;
  const next = editing ? undefined : ratings.slice(at + 1).find((r) => !isReady(r));
  const previous = editing ? undefined : ratings[at - 1];

  // Have the next picture ready, so cards don't flash up blank.
  const nextImage = next && getCourseImage(getCourse(next.code)?.subject ?? "");
  useEffect(() => {
    if (nextImage) new Image().src = nextImage;
  }, [nextImage]);

  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="flex h-11 items-center justify-between gap-3 px-1 text-sm font-semibold">
        <span className="text-muted-foreground">
          {done} of {ratings.length} rated
        </span>
        {done > 0 && next && (
          <button
            type="button"
            onClick={onFinish}
            className="-mr-2 inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-brand transition hover:underline"
          >
            Post {done} now <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className={`mb-3 flex ${ratings.length > 24 ? "gap-px" : "gap-1"}`} aria-hidden="true">
        {ratings.map((r, i) => (
          <span
            key={r.code}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
              isReady(r) ? "bg-brand" : i === at ? "bg-foreground/70" : "bg-foreground/15"
            }`}
          />
        ))}
      </div>
      <RateCard
        key={rating.code}
        rating={rating}
        last={!next}
        onAnswer={(answers) => onAnswer(rating.code, answers)}
        onBack={() => (previous ? onShow(previous.code) : onBack())}
        onNext={() => (next ? onShow(next.code) : onFinish())}
      />
    </div>
  );
}

function RateCard({
  rating,
  last,
  onAnswer,
  onBack,
  onNext,
}: {
  rating: DraftRating;
  last: boolean;
  onAnswer: (answers: Answers) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const course = getCourse(rating.code)!;
  const { play } = useSound();
  const [details, setDetails] = useState(Boolean(rating.prof || rating.comment));
  const [leaving, setLeaving] = useState(false);
  const [image, setImage] = useState(() => getCourseImage(course.subject));
  const card = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // Arrow keys pick an answer on the way past it, so only taps and clicks move on by themselves.
  const tapped = useRef(false);
  const ready = isReady(rating);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    // Coming from a longer card, the top of this one can be above the screen.
    if ((card.current?.getBoundingClientRect().top ?? 0) < 0) card.current?.scrollIntoView();
    return () => window.clearTimeout(timer.current);
  }, []);

  function answer(answers: Answers) {
    onAnswer(answers);
    const finished = !ready && isReady({ ...rating, ...answers });
    play(finished ? "add" : "tick");
    if (!finished || !tapped.current || details) return;
    setLeaving(true);
    timer.current = window.setTimeout(onNext, LINGER_MS);
  }

  return (
    <article
      ref={card}
      data-eagle-review
      data-eagle-avoid
      onPointerDownCapture={() => (tapped.current = true)}
      onKeyDownCapture={() => (tapped.current = false)}
      // While it lingers, a second quick tap would land on the next course.
      className={`glass scroll-mt-20 overflow-hidden rounded-[2rem] duration-300 animate-in fade-in slide-in-from-right-6 motion-reduce:animate-none ${leaving ? "pointer-events-none" : ""}`}
    >
      <header
        className={`course-card-art relative flex h-24 items-end bg-gradient-to-br md:h-40 [@media(max-height:620px)]:h-18 ${getArt(course.subject).gradient}`}
      >
        <img
          src={image}
          alt=""
          decoding="async"
          onError={() => setImage(OFFLINE_SUBJECT_IMAGE)}
          className="absolute inset-0 h-full w-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
        <h2
          ref={heading}
          tabIndex={-1}
          className="relative w-full px-4 pb-3 outline-none md:px-6 md:pb-4"
        >
          <span className="block font-mega text-2xl font-black leading-none tracking-tight text-white md:text-4xl">
            {course.code}
          </span>{" "}
          <span className="mt-1.5 line-clamp-1 text-sm font-medium text-white/80 md:text-base">
            {course.title}
          </span>
        </h2>
        {leaving && (
          <span
            aria-hidden="true"
            className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-brand text-primary-foreground shadow-lg shadow-brand/40 duration-200 animate-in zoom-in-50 motion-reduce:animate-none"
          >
            <Check className="h-6 w-6" strokeWidth={3} />
          </span>
        )}
      </header>

      <div className="grid gap-4 p-4 pb-2 md:gap-6 md:p-6">
        <StarRating
          name={`${course.code}-overall`}
          value={rating.rating}
          onChange={(value) => answer({ rating: value })}
        />
        <ScaleRating
          label="Difficulty"
          words={DIFFICULTY}
          name={`${course.code}-difficulty`}
          value={rating.difficulty}
          onChange={(value) => answer({ difficulty: value })}
        />
        <ScaleRating
          label="Workload"
          words={WORKLOAD}
          name={`${course.code}-workload`}
          value={rating.workload}
          onChange={(value) => answer({ workload: value })}
        />
        <AgainRating
          name={`${course.code}-again`}
          value={rating.again}
          onChange={(value) => answer({ again: value })}
        />
        {details && (
          <ReviewDetails
            code={course.code}
            prof={rating.prof}
            comment={rating.comment}
            onChange={onAnswer}
          />
        )}

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Back
          </button>
          {!details && (
            <button
              type="button"
              onClick={() => setDetails(true)}
              className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted-foreground transition hover:text-foreground"
            >
              <MessageSquarePlus aria-hidden="true" className="h-4 w-4" /> Comment
            </button>
          )}
          <button
            type="button"
            onClick={onNext}
            className={`inline-flex h-11 items-center gap-1.5 rounded-full px-5 text-sm font-semibold transition ${
              ready
                ? "bg-brand text-primary-foreground shadow-lg shadow-brand/30 hover:bg-brand-glow"
                : "border border-white/[0.08] bg-white/[0.04] hover:border-brand/60"
            }`}
          >
            {last ? "Finish" : ready ? "Next" : "Skip"}
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
