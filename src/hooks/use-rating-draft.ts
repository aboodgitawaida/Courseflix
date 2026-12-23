import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  MAX_DRAFT,
  adoptDeviceDraft,
  draftSnapshot,
  emptyRating,
  onDraftChange,
  parseDraft,
  readDraft,
  writeDraft,
  type DraftRating,
} from "@/lib/rating-draft";

/**
 * The ratings this person has started, kept in the browser until they're posted. `ready` is false
 * until we know who is signed in, so one person's ratings never flash up for another.
 */
export function useRatingDraft(userId: string | null, authLoading: boolean) {
  const [owner, setOwner] = useState<string | null | undefined>(undefined);
  // Unticking a course by accident shouldn't cost the answers given for it.
  const unticked = useRef(new Map<string, DraftRating>());

  useEffect(() => {
    if (authLoading) return;
    if (userId) adoptDeviceDraft(userId);
    unticked.current.clear();
    setOwner(userId);
  }, [authLoading, userId]);

  const ready = !authLoading && owner === userId;
  const raw = useSyncExternalStore(
    onDraftChange,
    () => (ready ? draftSnapshot(userId) : null),
    () => null,
  );
  const ratings = useMemo(() => parseDraft(raw), [raw]);

  /** Ticks or unticks a course. False when the list is full. */
  const toggle = useCallback(
    (code: string) => {
      const current = readDraft(userId);
      const ticked = current.find((r) => r.code === code);
      if (!ticked && current.length >= MAX_DRAFT) return false;
      if (ticked) unticked.current.set(code, ticked);
      writeDraft(
        userId,
        ticked
          ? current.filter((r) => r.code !== code)
          : [...current, unticked.current.get(code) ?? emptyRating(code)],
      );
      return true;
    },
    [userId],
  );

  /** Puts a course back after `toggle` took it off, with the answers it had. */
  const restore = useCallback(
    (code: string) => {
      if (!readDraft(userId).some((r) => r.code === code)) toggle(code);
    },
    [userId, toggle],
  );

  const answer = useCallback(
    (code: string, answers: Partial<Omit<DraftRating, "code">>) =>
      writeDraft(
        userId,
        readDraft(userId).map((r) => (r.code === code ? { ...r, ...answers } : r)),
      ),
    [userId],
  );

  const remove = useCallback(
    (codes: string[]) =>
      writeDraft(
        userId,
        readDraft(userId).filter((r) => !codes.includes(r.code)),
      ),
    [userId],
  );

  return { ready, ratings, toggle, restore, answer, remove };
}
