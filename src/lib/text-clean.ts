/**
 * String cleaners shared by every write path. Postgres `jsonb` and `text` reject NUL and lone surrogates,
 * and caps by UTF-16 `slice` can split an emoji, so every cap here counts code points.
 */

const UNSAFE_CHARS =
  /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
const CELL_CONTROLS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;

export const capPoints = (text: string, max: number): string => {
  if (text.length <= max) return text;
  const letters = Array.from(text.length > max * 2 ? text.slice(0, max * 2) : text);
  return letters.slice(0, max).join("");
};

/** A name or label: unsafe characters become a space, runs of spaces collapse, trimmed, capped by code points. */
export function cleanLabel(value: unknown, max: number): string {
  const text = typeof value === "string" ? value : "";
  return capPoints(text.replace(UNSAFE_CHARS, " ").replace(/\s+/g, " ").trim(), max).trim();
}

/** A one-line text kept as typed (spaces untouched): unsafe characters become a space, capped by code points. */
export const cleanLine = (value: unknown, max: number): string =>
  capPoints(typeof value === "string" ? value.replace(UNSAFE_CHARS, " ") : "", max);

/**
 * The text of a cell: tab, newline and carriage return stay, and so do direction marks (they are part of
 * right-to-left text). Other control characters are dropped, a lone surrogate becomes U+FFFD, and the cap
 * counts code points.
 */
export const cleanCellText = (value: string, max: number): string =>
  capPoints(value.replace(CELL_CONTROLS, "").replace(LONE_SURROGATE, "\ufffd"), max);

/** A row id from outside: unsafe characters dropped, trimmed, capped by code points. Empty when nothing is left. */
export const cleanRowId = (value: unknown, max: number): string =>
  capPoints((typeof value === "string" ? value : "").replace(UNSAFE_CHARS, "").trim(), max);

/** Only what `jsonb` cannot store: NUL is dropped and a lone surrogate becomes U+FFFD. Everything else is kept. */
export const jsonSafe = (text: string): string => text.replace(/\u0000/g, "").replace(LONE_SURROGATE, "\ufffd");
