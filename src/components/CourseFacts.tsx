import { ArrowDown } from "lucide-react";
import type { CourseFact } from "@/lib/course-facts";

const COLUMNS = ["", "", "grid-cols-2", "grid-cols-2 md:grid-cols-3", "grid-cols-2 md:grid-cols-4"];

/**
 * What we already know about a course, in place of rating boxes that would all be empty.
 * With `reviewHref`, any spare box invites a review.
 */
export function CourseFacts({
  facts,
  reviewHref,
  compact = false,
}: {
  facts: CourseFact[];
  reviewHref?: string;
  compact?: boolean;
}) {
  const invite = Boolean(reviewHref) && facts.length < 4;
  const boxes = facts.length + (invite ? 1 : 0);
  if (boxes === 0) return null;

  const box = compact
    ? "rounded-2xl border border-white/10 bg-white/5 p-3"
    : "glass relative overflow-hidden rounded-3xl p-4 sm:p-5";
  const label = `font-semibold uppercase text-muted-foreground ${compact ? "text-[10px] tracking-wider" : "text-[11px] tracking-[0.18em]"}`;
  const value = compact
    ? "mt-1 font-mega text-lg font-bold"
    : "mt-2 font-mega text-xl font-black sm:text-2xl lg:text-3xl";
  // Three boxes leave a gap in two columns, so the first one takes the whole row on a phone.
  const wide = boxes === 3 ? "max-md:first:col-span-2" : "";

  return (
    <div
      className={`grid gap-3 ${COLUMNS[boxes]} ${boxes === 1 ? "max-w-md" : ""}`}
      data-eagle-avoid={compact ? undefined : ""}
    >
      {facts.map((fact) => (
        <div key={fact.key} className={`${box} ${wide}`}>
          <div className={label}>{fact.label}</div>
          <div className={value}>{fact.value}</div>
          {fact.easyShare !== undefined && (
            <div className="reddit-says-bar mt-2" aria-hidden="true">
              <span
                className="reddit-says-bar-easy"
                style={{ width: `${fact.easyShare * 100}%` }}
              />
              <span
                className="reddit-says-bar-hard"
                style={{ width: `${(1 - fact.easyShare) * 100}%` }}
              />
            </div>
          )}
          <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{fact.detail}</p>
        </div>
      ))}
      {invite && (
        <a
          href={reviewHref}
          className={`${box} ${wide} group block border-brand/40 transition hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70`}
        >
          <div className={label}>Taken it?</div>
          <div className="mt-2 flex items-center gap-1.5 text-lg font-bold text-brand sm:text-xl">
            Rate it <ArrowDown className="h-4 w-4 transition group-hover:translate-y-0.5" />
          </div>
          <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
            Help the next student decide
          </p>
        </a>
      )}
    </div>
  );
}
