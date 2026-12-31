// Which of your listings are in the game's Sales History, or in the trade
// site's history page you pasted. As far as known the game logs nothing when
// something sells from a merchant tab, so these two are the only places that
// tell. A sale is only marked by itself when there is no doubt about it.
import type { ScreenLabel } from "../../../../ipc/types";
import { distance, plain } from "./rewards";
import { Maybe, Sale, sayMaybe, sell, suspect } from "./sales";

/** One line that may hold a name, with what stands under and beside it */
export interface Entry {
  text: string;
  below: string;
  amount?: number;
  currency?: string;
  /** read off a picture: small numbers come out wrong, names don't */
  rough?: true;
}

const COIN =
  /(\d+(?:[.,]\d+)?)\s*[x×]?\s*(exalted|divine|chaos|annul|regal|alch|mirror|transmute|aug|vaal)/i;
const priceIn = (text: string) => {
  const m = COIN.exec(text.replace(/(\d),(\d{3})\b/g, "$1$2"));
  if (!m) return null;
  const amount = Number(m[1].replace(",", "."));
  return amount > 0 ? { amount, currency: m[2].toLowerCase() } : null;
};

/** The lines of a page you copied. `isBase` tells where the next item starts. */
export function entriesOf(
  text: string,
  isBase: (line: string) => boolean,
): Entry[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 20_000);
  const bases = lines.map((l) => isBase(l));
  return lines.map((line, i) => {
    let price = priceIn(line);
    // its price stands somewhere under its mods, before the next item
    for (let n = i + 1; !price && n < lines.length && n < i + 45; n++) {
      if (bases[n] && n > i + 1) break;
      price = priceIn(lines[n]);
    }
    return { text: line, below: lines[i + 1] ?? "", ...price };
  });
}

/** What was read off the game window. A number in the same row is its price. */
export function entriesFrom(labels: ScreenLabel[]): Entry[] {
  const number = (t: string) => {
    const m = /^[x×]?\s?(\d{1,5})\s?[x×]?$/.exec(t.trim());
    return m ? Number(m[1]) : null;
  };
  const names = labels.filter((l) => /[a-z]{3}/i.test(l.text));
  return names.map((l) => {
    const tall = l.y1 - l.y0;
    const under = names
      .filter(
        (o) =>
          o !== l &&
          o.y0 >= l.y0 + tall * 0.5 &&
          o.y0 < l.y1 + tall * 1.4 &&
          o.x0 < l.x1 &&
          o.x1 > l.x0,
      )
      .sort((a, b) => a.y0 - b.y0)[0];
    const last = under ?? l;
    const beside = labels
      .filter(
        (o) =>
          o.x0 >= l.x1 &&
          (o.y0 + o.y1) / 2 > l.y0 - tall * 0.3 &&
          (o.y0 + o.y1) / 2 < last.y1 + tall * 0.3,
      )
      .sort((a, b) => a.x0 - b.x0);
    const price = beside.map((o) => priceIn(o.text)).find(Boolean);
    const amount = beside.map((o) => number(o.text)).find((n) => n);
    return {
      text: l.text,
      below: under?.text ?? "",
      rough: true as const,
      ...(price ?? (amount ? { amount } : {})),
    };
  });
}

/** The words on a rare that are its own, and its base */
function partsOf(s: Sale) {
  const cut = s.name.replace(/ ×\d+$/, "");
  const at = cut.lastIndexOf(", ");
  return at > 0 && !cut.endsWith(", unidentified")
    ? { own: plain(cut.slice(0, at)), base: plain(cut.slice(at + 2)) }
    : { own: plain(cut), base: "" };
}
const slips = (key: string) => Math.floor(key.length / 7);
const same = (a: string, b: string) =>
  a === b || (b.length > 6 && distance(a, b, slips(b)) <= slips(b));

/** "Belt" is enough of "Heavy Belt" when the rare's own name is right above it */
const isBase = (text: string, base: string) =>
  same(text, base) ||
  (text.length > 3 && (base.endsWith(text) || base.startsWith(text)));

/** Does this line hold that item's name? */
function names(e: Entry, own: string, base: string): boolean {
  const text = plain(e.text);
  // a unique may have its base behind it on the same line
  if (!base) return same(text, own) || (own.length > 5 && text.startsWith(own));
  return (
    same(text, own + base) ||
    same(text, base + own) ||
    // the name alone on its line needs its base right under it
    (same(text, own) && isBase(plain(e.below), base))
  );
}

/** listings that may share one sale */
const MOST = 6;

export interface Scan {
  list: Sale[];
  /** marked as sold */
  sold: number;
  /** listings that wait for your yes */
  ask: number;
  /** sales in it that you had marked already */
  known: number;
}

