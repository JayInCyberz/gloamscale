// What the character panel says, from the words read off a picture of it.
// The panel lists "Cold Resistance" beside "31% (Uncapped 31% Max 75%)".
// A number that does not add up is left out instead of guessed.
import type { SheetText, SheetWord } from "@ipc/types";
import { Element, ELEMENTS, GloamConfig } from "./config";
import { baseClass, KITS } from "./kit";

export interface SheetRead {
  /** uncapped, as everywhere in this app */
  res: Partial<Record<Element, number>>;
  /** found, but the number was not clear */
  unclear: Element[];
  level: number | null;
  /** "Assassin" or "Shadow", as the panel puts it */
  className: string;
  stats: Partial<
    Record<"Life" | "Evasion" | "EnergyShield" | "Armour", number>
  >;
  /** it is the panel, even if the resistances are scrolled out of sight */
  panel: boolean;
}

/** Words beside each other, left to right */
function rowsOf(words: SheetWord[]): SheetWord[][] {
  const rows: SheetWord[][] = [];
  for (const w of [...words].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const mid = (w.y0 + w.y1) / 2;
    const row = rows.at(-1);
    const last = row?.[0];
    // commas and dashes are small, so the row's first full word sets its height
    if (last && mid > last.y0 && mid < last.y1) row!.push(w);
    else rows.push([w]);
  }
  return rows.map((r) => r.sort((a, b) => a.x0 - b.x0));
}

function off(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length];
}
const like = (word: string, want: string) =>
  off(word.toLowerCase().replace(/[^a-z]/g, ""), want) <=
  (want.length > 6 ? 2 : want.length > 4 ? 1 : 0);

/** "Lighming" is Lightning: no other element is as close */
function elementIn(word: string | undefined): Element | undefined {
  const w = (word ?? "").toLowerCase().replace(/[^a-z]/g, "");
  return ELEMENTS.map((el) => ({ el, far: off(w, el) / el.length }))
    .filter((x) => x.far <= 0.5 && x.el[0] === w[0])
    .sort((a, b) => a.far - b.far)[0]?.el;
}

const PERCENT = /(-?\d{1,3})\s*%/g;

/** "31% (Uncapped 31% Max 75%)": what counts, or null when the numbers disagree */
export function readRes(text: string): number | null {
  // a dash can end up as a word of its own
  const joined = text.replace(/-\s+(?=\d)/g, "-");
  const all = [...joined.matchAll(PERCENT)].map((m) => Number(m[1]));
  if (!all.length) return null;
  const [now, uncapped, max] = all;
  if (all.length === 1) return now >= -200 && now <= 90 ? now : null;
  if (/m[a4]x/i.test(text) && all.length === 2) {
    // one of the two others was not read
    return null;
  }
  const cap = max ?? 75;
  if (cap < 50 || cap > 90) return null;
  return Math.min(uncapped, cap) === now ? uncapped : null;
}

export function readSheet({ words, rows }: SheetText): SheetRead {
  const out: SheetRead = {
    res: {},
    unclear: [],
    level: null,
    className: "",
    stats: {},
    panel: false,
  };
  const names = Object.entries(KITS).flatMap(([c, k]) => [
    c,
    ...k.ascendancies,
  ]);
  for (const row of rowsOf(words)) {
    const text = row.map((w) => w.text).join(" ");
    const at = row.findIndex((w) => like(w.text, "resistance"));
    if (at > 0) {
      const el = elementIn(row[at - 1].text);
      // "Maximum Fire Resistance" is another line
      const maximum = at > 1 && like(row[at - 2].text, "maximum");
      const rest = row
        .slice(at + 1)
        .map((w) => w.text)
        .join(" ");
      if (el && !maximum && /\d/.test(rest) && out.res[el] == null) {
        out.panel = true;
        const n = readRes(rest);
        if (n != null) out.res[el] = n;
        else out.unclear.push(el);
      }
    }
    if (row.length === 1 && like(row[0].text, "resistances")) out.panel = true;

    const cls = names.find((n) => new RegExp(`\\b${n}\\b`, "i").test(text));
    const level = /\blevel:?\s+(\d{1,3})\b/i.exec(text);
    if (cls && !out.className && row.length <= 6) {
      out.className = cls;
      // the level of an area or an item stands without a class
      const n = Number(level?.[1]);
      if (n >= 1 && n <= 100) out.level = n;
    }
    for (const [label, key] of [
      [/^(maximum )?life /i, "Life"],
      [/^evasion rating /i, "Evasion"],
      [/^(maximum )?energy shield /i, "EnergyShield"],
      [/^armour /i, "Armour"],
    ] as const) {
      const n = label.test(text) && /^\D*(\d{1,3}(?:,\d{3})*|\d+)$/.exec(text);
      if (!n) continue;
      out.panel = true;
      out.stats[key] ??= Number(n[1].replace(/,/g, ""));
    }
  }
  for (const text of rows) {
    const w = text.split(" ");
    const at = w.findIndex((x) => like(x, "resistance"));
    const el = at > 0 ? elementIn(w[at - 1]) : undefined;
    if (!el || out.res[el] != null) continue;
    if (at > 1 && like(w[at - 2], "maximum")) continue;
    const n = readRes(w.slice(at + 1).join(" "));
    if (n != null) out.res[el] = n;
  }
  out.unclear = out.unclear.filter((el) => out.res[el] == null);
  return out;
}

export interface SheetChange {
  what: string;
  from: number | null;
  to: number;
}
export type SheetBefore = Pick<GloamConfig, "res" | "level" | "character">;

/** Takes the numbers over. Gives back what changed, and how it was before. */
export function applySheet(
  cfg: GloamConfig,
  read: SheetRead,
): { changes: SheetChange[]; before: SheetBefore } {
  const before = JSON.parse(
    JSON.stringify({
      res: cfg.res,
      level: cfg.level,
      character: cfg.character,
    }),
  ) as SheetBefore;
  const changes: SheetChange[] = [];
  for (const el of ELEMENTS) {
    const to = read.res[el];
    if (to == null || to === cfg.res[el]) continue;
    changes.push({ what: el, from: cfg.res[el], to });
  }
  cfg.res = { ...cfg.res, ...read.res };
  // levels only go up, so a lower one is a digit that was not read
  if (read.level && read.level > cfg.level) {
    changes.push({ what: "level", from: cfg.level, to: read.level });
    cfg.level = read.level;
  }
  if (cfg.character) {
    cfg.character.stats = { ...cfg.character.stats, ...read.stats };
  }
  return { changes, before };
}

/** The panel belongs to another class than the character in use */
export const otherClass = (read: SheetRead, now: string) =>
  Boolean(read.className && now && baseClass(read.className) !== now);
