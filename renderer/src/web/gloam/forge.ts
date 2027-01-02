// The Verisium Anvil: a piece of armour keeps its mods and gets Runic Ward, and its
// base gives up some armour, evasion or energy shield for it, a low one nothing.
// Rules read on 2027-01-02 from conquestcapped.com (runeforging, 27 Dec 2026).
import type { GloamConfig, WornItem } from "./config";
import { CRESTS, FORGED, UNIQUES } from "./forge-data";
import { both, type Gain } from "./gains";
import { settleRolls } from "./pob";
import type { PriceOf } from "./runes";
import { weigher } from "./sacrifice";

export interface Forge {
  metal: "Verisium" | "Exceptional Verisium";
  amount: number;
  /** the base's own armour, evasion and energy shield, before its mods */
  now: number[];
  /** and then, with the Runic Ward last */
  then: number[];
  /** nothing but Ward changes */
  free: boolean;
}
export function forgeOf(base: string): Forge | null {
  const f = FORGED[base];
  if (!f) return null;
  const [amount, rare, now, then] = f;
  return {
    metal: rare ? "Exceptional Verisium" : "Verisium",
    amount,
    now,
    then,
    free: now.every((n, i) => n === then[i]),
  };
}
const SUMS =
  /^(Armour|Evasion Rating|Energy Shield|Runic Ward|Block [Cc]hance): .*\r?\n/gm;
/** The piece on its forged base. Its sums go: they are worked out anew. */
export const forgedText = (text: string, base: string) =>
  text
    .replace(SUMS, "")
    .split("\n")
    .map((l) => (l.trim() === base ? `Runeforged ${base}` : l))
    .join("\n");

/** undefined while it is worked out; null without a build code, or no number */
export function forgeGain(
  cfg: GloamConfig,
  w: WornItem,
  text: string,
  base: string,
): Gain | null | undefined {
  if (!cfg.character?.code) return null;
  const was = text.replace(SUMS, "");
  return weigher(cfg, w, was)(forgedText(text, base));
}

const NAMES = ["armour", "evasion", "energy shield"];
/** "armour 570 to 248" */
export const sayTrade = (f: Forge) =>
  NAMES.flatMap((n, i) =>
    f.now[i] === f.then[i] ? [] : [`${n} ${f.now[i]} to ${f.then[i]}`],
  ).join(", ");

export interface ForgeTry {
  slot: string;
  name: string;
  about: string;
  ex: number;
  gain: Gain;
  text: string;
}
/** What you wear and would forge, the most survival first */
export function rankForge(
  cfg: GloamConfig,
  texts: Record<string, string>,
  priceOf: PriceOf,
  budget: number,
): { rows: ForgeTry[]; left: number } {
  let left = 0;
  const rows = cfg.worn.flatMap((w): ForgeTry[] => {
    const text = texts[w.slot];
    if (!text || w.corrupted) return [];
    const ways: Array<Omit<ForgeTry, "gain" | "slot">> = [];
    const forge = w.rarity === "Rare" && w.base ? forgeOf(w.base) : null;
    if (forge)
      ways.push({
        name: `${forge.amount} ${forge.metal}`,
        ex: (priceOf(forge.metal) ?? 0) * forge.amount,
        text: forgedText(text, w.base!),
        about: `it keeps its mods and gets ${forge.then[3]} Runic Ward${forge.free ? "" : ` for ${sayTrade(forge)} on its base`}`,
      });
    if (w.rarity === "Unique")
      for (const f of uniqueForges(w.name, baseIn(text)))
        ways.push({
          name: sayCosts(f),
          ex: costOf(f, priceOf) ?? 0,
          text: forgedUnique(text, baseIn(text), f),
          about: `${w.name} keeps its mods, and its base changes: ${sayForm(f)}`,
        });
    const weigh = weigher(cfg, w, text.replace(SUMS, ""));
    const tried = ways
      .filter((x) => x.ex && x.ex <= budget)
      .flatMap((x) => {
        const gain = cfg.character?.code ? weigh(x.text) : null;
        if (gain === undefined) left += 1;
        return gain && both(gain) >= 0.01 ? [{ ...x, gain, slot: w.slot }] : [];
      });
    // one of its forms: it can only take one
    return tried.sort((a, b) => both(b.gain) - both(a.gain)).slice(0, 1);
  });
  return { rows: rows.sort((a, b) => both(b.gain) - both(a.gain)), left };
}

