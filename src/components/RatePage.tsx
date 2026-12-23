import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { PageBackdrop } from "@/components/PageBackdrop";
import { RateDeck } from "@/components/RateDeck";
import { RatePick } from "@/components/RatePick";
import { AlreadyRated, RateDone, RatePost } from "@/components/RatePost";
import { TopNav } from "@/components/TopNav";
import { VerifyEmailPrompt } from "@/components/VerifyEmailPrompt";
import { useAuth } from "@/hooks/use-auth";
import { useMajor } from "@/hooks/use-major";
import { useRatingDraft } from "@/hooks/use-rating-draft";
import { useSound } from "@/hooks/use-sound";
import { announce } from "@/lib/a11y";
import { getCourse } from "@/lib/courses";
import { usePostRatings } from "@/lib/post-ratings";
import { MAX_DRAFT, isReady } from "@/lib/rating-draft";
import { useMyRatings, useReviewVerification } from "@/lib/ratings";
import { celebrateEagleWith } from "@/lib/study-eagle";

export type RateStep = "rate" | "post";

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const union = (old: string[], more: string[]) => [...new Set([...old, ...more])];
const MAIN_BUTTON =
  "shine inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-primary-foreground shadow-lg shadow-brand/30 transition hover:bg-brand-glow disabled:opacity-60";

/** On a narrow laptop window the perched eagle (7rem wide) would sit on the last tick circles. */
const BESIDE_EAGLE = "lg:pr-[max(2.5rem,calc(7.75rem-(100vw-64rem)/2))]";

/**
 * Rate many courses in one go: tick what you've taken, rate them one card at a time, then post.
 * All of it works before signing in; only posting needs an account.
 */
