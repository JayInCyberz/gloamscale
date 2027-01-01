// Runes and soul cores tried on your whole build, in each piece you wear. One
// over another destroys the old one, so each counts against the one it replaces.
import { ITEM_BY_REF, ITEMS_ITERATOR } from "@/assets/data";
import type { GloamConfig } from "./config";
import { pickSkill, runeAdds, runesIn, skillsOf } from "./full-damage";
import { both, type Gain } from "./gains";
import { SEEN } from "./line-gains";
import { shieldless } from "./prospero";
import type { PriceOf } from "./runes";

export const RUNE_SLOTS = [
  "Set I main hand",
  "Set I off hand",
  "Helmet",
  "Body armour",
  "Gloves",
  "Boots",
];
/** What comes out does something no number shows, so it may be there for that */
export const outIsBlind = (s: RuneSlot) =>
  s.blind.some((b) => b.rune === s.out?.rune);
export interface RuneTry {
  rune: string;
  does: string;
  gain: Gain;
  ex: number;
}
export interface RuneSlot {
  slot: string;
  /** what comes out; null when the socket is empty */
  out: { rune: string; does: string } | null;
  /** the best first; none when yours is the best */
  tries: RuneTry[];
  /** runes of yours in this piece that no number can show */
  blind: Array<{ rune: string; does: string }>;
}

const linesFor = (rune: string, category: string) =>
  (ITEM_BY_REF("ITEM", rune)?.[0]?.augment ?? []).filter((l) =>
    (l.categories as string[]).includes(category),
  );
/** "+22% to Cold Resistance" */
export function runeDoes(rune: string, category: string): string {
  return linesFor(rune, category)
    .map((l) => {
      let i = 0;
      const said = l.string.replace(/#/g, () => String(l.values[i++] ?? "?"));
      return (/^[\d.]+%? to /.test(said) ? `+${said}` : said)
        .replace(/\n/g, " ")
        .replace(/^-(.+?%) increased/, "$1 reduced");
    })
    .join(", ");
}
let names: string[] | null = null;
const allRunes = () =>
  (names ??= [...ITEMS_ITERATOR('"augment":')]
    .filter((i) => i.augment?.length)
    .map((i) => i.refName));
const FAMILY = /^(?:(Lesser|Greater|Perfect) )?(\w+ Rune)$/;
const BIGGER: Record<string, string[]> = {
  "Lesser ": ["", "Greater ", "Perfect "],
  "": ["Greater ", "Perfect "],
  "Greater ": ["Perfect "],
};
/** A stronger one of the same kind costs no more, so nobody buys this one */
export function pointless(rune: string, ex: number, priceOf: PriceOf) {
  const m = FAMILY.exec(rune);
  return Boolean(
    m &&
    BIGGER[m[1] ? `${m[1]} ` : ""]?.some((size) => {
      const other = priceOf(size + m[2]);
      return other != null && other <= ex;
    }),
  );
}
/** the best first, without those that something better undercuts */
export function worthBuying(tries: RuneTry[]): RuneTry[] {
  let least = Infinity;
  return [...tries]
    .sort((a, b) => both(b.gain) - both(a.gain) || a.ex - b.ex)
    .filter((t) => {
      const keep = t.ex < least;
      least = Math.min(least, t.ex);
      return keep;
    });
}
/** It stays in for good: not even another rune takes its place */
export const isBound = (rune: string) =>
  (ITEM_BY_REF("ITEM", rune)?.[0]?.augment ?? []).some((a) => a.socketBound);
/** the plain ones may go in as often as you like */
export const PLAIN = /^((Lesser|Greater|Perfect) )?\w+ Rune$/;

/** undefined slots are left out; `left`: still being tried */
export function rankRunes(
  cfg: GloamConfig,
  priceOf: PriceOf,
  /** just this one, whatever it costs and does */
  only?: string,
): { slots: RuneSlot[]; left: number } {
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  if (!skill) return { slots: [], left: 1 };
  let left = 0;
  const gain = (slot: string, rune: string, at: number) => {
    const swap = { slot, rune, at };
    const damage = runeAdds(cfg, skill, swap);
    // on a weapon next to none keeps you alive, and asking takes a while
    const survival = /hand$/.test(slot)
      ? null
      : runeAdds(cfg, skill, swap, "runesGuard");
    if (damage === undefined || survival === undefined) {
      left++;
      return undefined;
    }
    return damage === null ? null : { damage, survival, whole: true };
  };
  const pieces = RUNE_SLOTS.flatMap((slot) => {
    const w = cfg.worn.find((x) => x.slot === slot);
    if (!w?.category || (only && !linesFor(only, w.category).length)) return [];
    const runes = runesIn(cfg, skill, slot);
    if (runes === undefined) left++;
    return runes?.length ? [{ slot, category: w.category, runes }] : [];
  });
  if (left) return { slots: [], left };
  const mine = new Set(pieces.flatMap((p) => p.runes));
  const noBlock = shieldless(cfg);
  const slots = pieces.flatMap(({ slot, category, runes }): RuneSlot[] => {
    // the one that would be missed least, an empty socket before any
    const free = runes
      .map((rune, i) => ({ rune, i }))
      .filter((r) => !isBound(r.rune));
    const out = free.map(({ rune, i }) => ({
      rune,
      at: i + 1,
      does: runeDoes(rune, category),
      gone: rune === "None" ? null : gain(slot, "None", i + 1),
    }));
    if (out.some((o) => o.gone === undefined)) return [];
    const none = out.find((o) => o.rune === "None");
    const blind = out.filter(
      (o) => o.gone && Math.abs(both(o.gone)) <= SEEN && o !== none,
    );
    const seen = out.filter((o) => o !== none && !blind.includes(o));
    const from =
      none ??
      seen.sort(
        (a, b) => (b.gone ? both(b.gone) : 0) - (a.gone ? both(a.gone) : 0),
      )[0] ??
      blind[0];
    if (!from) return [];
    const tries = (only ? [only] : allRunes()).flatMap((rune): RuneTry[] => {
      if (rune === from.rune || (mine.has(rune) && !PLAIN.test(rune)))
        return [];
      const lines = linesFor(rune, category);
      if (!lines.length) return [];
      const does = runeDoes(rune, category);
      // the engine lets you block with bare hands
      if (noBlock && /Block chance/.test(does)) return [];
      const ex = priceOf(rune) ?? (only ? 0 : null);
      if (ex == null) return [];
      if (!only && ex > (cfg.budgetEx || 1)) return [];
      if (!only && pointless(rune, ex, priceOf)) return [];
      const g = gain(slot, rune, from.at);
      return g && (only || both(g) > 0.005)
        ? [{ rune, does, gain: g, ex }]
        : [];
    });
    return [
      {
        slot,
        out: none ? null : { rune: from.rune, does: from.does },
        tries: worthBuying(tries),
        blind: blind.map(({ rune, does }) => ({ rune, does })),
      },
    ];
  });
  return { slots, left };
}
