import { ExternalLink } from "lucide-react";
import { THIS_TERM } from "@/lib/glance";
import { DATES_URL, datesAhead, formatKeyDate } from "@/lib/key-dates";

/** What's coming up this term, from the registrar. */
export function KeyDates() {
  const dates = datesAhead();
  if (dates.length === 0) return null;
  return (
    <section
      aria-labelledby="dates-title"
      className="rounded-3xl border border-white/10 bg-foreground/[0.03] p-5"
      suppressHydrationWarning
    >
      <h2 id="dates-title" className="font-display text-xl font-bold tracking-tight">
        {THIS_TERM} dates
      </h2>
      <ol className="mt-3 divide-y divide-foreground/[0.08]">
        {dates.map((date) => (
          <li key={date.label} className="flex gap-4 py-3 text-sm first:pt-1">
            <span className="w-20 shrink-0 font-semibold tabular-nums">{formatKeyDate(date)}</span>
            <span className="min-w-0">
              <span className="font-semibold">{date.label}</span>
              {date.detail && (
                <span className="mt-0.5 block leading-snug text-muted-foreground">
                  {date.detail}
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
      <a
        href={DATES_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex items-center gap-1 py-1 text-xs font-semibold text-foreground/80 underline decoration-foreground/25 underline-offset-4 transition hover:decoration-brand"
      >
        From UTM’s registrar <ExternalLink aria-hidden="true" className="h-3 w-3" />
      </a>
    </section>
  );
}