export function RatePage({ step }: { step?: RateStep }) {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { major, hydrated } = useMajor();
  const { play } = useSound();
  const draft = useRatingDraft(user?.id ?? null, authLoading);
  const { ratings, remove } = draft;
  const mine = useMyRatings(user?.id);
  const verification = useReviewVerification(user);
  const post = usePostRatings();

  const [current, setCurrent] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [blocked, setBlocked] = useState<Record<string, string>>({});
  const [repeats, setRepeats] = useState<string[]>([]);
  const [posted, setPosted] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [finished, setFinished] = useState(false);

  const rated = useMemo(
    () => new Map((mine.data ?? []).map((r) => [r.course_code, r.rating])),
    [mine.data],
  );
  const loaded = hydrated && draft.ready && !(user && mine.isPending);
  const open = useMemo(
    () => ratings.filter((r) => !rated.has(r.code) && getCourse(r.code)),
    [ratings, rated],
  );
  const ready = open.filter(isReady);
  const unrated = open.find((r) => !isReady(r));
  // Posted ratings leave the list one group at a time, so it can be empty before we're finished.
  const empty = open.length === 0 && !sending && !finished;
  const view = !loaded ? "loading" : finished ? "done" : empty ? "pick" : (step ?? "pick");

  // Reloaded halfway through: stay on that course, rather than whichever is next to be finished.
  if (view === "rate" && current === null && unrated) setCurrent(unrated.code);

  function go(to?: RateStep) {
    void navigate({ to: "/rate", search: to ? { step: to } : {} });
  }

  function rate(code: string | undefined, edit = false) {
    setCurrent(code ?? null);
    setEditing(edit);
    go("rate");
  }

  // Back from signing in or confirming an email with ratings done: go straight to posting them.
  const landed = useRef(false);
  const waiting = ready.length > 0;
  useEffect(() => {
    if (!loaded || landed.current) return;
    landed.current = true;
    if (!step && waiting) void navigate({ to: "/rate", search: { step: "post" }, replace: true });
  }, [loaded, step, waiting, navigate]);

  // A later step's address with nothing ticked (an old bookmark, or everything removed).
  const lost = loaded && empty && step !== undefined;
  useEffect(() => {
    if (lost) void navigate({ to: "/rate", search: {}, replace: true });
  }, [lost, navigate]);

  // The thank-you belongs to the step it appeared on; going back leaves it.
  useEffect(() => setFinished(false), [step]);

  // Each step replaces the last, so take keyboard and screen-reader users to its heading. The
  // rating cards do this for themselves.
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(view);
  useEffect(() => {
    if (shown.current !== "loading" && shown.current !== view) {
      heading.current?.focus({ preventScroll: true });
      if (view === "done") window.scrollTo({ top: 0 });
    }
    shown.current = view;
  }, [view]);

  // Sent, but the connection dropped before the answer came back. If one turns up on the account
  // it went through, so it counts as posted and not as a course they had rated before.
  const unanswered = useRef(new Set<string>());

  // Rated on a course page in the meantime, or from this account on another device.
  useEffect(() => {
    const codes = loaded ? ratings.filter((r) => rated.has(r.code)).map((r) => r.code) : [];
    if (codes.length === 0) return;
    const ours = codes.filter((code) => unanswered.current.has(code));
    remove(codes);
    setRepeats((old) =>
      union(
        old,
        codes.filter((code) => !ours.includes(code)),
      ),
    );
    setPosted((old) => union(old, ours));
    if (ours.length > 0 && !waiting) setFinished(true);
  }, [loaded, ratings, rated, remove, waiting]);

  function toggle(code: string) {
    const adding = !ratings.some((r) => r.code === code);
    if (!draft.toggle(code)) {
      toast.error(`That's the most you can do at once (${MAX_DRAFT}). Post these first.`);
      return;
    }
    play(adding ? "tick" : "remove");
  }

  function discard(code: string) {
    draft.toggle(code);
    play("remove");
    toast(`${code} removed.`, { action: { label: "Undo", onClick: () => draft.restore(code) } });
  }

  async function send() {
    const done: string[] = [];
    const held: Record<string, string> = {};
    let failure: string | null = null;
    setBlocked({});
    setSending(true);
    try {
      await post.mutateAsync({
        ratings: ready,
        onGroup: (result) => {
          const ours = result.alreadyRated.filter((code) => unanswered.current.has(code));
          done.push(...result.saved, ...ours);
          for (const { code, message } of result.blocked) held[code] = message;
          setRepeats((old) =>
            union(
              old,
              result.alreadyRated.filter((code) => !ours.includes(code)),
            ),
          );
          remove([...result.saved, ...result.alreadyRated]);
        },
      });
    } catch (error) {
      failure = (error as Error).message;
      for (const { code } of ready) {
        if (!done.includes(code) && !held[code]) unanswered.current.add(code);
      }
    }
    setSending(false);
    setBlocked(held);
    if (done.length > 0) {
      setPosted((old) => union(old, done));
      play("add");
      announce(`${count(done.length, "rating")} posted.`);
    }
    const stuck = Object.keys(held).length;
    if (failure) toast.error(failure);
    else if (stuck > 0) {
      toast.error(
        `${done.length > 0 ? `${count(done.length, "rating")} posted. ` : ""}${count(stuck, "comment")} need${stuck === 1 ? "s" : ""} a change first.`,
      );
    } else if (done.length > 0) {
      setFinished(true);
      celebrateEagleWith("reviewPosted");
    }
  }

  return (
    <div className="relative min-h-screen overflow-x-clip text-foreground" data-eagle-hide-tuck>
      <PageBackdrop />
      <TopNav />
      <main
        className={`mx-auto max-w-5xl pb-24 md:px-10 ${view === "rate" ? "px-4 pt-3 md:pt-8" : `px-6 pt-10 ${BESIDE_EAGLE}`}`}
      >
        <Heading ref={heading} view={view} ready={ready.length} posted={posted.length} />

        {view !== "done" && (
          <Steps
            view={view}
            canRate={open.length > 0}
            canPost={waiting}
            onGo={(to) => (to === "rate" ? rate(unrated?.code) : go(to))}
          />
        )}

        {(view === "pick" || view === "post") && repeats.length > 0 && (
          <AlreadyRated codes={repeats} />
        )}

        {view === "loading" && (
          <div
            role="status"
            aria-label="Loading"
            className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-3 md:gap-3 lg:grid-cols-4"
          >
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-foreground/[0.05]" />
            ))}
          </div>
        )}

        {view === "pick" && (
          <div className="mt-8">
            <RatePick
              major={major}
              ticked={new Set(open.map((r) => r.code))}
              rated={rated}
              onToggle={toggle}
            />
            {open.length > 0 && (
              <ActionBar
                note={`${count(open.length, "course")} ticked${waiting ? `, ${ready.length} rated` : ""}`}
              >
                <button
                  type="button"
                  onClick={() => (unrated ? rate(unrated.code) : go("post"))}
                  className={MAIN_BUTTON}
                >
                  {!unrated
                    ? "Post"
                    : waiting
                      ? "Keep rating"
                      : open.length === 1
                        ? "Rate it"
                        : "Rate them"}
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </ActionBar>
            )}
          </div>
        )}

        {view === "rate" && (
          <div className="md:mt-6" data-hide-tabbar>
            <RateDeck
              ratings={open}
              current={current}
              editing={editing}
              onAnswer={draft.answer}
              onShow={setCurrent}
              onBack={() => go(editing ? "post" : undefined)}
              onFinish={() => go("post")}
            />
          </div>
        )}

        {view === "post" && (
          <div className="mt-8">
            {user && !verification.verified && (
              <VerifyEmailPrompt email={user.email} loading={verification.loading} />
            )}
            <RatePost
              ratings={open}
              blocked={blocked}
              onAnswer={draft.answer}
              onRemove={discard}
              onRate={rate}
            />
            {waiting && !user && (
              <ActionBar note="They stay on this device while you sign in.">
                <Link to="/auth" search={{ redirect: "/rate" }} className={MAIN_BUTTON}>
                  Sign in to post {ready.length}
                </Link>
              </ActionBar>
            )}
            {(waiting || sending) && user && verification.verified && (
              <ActionBar note="Your name isn't shown. Edit or delete any time.">
                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={sending}
                  aria-busy={sending}
                  className={MAIN_BUTTON}
                >
                  {sending ? "Posting…" : `Post ${count(ready.length, "rating")}`}
                </button>
              </ActionBar>
            )}
          </div>
        )}

        {view === "done" && (
          <div className="mt-8 grid gap-6">
            <RateDone codes={posted} />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => (unrated ? rate(unrated.code) : go())}
                className="h-12 rounded-full border border-white/[0.08] bg-white/[0.04] px-6 text-sm font-semibold transition hover:border-brand/60"
              >
                {unrated ? `Rate the other ${open.length}` : "Rate more courses"}
              </button>
              <Link
                to="/reviews"
                className="inline-flex h-12 items-center rounded-full px-4 text-sm font-semibold text-muted-foreground transition hover:text-foreground"
              >
                See my reviews
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Heading({
  ref,
  view,
  ready,
  posted,
}: {
  ref: Ref<HTMLHeadingElement>;
  view: string;
  ready: number;
  posted: number;
}) {
  if (view === "rate") return <h1 className="sr-only">Rate your courses</h1>;
  const [start, end, text] =
    view === "post"
      ? [
          "Ready to",
          "post.",
          ready > 0
            ? "One comment about what a course was really like helps more than anything. Add one if you have a minute, or just post."
            : "Finish rating a course and it shows up here, ready to post.",
        ]
      : view === "done"
        ? [
            "Thank",
            "you.",
            `${count(posted, "rating")} posted. The next student choosing has something real to go on.`,
          ]
        : [
            "Rate your",
            "courses.",
            "Tick what you've taken, then give each one four quick taps. It helps the next student choose, and your name is never shown.",
          ];
  return (
    <>
      <h1
        ref={ref}
        tabIndex={-1}
        className="font-mega text-[clamp(2.6rem,7vw,5.5rem)] font-black leading-[0.92] tracking-[-0.05em] outline-none animate-fade-in-up"
      >
        {start}{" "}
        <span className="font-serif-accent text-gradient-brand pr-[0.05em] text-[1.12em] font-normal">
          {end}
        </span>
      </h1>
      <p className="mt-3 max-w-xl text-muted-foreground">{text}</p>
    </>
  );
}

/** Where you are, and a way back. Phones drop it while rating: the cards need the room. */
function Steps({
  view,
  canRate,
  canPost,
  onGo,
}: {
  view: string;
  canRate: boolean;
  canPost: boolean;
  onGo: (to?: RateStep) => void;
}) {
  const steps = [
    { view: "pick", to: undefined, label: "Tick", enabled: true, done: canRate },
    { view: "rate", to: "rate" as const, label: "Rate", enabled: canRate, done: canPost },
    { view: "post", to: "post" as const, label: "Post", enabled: canPost, done: false },
  ];
  return (
    <nav
      aria-label="Steps"
      className={`mt-5 ${view === "rate" ? "mx-auto max-w-xl max-md:hidden" : ""}`}
    >
      <ol className="flex items-center gap-1">
        {steps.map((s, i) => {
          const here = view === s.view || (view === "loading" && i === 0);
          return (
            <li key={s.label} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden="true" className="h-px w-4 bg-foreground/20" />}
              <button
                type="button"
                onClick={() => onGo(s.to)}
                disabled={!s.enabled || here || view === "loading"}
                aria-current={here ? "step" : undefined}
                className={`inline-flex h-11 items-center gap-2 rounded-full pl-1.5 pr-3 text-sm font-semibold transition ${
                  here ? "text-foreground" : "text-muted-foreground enabled:hover:text-foreground"
                }`}
              >
                <span
                  className={`grid h-7 w-7 place-items-center rounded-full border text-xs ${
                    here
                      ? "border-brand bg-brand text-primary-foreground"
                      : "border-foreground/20 bg-transparent"
                  }`}
                >
                  {s.done && !here ? (
                    <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} />
                  ) : (
                    i + 1
                  )}
                </span>
                {s.label}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The step's main button, always within reach at the bottom of the screen. */
function ActionBar({ note, children }: { note: string; children: ReactNode }) {
  return (
    <div
      data-eagle-avoid
      className="above-tabbar sticky bottom-6 z-[var(--z-nav)] mx-auto mt-8 flex max-w-2xl items-center justify-between gap-3 rounded-[2rem] border border-white/[0.08] bg-popover py-2 pl-5 pr-2 shadow-2xl shadow-black/50 animate-fade-in-up"
    >
      <p className="text-sm leading-snug text-muted-foreground">{note}</p>
      {children}
    </div>
  );
}
