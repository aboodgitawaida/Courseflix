// Reads the calendar's prerequisite wording, but only when its meaning is certain. Anything else
// is left to the official sentence, which is always shown as written.

/** Courses (or a condition like "1.5 RLG credits") that count together as one option. */
export type Option = string[];
/** Something you need: any one of its options will do. */
export type Need = Option[];

const CODE = /^[A-Z]{2,4}\d{3}[HY]\d$/;
export const isCode = (text: string) => CODE.test(text);

/** Splits text around course codes, so each code can be a link. */
export const splitCodes = (text: string) => text.split(/([A-Z]{2,4}\d{3}[HY]\d)/).filter(Boolean);

type Tree = string | { join: "and" | "or"; parts: Tree[] };

const LONGEST_CONDITION = 70;
/** A way in that doesn't involve another course. */
const ESCAPE = /\b(?:permission|equivalent)\b/i;

/** All the needs, or null when the wording can't be read for certain. */
export function parsePrereqs(raw: string): Need[] | null {
  const text = raw.replace(/\s+/g, " ").trim().replace(/\.$/, "").trim();
  if (!text) return [];
  const tokens = text
    .replace(/[[{]/g, "(")
    .replace(/[\]}]/g, ")")
    .replace(/[;,]\s*(and|or)\b/gi, " $1")
    .split(/([(),]|\band\b|\bor\b)/i)
    .map((t) => t.trim())
    .filter(Boolean);
  let at = 0;

  const level = (nested: boolean): Tree | null => {
    const parts: Tree[] = [];
    const joins: Array<"and" | "or" | ","> = [];
    let wantsPart = true;
    while (at < tokens.length) {
      const token = tokens[at]!;
      if (token === ")") break;
      if (wantsPart) {
        at++;
        if (token === "(") {
          const inner = level(true);
          if (!inner || tokens[at++] !== ")") return null;
          parts.push(inner);
        } else if (/^(?:and|or|,)$/i.test(token) || !isPlain(token)) return null;
        else parts.push(token);
      } else {
        if (!/^(?:and|or|,)$/i.test(token)) return null; // two things side by side
        at++;
        joins.push(token.toLowerCase() as "and" | "or" | ",");
      }
      wantsPart = !wantsPart;
    }
    if (wantsPart || (nested && tokens[at] !== ")") || (!nested && at < tokens.length)) return null;
    if (parts.length === 1) return parts[0]!;

    const words = joins.filter((j) => j !== ",");
    const kinds = new Set(words);
    if (kinds.size === 1) return { join: words[0] as "and" | "or", parts };
    // "A and B or permission of instructor" can only be read one way.
    const last = parts.at(-1)!;
    if (
      joins.at(-1) === "or" &&
      joins.slice(0, -1).every((j) => j === "and") &&
      typeof last === "string" &&
      !isCode(last) &&
      ESCAPE.test(last)
    )
      return { join: "or", parts: [{ join: "and", parts: parts.slice(0, -1) }, last] };
    return null;
  };

  const tree = level(false);
  return tree === null ? null : toNeeds(tree);
}

/**
 * A course code, or a short condition that isn't a sentence of its own. "1.0 credit from A" is
 * out: the list that follows needs two of its courses, not one.
 */
const isPlain = (text: string) =>
  isCode(text) ||
  (!/\bfrom\b/i.test(text) &&
    text.length <= LONGEST_CONDITION &&
    !/[:;/]|\. |https?/.test(text) &&
    /[a-z0-9]/i.test(text));

const joined = (tree: Tree, join: "and" | "or"): Tree[] =>
  typeof tree !== "string" && tree.join === join
    ? tree.parts.flatMap((part) => joined(part, join))
    : [tree];

function toNeeds(tree: Tree): Need[] | null {
  const needs: Need[] = [];
  for (const need of joined(tree, "and")) {
    const options: Option[] = [];
    for (const option of joined(need, "or")) {
      const together = joined(option, "and");
      if (!together.every((part) => typeof part === "string")) return null; // too deep to draw
      options.push(together as string[]);
    }
    needs.push(options);
  }
  return needs;
}
