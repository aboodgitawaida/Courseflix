import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Pinned, Wish } from "@/lib/class-times";

// How a student has set up their week: which courses are in it, sections they picked by hand and
// what they asked for. Kept in this browser, so it's still there tomorrow.

const KEY = "courseflix.week";
const EVENT = "courseflix:week";

export type WeekChoices = {
  /** Courses switched on or off by hand. */
  switched: Record<string, boolean>;
  pinned: Pinned;
  wishes: Wish[];
};
const NONE: WeekChoices = { switched: {}, pinned: {}, wishes: [] };
const WISHES: ReadonlySet<unknown> = new Set<Wish>(["profs", "late", "friday"]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Reads what was stored, leaving out anything damaged. */
export function parseWeekChoices(raw: string | null): WeekChoices {
  let stored: unknown;
  try {
    stored = JSON.parse(raw ?? "null");
  } catch {
    return NONE;
  }
  if (!isRecord(stored)) return NONE;
  const { switched, pinned, wishes } = stored;
  return {
    switched: Object.fromEntries(
      Object.entries(isRecord(switched) ? switched : {}).filter(
        (entry): entry is [string, boolean] => typeof entry[1] === "boolean",
      ),
    ),
    pinned: Object.fromEntries(
      Object.entries(isRecord(pinned) ? pinned : {}).flatMap(([code, kinds]) => {
        const names = Object.entries(isRecord(kinds) ? kinds : {}).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        );
        return names.length > 0 ? [[code, Object.fromEntries(names)] as const] : [];
      }),
    ),
    wishes: Array.isArray(wishes) ? wishes.filter((w): w is Wish => WISHES.has(w)) : [],
  };
}

let memory: string | null = null; // for browsers that refuse to store anything
const snapshot = () => {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
};
function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useWeekChoices(): [
  WeekChoices,
  (change: (now: WeekChoices) => WeekChoices) => void,
] {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const choices = useMemo(() => parseWeekChoices(raw), [raw]);
  const update = useCallback((change: (now: WeekChoices) => WeekChoices) => {
    const next = JSON.stringify(change(parseWeekChoices(snapshot())));
    memory = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // It still lasts until the tab is closed.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [choices, update];
}
