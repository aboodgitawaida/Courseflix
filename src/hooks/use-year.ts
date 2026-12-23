import { useSyncExternalStore } from "react";

// The student's year, kept on this device (and on their profile when signed in).

const KEY = "courseflix.year";
const EVENT = "courseflix:year";

export const YEARS = [1, 2, 3, 4] as const;
export const yearLabel = (year: number) =>
  ["1st year", "2nd year", "3rd year"][year - 1] ?? "4th year or later";

function readYear(): number | null {
  try {
    const year = Number(localStorage.getItem(KEY));
    return Number.isInteger(year) && year >= 1 && year <= 5 ? year : null;
  } catch {
    return null;
  }
}

export function saveYear(year: number | null) {
  try {
    if (year) localStorage.setItem(KEY, String(year));
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage the feed just isn't sorted by year.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** 1 to 5, or null when they haven't said (and on the server). */
export const useYear = () => useSyncExternalStore(subscribe, readYear, () => null);