/**
 * `sure`: mark what is beyond doubt; else everything waits for your yes.
 * A rare's name is its own, so with its base it can't be another one. A price
 * that differs, where it could be read well, still waits for you.
 * Uniques, magic items and stacks have namesakes and always wait.
 */
export function scan(
  list: Sale[],
  entries: Entry[],
  now: number,
  sure: boolean,
): Scan {
  const open = list.filter((s) => !s.soldAt);
  const done = list.filter((s) => s.soldAt);
  const used = new Set<Entry>();
  let known = 0;
  let out = list;
  const asked = new Set<string>();
  const marked: string[] = [];

  const groups = new Map<string, Sale[]>();
  for (const s of open) {
    if (s.bare) continue;
    const { own, base } = partsOf(s);
    if (own.length < 4) continue;
    const id = `${own}|${base}`;
    groups.set(id, [...(groups.get(id) ?? []), s]);
  }
  const idOf = (s: Sale) => {
    const { own, base } = partsOf(s);
    return `${own}|${base}`;
  };
  const ask = (keys: Sale[], e: Entry, said: string, n: number) => {
    const maybe: Maybe = {
      id: `${now.toString(36)}-${n}`,
      at: now,
      from: "history",
      said,
      ...(!e.rough && e.amount && { amount: e.amount }),
      ...(!e.rough && e.currency && { currency: e.currency }),
    };
    for (const s of keys) {
      if (asked.has(s.key) || s.denied?.includes(sayMaybe(maybe))) continue;
      asked.add(s.key);
      out = suspect(out, s.key, maybe);
    }
  };

  let n = 0;
  // sales you marked before are in there too, and hold their lines
  for (const s of done) {
    const { own, base } = partsOf(s);
    if (s.bare || own.length < 4) continue;
    const hit = entries.find((e) => !used.has(e) && names(e, own, base));
    if (!hit) continue;
    used.add(hit);
    known += 1;
  }
  for (const [id, group] of groups) {
    const [own, base] = id.split("|");
    const hits = entries.filter((e) => !used.has(e) && names(e, own, base));
    for (const e of hits) {
      used.add(e);
      const left = group.filter(
        (s) => !asked.has(s.key) && !marked.includes(s.key),
      );
      if (!left.length) break;
      const fits = left.filter((s) => e.rough || samePrice(s, e));
      const again = done.some((s) => idOf(s) === id);
      if (sure && base && group.length === 1 && fits.length === 1 && !again) {
        out = sell(out, fits[0].key, now).map((s) =>
          s.key === fits[0].key && s.soldAt === now
            ? { ...s, read: true as const }
            : s,
        );
        marked.push(fits[0].key);
      } else {
        ask(fits.length ? fits : left, e, group[0].name, n++);
      }
    }
  }
  // listings that lost their name: a sold one of that base at that price
  const bases = new Map<string, Sale[]>();
  for (const s of open)
    if (s.bare)
      bases.set(plain(s.name), [...(bases.get(plain(s.name)) ?? []), s]);
  for (const [base, group] of bases) {
    entries.forEach((e, i) => {
      const text = plain(e.text);
      const alone = same(text, base);
      // the line whose base this is
      const above = entries.slice(0, i).findLast((x) => x.below === e.text);
      if (used.has(e) || (alone && above && used.has(above))) return;
      if (!alone && !(text.endsWith(base) && text.length > base.length)) return;
      const free = group.filter((s) => !asked.has(s.key));
      const priced = free.filter((s) => e.amount != null && samePrice(s, e));
      const left = priced.length || !e.rough ? priced : free;
      // too many to tell apart
      if (!left.length || left.length > MOST) return;
      used.add(e);
      const own = alone
        ? (above?.text ?? "")
        : e.text.slice(0, e.text.length - group[0].name.length).trim();
      const said = own ? `${own}, ${group[0].name}` : group[0].name;
      ask(left, e, said, n++);
    });
  }
  return { list: out, sold: marked.length, ask: asked.size, known };
}
/** what couldn't be read is no reason to doubt it; another number is */
const samePrice = (s: Sale, e: Entry) =>
  (e.amount == null || e.amount === s.amount) &&
  (e.currency == null || e.currency === s.currency);

/** How many of your listings have their name on the screen */
export const namesIn = (list: Sale[], entries: Entry[]): number =>
  list.filter((s) => {
    const { own, base } = partsOf(s);
    return (
      !s.bare && own.length > 3 && entries.some((e) => names(e, own, base))
    );
  }).length;

export function sayScan({ sold, ask, known }: Scan): string {
  const parts = [
    sold && `${sold} marked as sold`,
    ask && `${ask} to confirm on the page Market, Selling`,
  ].filter(Boolean);
  if (parts.length) return `Sales History: ${parts.join(", ")}.`;
  return known
    ? "Sales History: all of these are marked as sold already."
    : "Sales History: none of these is on your Selling list.";
}
