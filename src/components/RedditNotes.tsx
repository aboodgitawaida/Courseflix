import { ExternalLink, Lightbulb } from "lucide-react";
import { formatDay } from "@/lib/glance";
import { redditSearchUrl } from "@/lib/links";
import type { RedditNotes as Notes } from "@/lib/reddit-notes";
import { getRedditOpinion } from "@/lib/reddit-signals";

const CLEAR = 0.6;

/** Two sides of one question, as a bar split between them. */
function Lean({
  label,
  good,
  bad,
  votes: [forGood, forBad],
}: {
  label: string;
  good: string;
  bad: string;
  votes: [number, number];
}) {
  const total = forGood + forBad;
  const share = forGood / total;
  const verdict = share >= CLEAR ? good : share <= 1 - CLEAR ? bad : "Mixed";
  const [more, side] = share >= 0.5 ? [forGood, good] : [forBad, bad];
  return (
    <div className="p-4 max-sm:py-3 sm:rounded-2xl sm:border sm:border-white/[0.08] sm:bg-foreground/[0.03]">
      <div className="max-sm:flex max-sm:items-baseline max-sm:justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          {label}
        </h3>
        <p className="font-mega text-base font-extrabold tracking-tight sm:mt-1 sm:text-xl">
          {verdict}
        </p>
      </div>
      <div className="reddit-says-bar mt-2" aria-hidden="true">
        <span className="reddit-says-bar-easy" style={{ width: `${share * 100}%` }} />
        <span className="reddit-says-bar-hard" style={{ width: `${(1 - share) * 100}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground sm:mt-2">
        {more} of {total} said {side.toLowerCase()}
      </p>
    </div>
  );
}

/** What Reddit says about a course, summed up so nobody has to dig through threads. */
export function RedditNotes({
  code,
  notes,
}: {
  code: string;
  notes: (Notes & { updated: string }) | null;
}) {
  const opinion = getRedditOpinion(code);
  if (!opinion && !notes) return null;
  return (
    <div className="space-y-5" data-eagle-avoid>
      <div className="grid max-sm:divide-y max-sm:divide-foreground/[0.08] max-sm:rounded-2xl max-sm:border max-sm:border-white/[0.08] max-sm:bg-foreground/[0.03] sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] sm:gap-3">
        {opinion && (
          <Lean label="Difficulty" good="Easy" bad="Hard" votes={[opinion.easy, opinion.hard]} />
        )}
        {notes?.workload && (
          <Lean label="Workload" good="Light" bad="Heavy" votes={notes.workload} />
        )}
        {notes?.interest && (
          <Lean label="Interest" good="Interesting" bad="Boring" votes={notes.interest} />
        )}
      </div>
      {notes && notes.tips.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold">How people say to study for it</h3>
          <ul className="mt-2 space-y-2">
            {notes.tips.map((tip) => (
              <li key={tip} className="flex gap-3 text-[15px] leading-relaxed text-foreground/85">
                <Lightbulb aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-amber-400" />
                {tip}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {notes
          ? `Summed up by software from ${notes.comments} public Reddit comments, as of ${formatDay(notes.updated)}. It can get some wrong. `
          : `From ${opinion!.votes} opinions on Reddit. `}
        <a
          href={redditSearchUrl(code)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 py-1 font-semibold text-foreground/80 underline decoration-foreground/25 underline-offset-4 transition hover:decoration-brand"
        >
          Read the posts
          <ExternalLink aria-hidden="true" className="h-3 w-3" />
        </a>
      </p>
    </div>
  );
}
