import { useId, useState, type ReactNode } from "react";
import { Star, ThumbsDown, ThumbsUp } from "lucide-react";
import { OVERALL } from "@/lib/rating-words";

const FIVE = [1, 2, 3, 4, 5];

const FOCUS =
  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand";
const BOX = `relative flex h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border text-sm font-bold transition active:scale-95 ${FOCUS}`;
const PICKED = "border-brand bg-brand text-primary-foreground shadow-lg shadow-brand/30";
const UNPICKED = "border-white/[0.08] bg-white/[0.04] hover:border-brand/60";

/** One question: its name, then the chosen answer in words (or what the numbers mean). */
function Question({
  label,
  answer,
  hint,
  children,
}: {
  label: string;
  answer?: string;
  hint?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-labelledby={id}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span id={id} className="font-semibold">
          {label}
        </span>
        {/* Each radio already says this out loud. */}
        <span
          aria-hidden="true"
          className={answer ? "font-semibold text-brand" : "text-xs text-muted-foreground"}
        >
          {answer ?? hint}
        </span>
      </div>
      {children}
    </div>
  );
}

export function StarRating({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number | null;
  onChange: (value: number) => void;
}) {
  const [hover, setHover] = useState(0);
  const lit = hover || (value ?? 0);
  return (
    <Question label="Overall" answer={value ? OVERALL[value - 1] : undefined} hint="Tap a star">
      <div className="-mx-1.5 flex justify-between" onPointerLeave={() => setHover(0)}>
        {FIVE.map((n) => (
          <label
            key={n}
            onPointerEnter={(e) => e.pointerType === "mouse" && setHover(n)}
            className={`relative cursor-pointer rounded-2xl p-1.5 transition active:scale-90 ${FOCUS}`}
          >
            <input
              type="radio"
              name={name}
              checked={value === n}
              onChange={() => onChange(n)}
              aria-label={`${n} star${n === 1 ? "" : "s"}, ${OVERALL[n - 1]}`}
              className="sr-only"
            />
            <Star
              aria-hidden="true"
              className={`h-9 w-9 transition-colors md:h-11 md:w-11 ${n <= lit ? "fill-current text-brand" : "text-muted-foreground/50"}`}
              strokeWidth={1.5}
            />
          </label>
        ))}
      </div>
    </Question>
  );
}

/** A 1 to 5 scale with a word for every number, such as DIFFICULTY. */
export function ScaleRating({
  label,
  words,
  name,
  value,
  onChange,
}: {
  label: string;
  words: string[];
  name: string;
  value: number | null;
  onChange: (value: number) => void;
}) {
  return (
    <Question
      label={label}
      answer={value ? words[value - 1] : undefined}
      hint={`1 is ${words[0]!.toLowerCase()}, 5 is ${words[4]!.toLowerCase()}`}
    >
      <div className="grid grid-cols-5 gap-2">
        {FIVE.map((n) => (
          <label key={n} className={`${BOX} ${value === n ? PICKED : UNPICKED}`}>
            <input
              type="radio"
              name={name}
              checked={value === n}
              onChange={() => onChange(n)}
              aria-label={`${n} out of 5, ${words[n - 1]!.toLowerCase()}`}
              className="sr-only"
            />
            {n}
          </label>
        ))}
      </div>
    </Question>
  );
}

export function AgainRating({
  name,
  value,
  onChange,
}: {
  name: string;
  value: boolean | null;
  onChange: (value: boolean) => void;
}) {
  return (
    <Question label="Would you take it again?">
      <div className="grid grid-cols-2 gap-2">
        {[true, false].map((again) => {
          const Icon = again ? ThumbsUp : ThumbsDown;
          return (
            <label key={String(again)} className={`${BOX} ${value === again ? PICKED : UNPICKED}`}>
              <input
                type="radio"
                name={name}
                checked={value === again}
                onChange={() => onChange(again)}
                className="sr-only"
              />
              <Icon aria-hidden="true" className="h-4 w-4" />
              {again ? "Yes" : "No"}
            </label>
          );
        })}
      </div>
    </Question>
  );
}

/** The optional part: who taught it, and anything they want to say. */
export function ReviewDetails({
  code,
  prof,
  comment,
  onChange,
}: {
  code: string;
  prof: string;
  comment: string;
  onChange: (change: { prof?: string; comment?: string }) => void;
}) {
  // 16px text on phones: iPhones zoom the page in on anything smaller.
  const field =
    "w-full rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 text-base outline-none transition placeholder:text-muted-foreground focus:border-brand md:text-sm";
  return (
    <div className="grid gap-2">
      <input
        value={prof}
        onChange={(e) => onChange({ prof: e.target.value })}
        maxLength={80}
        aria-label={`Prof you had for ${code} (optional)`}
        placeholder="Prof you had (optional)"
        autoComplete="off"
        className={`${field} h-12`}
      />
      <textarea
        value={comment}
        onChange={(e) => onChange({ comment: e.target.value })}
        maxLength={1000}
        rows={3}
        aria-label={`Comment on ${code} (optional)`}
        placeholder="What was it actually like? (optional)"
        className={`${field} py-3`}
      />
    </div>
  );
}
