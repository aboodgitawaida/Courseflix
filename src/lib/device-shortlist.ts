// Courses saved by someone who isn't signed in. They stay in this browser until the person
// signs in, when DeviceShortlistSync moves them to the account.
const KEY = "courseflix.shortlist.device";
/** The same shape the database accepts. */
const CODE = /^[A-Z]{3}\d{3}[HY]\d$/;
const MAX = 200;

/** Newest first, like the account's list. */
export function readDeviceShortlist(): string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(stored)) return [];
    const codes = stored.filter((c): c is string => typeof c === "string" && CODE.test(c));
    return [...new Set(codes)].slice(0, MAX);
  } catch {
    return [];
  }
}

function write(codes: string[]) {
  try {
    if (codes.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(codes));
  } catch {
    throw new Error("This browser is blocking saved data. Sign in to save courses.");
  }
}

export function saveToDevice(code: string) {
  const codes = readDeviceShortlist().filter((c) => c !== code);
  if (codes.length >= MAX) throw new Error("Your list is full. Sign in to save more courses.");
  write([code, ...codes]);
}

export function removeFromDevice(codes: string[]) {
  write(readDeviceShortlist().filter((c) => !codes.includes(c)));
}
