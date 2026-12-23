import { useState } from "react";
import { ExternalLink, MapPin } from "lucide-react";
import {
  buildingName,
  formatMeetings,
  kindName,
  readSection,
  type RawSection,
  type Section,
} from "@/lib/class-times";
import { entryNote, formatDay, THIS_TERM } from "@/lib/glance";
import { timetableUrl } from "@/lib/links";
import { TIMETABLE_RETRIEVED } from "@/lib/term-offerings";

const FIRST_SHOWN = 4;
const KINDS = ["LEC", "TUT", "PRA"];

const placeOf = (section: Section) =>
  section.online
    ? "Online"
    : [...new Set(section.meetings.map((m) => m.room).filter(Boolean))]
        .map(buildingName)
        .join(", ");

const timeOf = (section: Section) =>
  section.meetings.length > 0
    ? formatMeetings(section.meetings)
    : section.online
      ? "Online, no set times"
      : "Time not posted yet";

type Row = { time: string; place: string; online: boolean; teacher?: string; names: string[] };

/** Sections that meet at the same time, in the same place, with the same person are one choice. */
function toRows(sections: Section[], teachers: Map<string, string>): Row[] {
  const rows = new Map<string, Row>();
  for (const section of sections) {
    const row = {
      time: timeOf(section),
      place: placeOf(section),
      online: section.online,
      teacher: teachers.get(section.name),
    };
    const key = [row.time, row.place, row.teacher].join("|");
    const twin = rows.get(key);
    if (twin) twin.names.push(section.name);
    else rows.set(key, { ...row, names: [section.name] });
  }
  return [...rows.values()];
}

const namesOf = ({ names }: Row) =>
  names.length > 2 ? `${names[0]} +${names.length - 1} more` : names.join(", ");

/** Every section of one kind, a few at first. */
function Sections({ sections, teachers }: { sections: Section[]; teachers: Map<string, string> }) {
  const [all, setAll] = useState(false);
  const rows = toRows(sections, teachers);
  const shown = all ? rows : rows.slice(0, FIRST_SHOWN);
  const kind = kindName(sections[0]!.kind);
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        {kind}
        {rows.length > 1 ? "s · pick one" : sections.length > 1 ? "s" : ""}
      </h3>
      <ul className="mt-2 divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]">
        {shown.map((row) => (
          <li
            key={row.names[0]}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-3"
          >
            <span className="text-sm font-semibold">{row.time}</span>
            <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              {row.teacher && <span className="text-foreground/80">{row.teacher}</span>}
              {row.place && (
                <span className="inline-flex items-center gap-1">
                  {!row.online && <MapPin aria-hidden="true" className="h-3 w-3" />}
                  {row.place}
                </span>
              )}
              <span className="tabular-nums" title={row.names.join(", ")}>
                {namesOf(row)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {rows.length > FIRST_SHOWN && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="mt-2 rounded-full px-2 py-2 text-sm font-semibold text-foreground/80 underline decoration-white/25 underline-offset-4 transition hover:decoration-brand"
        >
          {all ? "Show fewer" : `Show all ${rows.length} ${kind.toLowerCase()} times`}
        </button>
      )}
    </div>
  );
}

/** When and where a course meets this term. */
export function ClassTimes({
  code,
  raw,
  teachers,
}: {
  code: string;
  raw: RawSection[];
  /** Section name to who teaches it. */
  teachers: Map<string, string>;
}) {
  const sections = raw.map(readSection);
  const closed = entryNote(code);
  const tests = sections.some((s) => s.tests.length > 0);
  return (
    <div className="space-y-5">
      {closed && (
        <p className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm">
          <strong className="font-semibold">{closed}.</strong> The timetable lists who and when.
        </p>
      )}
      {KINDS.map((kind) => {
        const ofKind = sections.filter((s) => s.kind === kind);
        return ofKind.length > 0 ? (
          <Sections key={kind} sections={ofKind} teachers={teachers} />
        ) : null;
      })}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {THIS_TERM} times as of {formatDay(TIMETABLE_RETRIEVED)}
        {tests ? ". Some evenings are also held for tests" : ""}.{" "}
        <a
          href={timetableUrl(code)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-foreground/80 underline decoration-white/25 underline-offset-4 transition hover:decoration-brand"
        >
          Check open seats on the official timetable
          <ExternalLink aria-hidden="true" className="h-3 w-3" />
        </a>
      </p>
    </div>
  );
}
