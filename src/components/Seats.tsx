import { Star } from "lucide-react";
import type { Section } from "@/lib/class-times";
import type { SectionSeats } from "@/lib/timetable";

/** Fewer than this many seats is worth hurrying for. */
const FEW = 10;

const tone = (left: number) => (left > FEW ? "text-emerald-300" : "text-amber-300");

/** "69 seats left", "Full, 3 waiting", "Closed". Nothing while seats aren't known. */
export function SeatCount({ seats }: { seats: SectionSeats | undefined }) {
  if (!seats) return null;
  const { left, waiting, status } = seats;
  if (status === "open")
    return (
      <span className={`font-semibold tabular-nums ${tone(left)}`}>
        {left} seat{left === 1 ? "" : "s"} left
      </span>
    );
  if (status === "closed") return <span className="font-semibold text-red-300">Closed</span>;
  return (
    <span className="font-semibold tabular-nums text-red-300">
      Full{status === "waitlist" && (waiting > 0 ? `, ${waiting} waiting` : ", has a waitlist")}
    </span>
  );
}

/** Who teaches a section, with their score where the choice is made. */
export function TeacherScore({ section: { teachers, rating } }: { section: Section }) {
  if (!teachers?.length) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-foreground/80">
      {teachers.length > 2 ? `${teachers[0]} +${teachers.length - 1} more` : teachers.join(" & ")}
      <Score rating={rating} />
    </span>
  );
}

export function Score({ rating }: { rating: number | undefined }) {
  if (rating === undefined) return null;
  return (
    <span
      className="inline-flex items-center gap-0.5 font-semibold tabular-nums text-amber-400"
      title={`${rating.toFixed(1)} out of 5 on Rate My Professors`}
    >
      <Star aria-hidden="true" className="h-3 w-3 fill-current" />
      {rating.toFixed(1)}
      <span className="sr-only"> out of 5 on Rate My Professors</span>
    </span>
  );
}
