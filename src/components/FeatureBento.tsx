import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Armchair,
  CalendarDays,
  GraduationCap,
  MessageCircle,
  Star,
  X,
  type LucideIcon,
} from "lucide-react";
import { useCourseUI } from "@/hooks/use-course-ui";
import { useReveal } from "@/hooks/use-reveal";
import { useSeatsNow } from "@/hooks/use-timetable";
import { COURSES } from "@/lib/courses";
import { THIS_TERM } from "@/lib/glance";
import { REDDIT_OPINIONS } from "@/lib/reddit-signals";

type Replaced = {
  /** What students used to have open for this. */
  tab: string;
  icon: LucideIcon;
  question: string;
  answer: string;
  /** Where to try it. Nothing opens search. */
  to?: "/list" | "/major";
  action: string;
};

const rounded = (n: number) => (Math.floor(n / 1000) * 1000).toLocaleString("en-CA");

/** Every site students flip between to pick courses, and what stands in for it here. */
function useReplaced(): Replaced[] {
  const seats = useSeatsNow();
  const open = seats && Object.values(seats).filter((left) => left > 0).length;
  return [
    {
      tab: "Reddit",
      icon: MessageCircle,
      question: "Is it actually easy?",
      answer: `Over ${rounded(REDDIT_OPINIONS)} opinions, already read and summed up for you.`,
      action: "Find easy electives",
    },
    {
      tab: "Rate My Professors",
      icon: Star,
      question: "Is the prof good?",
      answer: "Their score sits right beside the class times, so you can pick the section.",
      action: "Look up a prof",
    },
    {
      tab: "Timetable Builder",
      icon: Armchair,
      question: "Are there seats?",
      answer: open
        ? `${open} courses have room in ${THIS_TERM} right now. We check U of T’s timetable for you.`
        : "Live seat counts from U of T’s timetable, on every course.",
      action: "See open seats",
    },
    {
      tab: "Academic Calendar",
      icon: GraduationCap,
      question: "What do I take next?",
      answer: "Tick what you’ve done. See what’s left, and what you’re ready for.",
      to: "/major",
      action: "Check my major",
    },
    {
      tab: "That spreadsheet",
      icon: CalendarDays,
      question: "Does it all fit?",
      answer: "One week with no clashes, your days off, and seats in every class.",
      to: "/list",
      action: "Plan my week",
    },
  ];
}

/** Goes to the page for it, or opens search. */
function Follow({
  item: { to },
  className,
  onPointerMove,
  children,
}: {
  item: Replaced;
  className: string;
  onPointerMove?: (e: React.PointerEvent<HTMLElement>) => void;
  children: React.ReactNode;
}) {
  const { setSearchOpen } = useCourseUI();
  const shared = {
    onPointerMove,
    className: `${className} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60`,
  };
  return to ? (
    <Link to={to} {...shared}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={() => setSearchOpen(true)} {...shared}>
      {children}
    </button>
  );
}

/** The name of a site they no longer need open. */
const OldTab = ({ name }: { name: string }) => (
  <span className="shrink-0 text-xs font-semibold text-muted-foreground">
    <span className="sr-only">Instead of </span>
    <span className="line-through decoration-brand decoration-2">{name}</span>
  </span>
);

function Tile({ item, className }: { item: Replaced; className: string }) {
  const { tab, icon: Icon, question, answer, action } = item;
  return (
    <Follow
      item={item}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
        e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
      }}
      className={`bento-tile glass group flex min-h-64 flex-col rounded-3xl p-7 text-left transition hover:border-brand/50 active:scale-[0.99] ${className}`}
    >
      {/* Drawn as a browser tab being closed. */}
      <span className="inline-flex items-center gap-2 self-start rounded-t-lg border border-b-0 border-foreground/12 bg-foreground/[0.06] px-3 py-1.5">
        <OldTab name={tab} />
        <X aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand" />
      </span>
      <span aria-hidden="true" className="h-px bg-foreground/12" />
      <span className="mt-6 flex items-start gap-3">
        <Icon aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
        <span className="font-mega text-2xl font-bold leading-tight tracking-tight">
          {question}
        </span>
      </span>
      <span className="mt-2 block text-[15px] leading-relaxed text-muted-foreground">{answer}</span>
      <span className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-semibold">
        {action}
        <ArrowRight
          aria-hidden="true"
          className="h-4 w-4 text-brand transition group-hover:translate-x-0.5"
        />
      </span>
    </Follow>
  );
}

export function FeatureBento() {
  const ref = useReveal<HTMLElement>();
  const replaced = useReplaced();
  return (
    <section
      ref={ref}
      aria-labelledby="why-title"
      className="reveal relative px-6 pb-12 pt-4 md:px-10 md:pb-32 md:pt-8"
    >
      <div className="mb-6 flex flex-col gap-3 md:mb-12 md:gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
            Why Courseflix
          </p>
          <h2
            id="why-title"
            className="mt-3 max-w-3xl font-mega text-3xl font-extrabold leading-[0.95] md:text-6xl"
          >
            Close the other{" "}
            <span className="font-serif-accent text-gradient-brand text-[1.15em]">five tabs.</span>
          </h2>
        </div>
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
          All {COURSES.length.toLocaleString("en-CA")} UTM courses, with everything you’d normally
          look up somewhere else. You only leave to enrol on ACORN.
        </p>
      </div>
      {/* On a phone the tiles would stack into two screens, so there they are one short list. */}
      <ul className="glass divide-y divide-foreground/[0.08] rounded-3xl md:hidden">
        {replaced.map((item) => (
          <li key={item.tab}>
            <Follow item={item} className="flex w-full items-center gap-4 px-5 py-3.5 text-left">
              <item.icon aria-hidden="true" className="h-5 w-5 shrink-0 text-brand" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-bold leading-tight">{item.question}</span>
                  <OldTab name={item.tab} />
                </span>
                <span className="mt-1 block text-sm leading-snug text-muted-foreground">
                  {item.answer}
                </span>
              </span>
            </Follow>
          </li>
        ))}
      </ul>
      <div className="hidden gap-4 md:grid md:grid-cols-6">
        {replaced.map((item, i) => (
          <Tile key={item.tab} item={item} className={i < 3 ? "col-span-2" : "col-span-3"} />
        ))}
      </div>
    </section>
  );
}