// ---- uniques, each with recipes of its own and one Crest
const STATS = [
  "armour",
  "evasion",
  "energy shield",
  "Runic Ward",
  "physical damage",
  "cold damage",
  "fire damage",
  "lightning damage",
  "chaos damage",
  "crit chance",
  "attacks per second",
  "block chance",
];
export interface UniqueForge {
  base: string;
  /** one of several bases may have the name, so it goes by this */
  id: string;
  costs: Array<{ name: string; n: number }>;
  /** "cold damage none to 30-56" */
  changes: string[];
  adds: string[];
  goes: string[];
}
const sayNumber = (s: string) => (/^0(-0)?$/.test(s) ? "none" : s);
export const uniqueForges = (name: string, base: string): UniqueForge[] =>
  UNIQUES.filter((u) => u[0] === name && u[1] === base).map(
    ([, , then, id, plain, rare, crest, changes, adds, goes]) => ({
      base: then,
      id: `Metadata/Items/${id}`,
      costs: [
        { name: CRESTS[crest], n: 1 },
        { name: "Verisium", n: plain },
        { name: "Exceptional Verisium", n: rare },
      ].filter((c) => c.n),
      changes: changes.map(
        ([i, a, b]) => `${STATS[i]} ${sayNumber(a)} to ${sayNumber(b)}`,
      ),
      adds,
      goes,
    }),
  );
/** the base a copied unique names under its own name */
export const baseIn = (text: string) =>
  text.replace(/\r/g, "").split("\n--------")[0].split("\n").pop()!.trim();
/** null when one of them has no price */
export function costOf(f: UniqueForge, priceOf: PriceOf): number | null {
  const each = f.costs.map((c) => {
    const ex = priceOf(c.name);
    return ex ? ex * c.n : null;
  });
  return each.includes(null) ? null : each.reduce<number>((a, b) => a + b!, 0);
}
const bare = (l: string) =>
  l
    .replace(/ \(implicit\)$/, "")
    .replace(/\([^)]*\d[^)]*\)|[\d.]+/g, "#")
    .replace(/#+/g, "#")
    .toLowerCase();
/** The unique as it comes off the anvil, new built-in lines with middle rolls */
export function forgedUnique(text: string, base: string, f: UniqueForge) {
  const gone = new Set(f.goes.map(bare));
  const lines = text
    .replace(/\r/g, "")
    .replace(SUMS, "")
    .split("\n")
    .filter((l) => !(/ \(implicit\)$/.test(l) && gone.has(bare(l))))
    .map((l) => (l.trim() === base ? f.base : l));
  const at = lines.findIndex((l) => /^Item Level: /.test(l));
  const built = f.adds
    .filter((l) => !/^Grants Skill/.test(l))
    .map((l) => `${settleRolls(l)} (implicit)`);
  lines.splice(
    at < 0 ? lines.length : at + 1,
    0,
    `Base Type Id: ${f.id}`,
    ...(built.length ? ["--------", ...built] : []),
  );
  return lines.join("\n");
}
export const sayCosts = (f: UniqueForge) =>
  f.costs
    .map((c) => (c.n > 1 ? `${c.n.toLocaleString("en-US")} ${c.name}` : c.name))
    .join(", ");
/** "cold damage none to 30-56; without: …; with: …" */
export const sayForm = (f: UniqueForge) =>
  [
    ...f.changes,
    ...f.adds.map((l) => `with "${l}"`),
    ...f.goes.map((l) => `without "${l}"`),
  ].join(", ");
