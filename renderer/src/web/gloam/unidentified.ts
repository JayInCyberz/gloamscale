import { ITEMS_ITERATOR } from "@/assets/data";
import { ItemRarity, ParsedItem } from "@/parser";
import { aOrAn } from "./words";

const known = new Map<string, string[]>();
/** Every unique that is made on this base */
export function uniquesOn(base: string): string[] {
  let names = known.get(base);
  if (!names) {
    names = [
      ...ITEMS_ITERATOR('": "UNIQUE"', [`"base": ${JSON.stringify(base)}`]),
    ].map((u) => u.refName);
    known.set(base, (names = [...new Set(names)]));
  }
  return names;
}

const MOST = 6;
/** What an unidentified unique can turn out to be, the dearest first; empty for all else */
export function sayUnidentified(
  item: Pick<ParsedItem, "rarity" | "isUnidentified" | "info">,
  exOf: (name: string, base: string) => number | null,
  fmt: (ex: number) => string,
): string {
  if (!item.isUnidentified || item.rarity !== ItemRarity.Unique) return "";
  const base = item.info.unique?.base ?? item.info.refName;
  const can = uniquesOn(base)
    .map((name) => ({ name, ex: exOf(name, base) }))
    .sort((a, b) => (b.ex ?? 0) - (a.ex ?? 0));
  const say = (u: (typeof can)[number]) =>
    u.ex ? `${u.name} (${fmt(u.ex)})` : u.name;
  if (!can.length) return "";
  if (can.length === 1)
    return `Only one unique is made on ${aOrAn(base)}: ${say(can[0])}.`;
  const shown = can.slice(0, MOST).map(say);
  const rest = can.length - shown.length;
  const last = rest ? `${rest} more` : shown.pop()!;
  return `A unique ${base} can be ${shown.join(", ")} or ${last}. The dear ones are rarer as a rule.`;
}
