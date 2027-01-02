// GGG's own notes on patches and hotfixes, off the list that poe2db keeps of
// their posts. No Vue here, so it can be tested alone.
import { readNotes, type Term } from "./patch";

export const NEWS_URL = "poe2db.tw/us/news";
export interface Notes {
  id: number;
  title: string;
  /** "2027-01-02" */
  day: string;
  link: string;
  lines: string[];
}
/** a note this long is a whole patch: only what touches you is worth showing */
export const LONG = 25;

const SIGNS: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  nbsp: " ",
};
const plain = (t: string) =>
  t
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&(\w+);/g, (all, name) => SIGNS[name] ?? all);

const ROW =
  /data-bs-target='#post(\d+)'.*?href='(https:\/\/[^']+)'>([^<]*)<\/a>.*?<td>(\d\d)\/(\d\d)<\/tr><tr class='collapse' id='post\d+'><td colspan='5'>(.*?)<\/tr>/gs;
/** Patches and hotfixes only, the newest first */
export function readNews(page: string, now: number): Notes[] {
  const year = new Date(now).getFullYear();
  return [...page.matchAll(ROW)].flatMap(
    ([, id, link, name, month, date, body]) => {
      const title = plain(name).trim();
      if (!/\bhotfix\b|patch notes/i.test(title)) return [];
      // the list leaves the year out; a day ahead can be the time zone
      const at = Date.parse(`${year}-${month}-${date}T00:00Z`);
      const of = at > now + 2 * 864e5 ? year - 1 : year;
      const lines = plain(body)
        .split("\n")
        .map((l) =>
          l
            .replace(/[’‘]/g, "'")
            .replace(/\s+/g, " ")
            .trim()
            .replace(/^[-*•·]\s*/, ""),
        )
        .filter((l) => l && l !== title);
      return [
        { id: Number(id), title, link, day: `${of}-${month}-${date}`, lines },
      ];
    },
  );
}

/** The lines that name something of yours */
export function yoursIn(n: Notes, terms: Term[]) {
  // it gives a very long line back cut off
  const found = readNotes(n.lines.join("\n"), terms).map((x) => x.line);
  return new Set(n.lines.filter((l) => found.some((f) => l.startsWith(f))));
}
