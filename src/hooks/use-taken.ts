import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useAuth } from "@/hooks/use-auth";
import { draftSnapshot, onDraftChange, parseDraft } from "@/lib/rating-draft";
import { useMyRatings } from "@/lib/ratings";

// The courses a student has already taken, kept in this browser. Rating a course says the same
// thing, so those count too and nobody has to tick them twice.

const KEY = "courseflix.taken";
const EVENT = "courseflix:taken";
const CODE = /^[A-Z]{3}\d{3}[HY]\d$/;
const MOST = 200;

export function parseTaken(raw: string | null): string[] {
  try {
    const stored: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(stored)) return [];
    const codes = stored.filter((c): c is string => typeof c === "string" && CODE.test(c));
    return [...new Set(codes)].slice(0, MOST);
  } catch {
    return [];
  }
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

export function setTaken(code: string, taken: boolean) {
  const others = parseTaken(snapshot()).filter((c) => c !== code);
  memory = JSON.stringify(taken ? [...others, code] : others);
  try {
    localStorage.setItem(KEY, memory);
  } catch {
    // It still lasts until the tab is closed.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useTaken(): {
  taken: ReadonlySet<string>;
  /** Counted because they rated it, so unticking it here would do nothing. */
  rated: ReadonlySet<string>;
  toggle: (code: string) => void;
} {
  const { user } = useAuth();
  const owner = user?.id ?? null;
  const ticked = useSyncExternalStore(subscribe, snapshot, () => null);
  const draft = useSyncExternalStore(
    onDraftChange,
    () => draftSnapshot(owner),
    () => null,
  );
  const { data: mine } = useMyRatings(owner ?? undefined);
  const rated = useMemo(
    () =>
      new Set([...(mine ?? []).map((r) => r.course_code), ...parseDraft(draft).map((r) => r.code)]),
    [mine, draft],
  );
  const taken = useMemo(() => new Set([...parseTaken(ticked), ...rated]), [ticked, rated]);
  const toggle = useCallback((code: string) => setTaken(code, !taken.has(code)), [taken]);
  return { taken, rated, toggle };
}
