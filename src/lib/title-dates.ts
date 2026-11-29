import { dateLabel, longDate, parseISODate } from "./dates";

const TITLE_DATE = /(^|[^\w@.-])@(\d{4}-\d{2}-\d{2})(?![\w-])/g;

export type TitlePart = { text: string } | { date: string };

export function titleParts(title: string): TitlePart[] {
  const parts: TitlePart[] = [];
  const find = new RegExp(TITLE_DATE.source, "g");
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = find.exec(title))) {
    const [, before, iso] = match;
    if (!parseISODate(iso)) continue;
    const at = match.index + before.length;
    if (at > last) parts.push({ text: title.slice(last, at) });
    parts.push({ date: iso });
    last = at + iso.length + 1;
  }
  if (last < title.length) parts.push({ text: title.slice(last) });
  return parts;
}

export function titleText(title: string, now: Date | null): string {
  const words = titleParts(title)
    .map((part) => ("date" in part ? (now ? dateLabel(part.date, now) : longDate(part.date)) : part.text))
    .join("")
    .trim();
  return words || "Untitled";
}
