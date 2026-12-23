import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Send, Star } from "lucide-react";
import { toast } from "sonner";
import { ReviewDetails } from "@/components/RatingControls";
import { getCourse } from "@/lib/courses";
import { isReady, type DraftRating, type ReadyRating } from "@/lib/rating-draft";
import { DIFFICULTY, WORKLOAD } from "@/lib/rating-words";
import { useAllCourseStats } from "@/lib/ratings";
import { MIN_REVIEWS_TO_QUOTE } from "@/lib/review-threshold";
import { siteUrl } from "@/lib/site";

/** Ticked or rated here, but this account had rated them before, so those reviews were kept. */
export function AlreadyRated({ codes }: { codes: string[] }) {
  const one = codes.length === 1;
  return (
    <p className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4 text-sm text-muted-foreground">
      You had already rated {codes.join(", ")}, so{" "}
      {one ? "that review stays as it is" : "those reviews stay as they are"}. You can change{" "}
      {one ? "it" : "them"} in{" "}
      <Link to="/reviews" className="font-semibold text-brand hover:underline">
        My reviews
      </Link>
      .
    </p>
  );
}

/** Step three: a last look, with room to add a comment, before anything is posted. */
export function RatePost({
  ratings,
  blocked,
  onAnswer,
  onRemove,
  onRate,
}: {
  ratings: DraftRating[];
  /** Why a rating was held back, by course. */
  blocked: Record<string, string>;
  onAnswer: (code: string, answers: { prof?: string; comment?: string }) => void;
  onRemove: (code: string) => void;
  /** Opens a course's card, to finish it (or change it, when `editing`). */
  onRate: (code: string, editing: boolean) => void;
}) {
  const ready = ratings.filter(isReady);
  const unfinished = ratings.filter((r) => !isReady(r));
  return (
    <div className="grid grid-cols-1 gap-6">
      {ready.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start">
          {ready.map((r) => (
            <ReadyRow
              key={r.code}
              rating={r}
              problem={blocked[r.code]}
              onAnswer={(answers) => onAnswer(r.code, answers)}
              onEdit={() => onRate(r.code, true)}
              onRemove={() => onRemove(r.code)}
            />
          ))}
        </ul>
      )}
      {unfinished.length > 0 && (
        <section aria-labelledby="unfinished">
          <h2 id="unfinished" className="mb-3 font-display text-xl font-bold">
            Still to rate
          </h2>
          <div className="flex flex-wrap gap-2">
            {unfinished.map((r) => (
              <button
                key={r.code}
                type="button"
                onClick={() => onRate(r.code, false)}
                className="h-11 rounded-full border border-white/[0.08] bg-white/[0.04] px-4 text-sm font-semibold transition hover:border-brand/60"
              >
                <span className="sr-only">Rate </span>
                {r.code}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ReadyRow({
  rating,
  problem,
  onAnswer,
  onEdit,
  onRemove,
}: {
  rating: ReadyRating;
  problem?: string;
  onAnswer: (answers: { prof?: string; comment?: string }) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { code, prof, comment } = rating;
  const [details, setDetails] = useState(false);
  const writing = details || Boolean(problem);
  const action =
    "h-11 rounded-full px-3 text-sm font-semibold text-muted-foreground transition hover:text-foreground";
  return (
    <li
      className={`min-w-0 rounded-3xl border bg-white/[0.04] p-4 pb-2 ${problem ? "border-brand" : "border-white/[0.08]"}`}
      data-eagle-review={writing ? "" : undefined}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">{code}</p>
          <p className="truncate text-sm text-muted-foreground">{getCourse(code)?.title}</p>
        </div>
        <span
          role="img"
          aria-label={`${rating.rating} out of 5 stars`}
          className="flex shrink-0 gap-0.5 pt-1 text-brand"
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              aria-hidden="true"
              className={`h-4 w-4 ${n <= rating.rating ? "fill-current" : "opacity-30"}`}
            />
          ))}
        </span>
      </div>
      <p className="mt-2 text-sm">
        {DIFFICULTY[rating.difficulty - 1]} · {WORKLOAD[rating.workload - 1]?.toLowerCase()}{" "}
        workload · {rating.again ? "would" : "wouldn't"} take it again
      </p>
      {problem && (
        <p role="alert" className="mt-2 text-sm font-semibold text-brand">
          Not posted yet. {problem}
        </p>
      )}
      {writing ? (
        <div className="mt-3">
          <ReviewDetails code={code} prof={prof} comment={comment} onChange={onAnswer} />
        </div>
      ) : (
        (prof || comment) && (
          <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
            {[prof, comment && `“${comment}”`].filter(Boolean).join(": ")}
          </p>
        )
      )}
      <div className="-mx-3 mt-1 flex">
        <button type="button" onClick={onEdit} className={action}>
          Edit <span className="sr-only">{code}</span>
        </button>
        {!problem && (
          <button type="button" onClick={() => setDetails(!details)} className={action}>
            {details ? "Done" : prof || comment ? "Edit comment" : "Add a comment"}{" "}
            <span className="sr-only">on {code}</span>
          </button>
        )}
        <button type="button" onClick={onRemove} className={`${action} ml-auto`}>
          Remove <span className="sr-only">{code}</span>
        </button>
      </div>
    </li>
  );
}

const SHARE_TEXT =
  "Rate the UTM courses you've taken. It's four taps each and helps people choose:";

/** After posting: what it did for each course, and an easy way to pass the page on. */
export function RateDone({ codes }: { codes: string[] }) {
  const { data: stats } = useAllCourseStats();

  async function share() {
    const url = siteUrl("/rate");
    try {
      if (navigator.share) {
        await navigator.share({ text: SHARE_TEXT, url });
      } else {
        await navigator.clipboard.writeText(`${SHARE_TEXT} ${url}`);
        toast.success("Copied. Paste it in your group chat.");
      }
    } catch (error) {
      // Closing the share sheet isn't a failure.
      if (error instanceof Error && error.name === "AbortError") return;
      toast.error(`Couldn't share it. The link is ${url}`);
    }
  }

  return (
    <div className="grid gap-6">
      <section className="glass rounded-3xl border-brand/30 p-5 md:p-7">
        <h2 className="font-display text-xl font-bold md:text-2xl">Know someone who took these?</h2>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          A course shows its score once {MIN_REVIEWS_TO_QUOTE} students have rated it. Send this
          page to a classmate or your group chat to get there faster.
        </p>
        <button
          type="button"
          onClick={() => void share()}
          className="shine mt-4 inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-primary-foreground shadow-lg shadow-brand/30 transition hover:bg-brand-glow"
        >
          <Send aria-hidden="true" className="h-4 w-4" /> Send to a classmate
        </button>
      </section>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" data-eagle-avoid>
        {codes.map((code) => {
          // The new totals can take a moment to load; this person's own rating always counts.
          const count = Math.max(1, stats?.get(code)?.rating_count ?? 1);
          const missing = MIN_REVIEWS_TO_QUOTE - count;
          return (
            <li key={code}>
              <Link
                to="/course/$code"
                params={{ code }}
                className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 transition hover:border-brand/60"
              >
                <span className="text-sm font-bold">{code}</span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  {missing > 0
                    ? `Needs ${missing} more rating${missing === 1 ? "" : "s"}`
                    : "Score now showing"}
                  <span aria-hidden="true" className="flex gap-1">
                    {Array.from({ length: MIN_REVIEWS_TO_QUOTE }, (_, i) => (
                      <span
                        key={i}
                        className={`h-2 w-2 rounded-full ${i < count ? "bg-brand" : "bg-foreground/15"}`}
                      />
                    ))}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
