const ORIGIN = "https://courseflix.invalid";

const isUnsafeChar = (ch: string) =>
  ch === "\\" || ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127;

/**
 * The page to return to after signing in. Only same-site paths are allowed, so a
 * crafted `?redirect=` link can't send someone to another site. Browsers strip tabs
 * and newlines from URLs ("/\t/evil.com" becomes "//evil.com"), so control
 * characters are rejected, and the path must still resolve to this site.
 */
export function safeAuthRedirect(path?: string) {
  if (!path || !path.startsWith("/") || [...path].some(isUnsafeChar)) return "/";
  try {
    return new URL(path, ORIGIN).origin === ORIGIN ? path : "/";
  } catch {
    return "/";
  }
}

const AFTER_SIGN_UP = "courseflix.after-sign-up";

/** Confirming an email opens a new tab, so where the student was headed is kept here. */
export function rememberDestination(path: string) {
  try {
    if (path === "/") window.localStorage.removeItem(AFTER_SIGN_UP);
    else window.localStorage.setItem(AFTER_SIGN_UP, path);
  } catch {
    // Private browsing: they land on the home page instead.
  }
}

/** Where to go once signed in, used up by asking. */
export function takeDestination(redirect?: string): string {
  let kept: string | null = null;
  try {
    kept = window.localStorage.getItem(AFTER_SIGN_UP);
    window.localStorage.removeItem(AFTER_SIGN_UP);
  } catch {
    // Nothing was kept.
  }
  return safeAuthRedirect(redirect ?? kept ?? undefined);
}
