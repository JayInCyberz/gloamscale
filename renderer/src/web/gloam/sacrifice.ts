// What still works on a corrupted piece. An Orb of Sacrifice raises the enchantment
// a Vaal Orb put there and takes out one random mod, once per enchantment, on rares
// only. Read on 2027-01-02: allthings.how (corrupted items, 20 Dec 2026),
// conquestcapped.com (corruption, 17 Dec 2026) and timesaver.gg (double corruption,
// 30 Dec 2026), which counted 199 Architect's Orbs: 91 pieces lived.
import { ItemCategory } from "@/parser";
import type { GloamConfig, WornItem } from "./config";
import { triedOn } from "./full-damage";
import { both, type Gain } from "./gains";
import { untagged } from "./line-gains";
import { settleRolls } from "./pob";
import { RAISED, RAISED_JEWEL } from "./sacrifice-data";
import { guessOn, without } from "./sure";

const C = ItemCategory;
const JEWELLERY = [C.Amulet, C.Ring, C.Belt];
const ARMOUR = [
  C.BodyArmour,
  C.Helmet,
  C.Gloves,
  C.Boots,
  C.Buckler,
  C.TowerShield,
  C.Targe,
  C.CrestShield,
  C.Focus,
];
export const SACRIFICES = [
  "Kamasa's Orb of Sacrifice",
  "Kopec's Orb of Sacrifice",
  "Yaomac's Orb of Sacrifice",
] as const;
export const ARCHITECT = "Architect's Orb";
export const SIPHONER = "Vaal Siphoner";
export const isJewellery = (c: ItemCategory | undefined) =>
  c != null && JEWELLERY.includes(c);
/** the one that works on this kind of gear */
export const sacrificeFor = (c: ItemCategory | undefined) =>
  SACRIFICES[isJewellery(c) ? 0 : ARMOUR.includes(c as ItemCategory) ? 1 : 2];

const RANGE = /\((-?[\d.]+)-(-?[\d.]+)\)|(\d+(?:\.\d+)?)/g;
const refOf = (line: string) => line.replace(RANGE, "#");
const first = (line: string) => {
  const m = new RegExp(RANGE.source).exec(line);
  return m?.[3]
    ? [Number(m[3]), Number(m[3])]
    : [Number(m?.[1]), Number(m?.[2])];
};
/** "(10-15)% ..." is what a Vaal Orb puts there; null when nothing raises it */
function raiser(list: Record<string, string>) {
  const known = Object.entries(list).map(([from, to]) => {
    const [a, b] = first(from);
    return { ref: refOf(from), lo: Math.min(a, b), hi: Math.max(a, b), to };
  });
  return (mod: string) =>
    known.find(
      (k) =>
        k.ref === refOf(mod) && k.lo <= first(mod)[1] && first(mod)[0] <= k.hi,
    )?.to ?? null;
}
export const raisedFrom = raiser(RAISED);
export const raisedOnJewel = raiser(RAISED_JEWEL);

export interface Raise {
  /** the line as it stands in the text */
  raw: string;
  /** and without its range and tag */
  line: string;
  to: string;
}
/** The enchantments of a piece that an Orb of Sacrifice would raise */
export const raisesIn = (text: string, raised = raisedFrom): Raise[] =>
  text.split(/\r?\n/).flatMap((raw) => {
    if (!/\(enchant\)$/.test(raw)) return [];
    const line = settleRolls(untagged(raw));
    const to = raised(line);
    return to ? [{ raw, line, to }] : [];
  });

export interface Sacrifice extends Raise {
  /** on average, with the mod that goes counted */
  gain: Gain;
  /** what the raised line alone adds */
  alone: Gain;
  /** how many mods it picks from, and how often the piece is better for it */
  of: number;
  better: number;
  worst: { mod: string; gain: Gain };
  /** the piece raised, and the mod gone that hurts neither most nor least */
  text: string;
}

/** What another text on that piece does next to the one it has: undefined while it
 * is worked out, null where no number shows it */
export function weigher(cfg: GloamConfig, w: WornItem, text: string) {
  const code = Boolean(cfg.character?.code);
  const guess = code ? null : guessOn(cfg, w, text);
  const on = (t: string) => {
    if (guess) return guess(t);
    const what = [{ slot: w.slot, text: t }];
    const damage = triedOn(cfg, what);
    const survival = triedOn(cfg, what, "guard");
    if (damage === undefined || survival === undefined) return undefined;
    return damage == null || survival == null ? null : { damage, survival };
  };
  const now = on(text);
  return (t: string): Gain | null | undefined => {
    const then = on(t);
    if (now === undefined || then === undefined) return undefined;
    if (!now || !then) return null;
    return {
      damage: (1 + (then.damage ?? 0)) / (1 + (now.damage ?? 0)) - 1,
      survival: (1 + (then.survival ?? 0)) / (1 + (now.survival ?? 0)) - 1,
      whole: code,
    };
  };
}

/** Each enchantment of the piece raised, the best first. `left`: tries to go */
export function trySacrifice(
  cfg: GloamConfig,
  w: WornItem,
  text: string,
): { rows: Sacrifice[]; left: number } {
  const raises = raisesIn(text);
  const outs = without(text);
  if (!raises.length || !outs.length || outs.length > 6)
    return { rows: [], left: 0 };
  const weigh = weigher(cfg, w, text);
  let left = 0;
  const rows = raises.flatMap((r): Sacrifice[] => {
    const up = (t: string) =>
      t.replace(r.raw, `${settleRolls(r.to)} (enchant)`);
    const tried = [
      { mod: "", text: up(text) },
      ...outs.map((o) => ({ mod: o.mod, text: up(o.text) })),
    ].map((t) => ({ ...t, gain: weigh(t.text) }));
    left += tried.filter((t) => t.gain === undefined).length;
    if (tried.some((t) => !t.gain)) return [];
    const [alone, ...ends] = tried as Array<(typeof tried)[0] & { gain: Gain }>;
    const byGain = [...ends].sort((a, b) => both(a.gain) - both(b.gain));
    const mean = (k: "damage" | "survival") =>
      ends.reduce((a, e) => a + (e.gain[k] ?? 0), 0) / ends.length;
    return [
      {
        ...r,
        alone: alone.gain,
        gain: {
          damage: mean("damage"),
          survival: mean("survival"),
          whole: alone.gain.whole,
        },
        of: ends.length,
        better: ends.filter((e) => both(e.gain) > 0.002).length / ends.length,
        worst: byGain[0],
        text: byGain[Math.floor(byGain.length / 2)].text,
      },
    ];
  });
  return {
    rows: rows.sort((a, b) => both(b.gain) - both(a.gain)),
    left,
  };
}
/** What one enchantment would do, raised, beside the piece as it is */
export function raisedGain(
  cfg: GloamConfig,
  w: WornItem,
  text: string,
  to: string,
) {
  const line = settleRolls(to);
  return weigher(
    cfg,
    w,
    text,
  )(
    `${text.trimEnd()}\n--------\n${
      cfg.character?.code
        ? `${line} (enchant)`
        : `{ Suffix Modifier "Vaal" }\n${line}`
    }`,
  );
}
