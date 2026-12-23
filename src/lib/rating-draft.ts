// Ratings someone has started on the quick rating page but not posted yet. They stay in this
// browser, so signing in or confirming an email partway through loses nothing. Each account has
// its own copy, and the one without an owner goes to whoever signs in next (adoptDeviceDraft).
const KEY = "courseflix.ratings.draft";
const CHANGED = "courseflix:rating-draft";
/** The same shape the database accepts. */
const CODE = /^[A-Z]{3}\d{3}[HY]\d$/;
/** More courses than a degree has. */
export const MAX_DRAFT = 60;

export type DraftRating = {
  code: string;
  /** Everything is null until the student answers it: nothing is filled in for them. */
  rating: number | null;
  difficulty: number | null;
  workload: number | null;
  again: boolean | null;
  prof: string;
  comment: string;
};
export type ReadyRating = DraftRating & {
  rating: number;
  difficulty: number;
  workload: number;
  again: boolean;
};

export const emptyRating = (code: string): DraftRating => ({
  code,
  rating: null,
  difficulty: null,
  workload: null,
  again: null,
  prof: "",
  comment: "",
});

/** All four questions answered. */
export const isReady = (r: DraftRating): r is ReadyRating =>
  r.rating !== null && r.difficulty !== null && r.workload !== null && r.again !== null;

const oneToFive = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.slice(0, max) : "";

/** Reads what was stored, skipping anything damaged. */
export function parseDraft(raw: string | null): DraftRating[] {
  let stored: unknown;
  try {
    stored = JSON.parse(raw ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(stored)) return [];
  const ratings = new Map<string, DraftRating>();
  for (const item of stored as unknown[]) {
    if (typeof item !== "object" || item === null) continue;
    const { code, rating, difficulty, workload, again, prof, comment } = item as Record<
      string,
      unknown
    >;
    if (typeof code !== "string" || !CODE.test(code) || ratings.has(code)) continue;
    ratings.set(code, {
      code,
      rating: oneToFive(rating),
      difficulty: oneToFive(difficulty),
      workload: oneToFive(workload),
      again: typeof again === "boolean" ? again : null,
      prof: text(prof, 80),
      comment: text(comment, 1000),
    });
  }
  return [...ratings.values()].slice(0, MAX_DRAFT);
}

// Used when the browser refuses to store anything, so the page still works until it's closed.
const memory = new Map<string, string>();

const keyFor = (owner: string | null) => (owner ? `${KEY}.${owner}` : KEY);

/** The stored text for an account, or for this device when `owner` is null. */
export function draftSnapshot(owner: string | null): string | null {
  const key = keyFor(owner);
  try {
    return memory.get(key) ?? window.localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

export const readDraft = (owner: string | null) => parseDraft(draftSnapshot(owner));

export function writeDraft(owner: string | null, ratings: DraftRating[]) {
  const key = keyFor(owner);
  const raw = JSON.stringify(ratings.slice(0, MAX_DRAFT));
  try {
    if (ratings.length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, raw);
    memory.delete(key);
  } catch {
    memory.set(key, raw);
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** Runs `listener` when a draft changes, in this tab or another one. */
export function onDraftChange(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", listener);
  };
}

/** Moves ratings started while signed out into the account that just signed in. */
export function adoptDeviceDraft(userId: string) {
  const device = readDraft(null);
  if (device.length === 0) return;
  const merged = new Map(readDraft(userId).map((r) => [r.code, r]));
  for (const r of device) if (!merged.has(r.code) || isReady(r)) merged.set(r.code, r);
  writeDraft(userId, [...merged.values()]);
  writeDraft(null, []);
}
