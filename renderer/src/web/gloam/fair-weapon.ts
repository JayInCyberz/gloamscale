// What a fair rare of the kind you hold would do for your whole build: the best
// base of your level with three middling mods, and your runes in it. A base with a
// line of its own can do several times as much, so those are tried too.
import { shallowRef } from "vue";
import { roleOf, WEAPON_KINDS } from "./weapons";
import type { GloamConfig } from "./config";
import { attributesOf, otherGain, triedOn } from "./full-damage";
import { sayBuiltIn } from "./base-gains";
import { attrsOff } from "./build";
import {
  type Base,
  bestBase,
  loadPieceData,
  textOf,
  withLines,
} from "./pieces";
import { classNow } from "./profiles";

/** the same rolls as suggest.ts counts on */
const MODS = [
  "90% increased Physical Damage",
  "30% increased Critical Hit Chance",
  "12% increased Attack Speed",
];
const loaded = shallowRef(false);
let asked = false;

export interface FairWeapon {
  /** 0.1 = 10% more damage */
  more: number;
  /** a base whose own line does far more for your build than the plain best one */
  base?: string;
  /** what the plain best one does, when `base` is set */
  plain?: number;
  /** what its own line does, in words */
  says?: string;
  /** what it does with no mods at all, once that is known */
  bare?: number;
  /** the piece itself, to try another one beside it */
  text?: string;
  /** what it does for your other strong skill, once that is known */
  other?: { skill: string; more: number };
}
/** less than this over what you hold is no reason to look for another */
const BETTER = 0.1;
/** Weapon bases worth picking up in any rarity, because their own line does far more
 * for your build; undefined while they aren't all worked out */
export function specialBases(
  cfg: GloamConfig,
  slots: string[],
): string[] | undefined {
  const held = slots.filter((slot) =>
    cfg.worn.some(
      (w) =>
        w.slot === slot &&
        w.rarity !== "Unique" &&
        roleOf(w.category ?? "") === "hit",
    ),
  );
  const fair = held.map((slot) => fairWeapon(cfg, slot));
  if (fair.includes(undefined)) return undefined;
  return [
    ...new Set(
      fair.flatMap((f) => (f?.base && f.more >= BETTER ? f.base : [])),
    ),
  ].sort();
}
/** from here on the base is worth asking for: fewer are on sale */
const CLEARLY = 1.25;

/** undefined while it isn't known. `beside`: the hand that gets its own new one
 * first, so a line that one of them is enough for doesn't count twice */
export function fairWeapon(
  cfg: GloamConfig,
  slot: string,
  beside?: string,
): FairWeapon | undefined {
  if (!asked) {
    asked = true;
    loadPieceData().then(
      () => (loaded.value = true),
      () => (asked = false),
    );
  }
  const category = cfg.worn.find((w) => w.slot === slot)?.category;
  if (!loaded.value || !category || roleOf(category) !== "hit")
    return undefined;
  const kind = WEAPON_KINDS[category]?.[0] ?? category;
  const level = Math.max(cfg.character?.level ?? 1, cfg.level);
  const first = beside ? fairWeapon(cfg, beside) : undefined;
  if (beside && !first?.text) return undefined;
  const textOn = (base: Base, mods = MODS) =>
    textOf({
      rarity: "Rare",
      name: "Fair Hand",
      base: base.name,
      implicits: base.implicits,
      explicits: mods.map((line) => ({ line })),
    });
  const on = (base: Base, mods = MODS) => {
    const text = textOn(base, mods);
    if (!text) return null;
    const done = first && { slot: beside!, text: first.text!, runes: true };
    const more = triedOn(cfg, [
      ...(done ? [done] : []),
      { slot, text, runes: true },
    ]);
    return more == null ? more : (1 + more) / (1 + (first?.more ?? 0)) - 1;
  };
  // without the piece that goes, as the market search counts too
  const own = attributesOf(cfg);
  const off = attrsOff(cfg.worn, slot);
  const have = own && [
    own.Str.have - (off.str ?? 0),
    own.Dex.have - (off.dex ?? 0),
    own.Int.have - (off.int ?? 0),
  ];
  const carries = (b: Base) => !have || b.needs.every((n, i) => n <= have[i]);
  const usual = bestBase(kind, classNow(cfg), level);
  if (!usual) return undefined;
  const more = on(usual);
  // all of them are asked before any is waited for
  const others = withLines(kind, classNow(cfg), level)
    .filter((b) => b.name !== usual.name && carries(b))
    .map((b) => ({
      base: b.name,
      text: () => textOn(b) ?? undefined,
      bare: () => on(b, []) ?? undefined,
      more: on(b),
      says: sayBuiltIn(b.implicits),
    }));
  if (more == null || others.some((o) => o.more === undefined))
    return undefined;
  const [top] = others
    .map((o) => ({ ...o, more: o.more ?? 0 }))
    .sort((a, b) => b.more - a.more);
  const best = top && 1 + top.more >= CLEARLY * (1 + more);
  const text = best ? top.text() : (textOn(usual) ?? undefined);
  // the second of two is weighed with the first one on, which this can't do
  const other = text && !beside ? otherGain(cfg, slot, text, true) : undefined;
  return best
    ? { ...top, text, bare: top.bare(), plain: more, other }
    : { more, text, other };
}
