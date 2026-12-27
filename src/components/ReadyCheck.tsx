import { Link } from "@tanstack/react-router";
import { Check, CircleHelp, X } from "lucide-react";
import { LinkedCodes } from "@/components/PrereqTree";
import { useTaken } from "@/hooks/use-taken";
import { getCourse } from "@/lib/courses";
import { hasNoPrereqs } from "@/lib/glance";
import { needText, readiness } from "@/lib/readiness";

/** "Can I take this?", answered from the courses they've ticked. */
export function ReadyCheck({ code }: { code: string }) {
  const { taken, rated, toggle } = useTaken();
  const course = getCourse(code);
  if (!course) return null;
  const done = taken.has(code);
  const answer = readiness(course, taken);

  const line = done ? (
    <>
      <Check aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-300" />
      <span>You’ve taken this one.</span>
    </>
  ) : hasNoPrereqs(course) ? null : taken.size === 0 ? (
    <>
      <CircleHelp aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
      <span>
        Can you take it? Tick what you’ve done on{" "}
        <Link
          to="/major"
          className="font-semibold text-foreground underline decoration-brand decoration-2 underline-offset-4"
        >
          My major
        </Link>{" "}
        and we’ll check.
      </span>
    </>
  ) : answer.state === "ready" ? (
    <>
      <Check aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-300" />
      <span>You’ve taken the courses it asks for.</span>
    </>
  ) : answer.state === "missing" ? (
    <>
      <X aria-hidden="true" className="h-5 w-5 shrink-0 text-red-300" />
      <span>
        You still need{" "}
        {answer.needs.map((need, i) => (
          <span key={i}>
            {i > 0 && ", and "}
            <LinkedCodes text={needText(need) || "a condition in the calendar"} />
          </span>
        ))}
        .
      </span>
    </>
  ) : (
    <>
      <CircleHelp aria-hidden="true" className="h-5 w-5 shrink-0 text-amber-300" />
      <span>We can’t check this one for you. See what it asks for below.</span>
    </>
  );

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm">
      <p className="flex min-w-0 items-center gap-3 leading-relaxed" aria-live="polite">
        {line ?? <span>Anyone can take it, no prerequisites.</span>}
      </p>
      {!rated.has(code) && (
        <button
          type="button"
          aria-pressed={done}
          onClick={() => toggle(code)}
          className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 text-xs font-semibold transition hover:border-brand/50"
        >
          {done && <Check aria-hidden="true" className="h-3.5 w-3.5" />}
          {done ? "Taken" : "I’ve taken this"}
        </button>
      )}
    </div>
  );
}
