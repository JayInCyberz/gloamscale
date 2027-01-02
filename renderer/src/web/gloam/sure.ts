// Perfect essences and Alloys tried on the very pieces you wear: each puts one
// sure mod on and takes one of the others at random. What comes is tried as a mod
// of its own, what goes by taking each of yours off in turn, on your whole build.
// Without a build code the same is done with the weapons and the panel you read in.
import { type ItemCategory, parseClipboard } from "@/parser";
import { scoreMods } from "./build";
import type { GloamConfig, WornItem } from "./config";
import { compareWeapons, critNow, damageOf } from "./damage";
import { sureMods } from "./craft";
import { meOf, triedOn } from "./full-damage";
import { both, type Gain, gainOf } from "./gains";
import { linesWorth, SEEN } from "./line-gains";
import { ofThePiece } from "./material";
import { swapOn } from "./one-more";
import { settleRolls } from "./pob";
import { retop } from "./bulk";
import type { PriceOf } from "./runes";
import { sacrificeFor, trySacrifice } from "./sacrifice";

const HEAD = /^\{ (?:Crafted )?(?:Prefix|Suffix) Modifier/;
const HEAD_ANY = new RegExp(HEAD.source, "m");
/** The text of a piece once for each of its mods, without that one */
export function without(
  text: string,
  head = HEAD,
): Array<{ mod: string; text: string }> {
  const lines = text.split(/\r?\n/);
  return lines.flatMap((l, i) => {
    if (!head.test(l)) return [];
    let end = i + 1;
    while (end < lines.length && lines[end] && !/^(\{|-{4})/.test(lines[end]))
      end++;
    return [
      {
        mod: lines.slice(i + 1, end).join(", "),
        text: [...lines.slice(0, i), ...lines.slice(end)].join("\n"),
      },
    ];
  });
}

/** And with one mod more, its rolls in the middle */
export const withMod = (text: string, lines: string[]) => {
  const all = text.split(/\r?\n/);
  const at = all.findIndex((l) => HEAD.test(l));
  const mod = ['{ Prefix Modifier "" }', ...lines.map(settleRolls)];
  return [...all.slice(0, at), ...mod, ...all.slice(at)].join("\n");
};

/** What one mod more does on a piece as it stands, on your whole build: undefined
 * while it is worked out, null where the engine can't say */
export function modOn(
  cfg: GloamConfig,
  on: { slot: string; text: string },
  lines: string[],
): Gain | null | undefined {
  if (!HEAD_ANY.test(on.text)) return null;
  const tried = [on.text, withMod(on.text, lines)].map((text) => {
    const what = [{ slot: on.slot, text, runes: true }];
    return [triedOn(cfg, what), triedOn(cfg, what, "guard")];
  });
  const [[d0, s0], [d1, s1]] = tried;
  if ([d0, s0, d1, s1].includes(undefined)) return undefined;
  if (d0 == null || s0 == null || d1 == null || s1 == null) return null;
  return {
    damage: (1 + d1) / (1 + d0) - 1,
    survival: (1 + s1) / (1 + s0) - 1,
    whole: true,
  };
}

interface Found {
  name: string;
  lines: string[];
  ex: number;
  /** null for what changes the piece itself, until it was tried on it */
  gain: Gain | null;
}
export interface SureTry {
  slot: string;
  name: string;
  lines: string[];
  ex: number;
  /** on average, with what goes counted */
  gain: Gain;
  /** how many mods it picks from, and the one that would hurt most */
  of: number;
  worst: { mod: string; gain: Gain };
  /** the piece with it on, and the mod gone that hurts neither most nor least */
  text: string;
}

/** Numbers of the whole weapon stay as they are when a mod goes: without them it
 * is worked out from its base and its mods. */
const unsummed = (text: string) =>
  text.replace(
    /^(Physical|Elemental|Fire|Cold|Lightning|Chaos) Damage: .*\r?\n|^(Critical Hit Chance|Attacks per Second): .*\r?\n/gm,
    "",
  );
/** What you have with another text on that piece, next to now */
export function guessOn(cfg: GloamConfig, w: WornItem, text: string) {
  const read = (t: string) => {
    const item = parseClipboard(unsummed(t));
    return item.isOk()
      ? { mods: scoreMods(item.value), damage: damageOf(item.value) }
      : null;
  };
  const own = read(text);
  if (!own) return () => null;
  const worn = cfg.worn.map((x) =>
    x.slot === w.slot
      ? { ...x, text, mods: own.mods, damage: own.damage ?? undefined }
      : x,
  );
  const me = { ...meOf(cfg), worn };
  return (t: string) => {
    const next = read(t);
    if (!next) return null;
    const rows = next.damage
      ? compareWeapons(next.damage, w.category, worn, critNow(me.stats, worn))
      : [];
    const held = rows.find((r) => r.slot === w.slot)?.more ?? null;
    const gain = gainOf(me, w.slot, next.mods, held, retop(text, t));
    return { damage: gain.damage ?? 0, survival: gain.survival ?? 0 };
  };
}

const sum = (a: number | null, b: number | null) =>
  a == null && b == null ? null : (a ?? 0) + (b ?? 0);

export function rankSure(
  cfg: GloamConfig,
  /** the text of each piece you wear, by slot */
  texts: Record<string, string>,
  priceOf: PriceOf,
  budget: number,
): { rows: SureTry[]; left: number } {
  let left = 0;
  const code = Boolean(cfg.character?.code);
  const wait = <T>(x: T | undefined) => {
    if (x === undefined) left++;
    return x;
  };
  const rows = cfg.worn.flatMap((w: WornItem): SureTry[] => {
    const text = texts[w.slot];
    if (!text || !w.base || !w.itemLevel || w.slot.startsWith("Set II "))
      return [];
    if (w.corrupted) {
      // orbs leave it alone by now, but for one that raises its enchantment
      const name = sacrificeFor(w.category as ItemCategory);
      const ex = priceOf(name);
      if (w.rarity !== "Rare" || !ex || ex > budget) return [];
      const tried = trySacrifice(cfg, w, text);
      left += tried.left;
      return tried.rows.map((r) => ({
        ...r,
        slot: w.slot,
        name,
        ex,
        lines: [`${r.line} becomes ${r.to}`],
      }));
    }
    const found = sureMods(w.base, w.itemLevel).flatMap<Found>((m) => {
      const ex = priceOf(m.name);
      if (!ex || ex > budget) return [];
      // no room, or it has such a mod already
      if (!swapOn(w, cfg, m.name)) return [];
      // what changes the piece itself has to be tried on it
      if (ofThePiece(m.kind, m.lines)) return [{ ...m, ex, gain: null }];
      const gain = wait(linesWorth(cfg, m.lines));
      return gain && both(gain) > SEEN ? [{ ...m, ex, gain }] : [];
    });
    const outs = without(text);
    if (!found.length || !outs.length || outs.length > 6) return [];
    const guess = code ? null : guessOn(cfg, w, text);
    const on = (t: string) => {
      if (guess) return guess(t);
      const what = [{ slot: w.slot, text: t }];
      const damage = wait(triedOn(cfg, what));
      const survival = wait(triedOn(cfg, what, "guard"));
      return damage == null || survival == null ? null : { damage, survival };
    };
    const now = on(text);
    const lost = outs.map((o) => ({ ...o, then: on(o.text) }));
    if (!now || lost.some((l) => !l.then)) return [];
    const since = (then: { damage: number; survival: number }) => ({
      damage: (1 + then.damage) / (1 + now.damage) - 1,
      survival: (1 + then.survival) / (1 + now.survival) - 1,
    });
    const picks = found.flatMap((p) => {
      if (p.gain) return [{ ...p, gain: p.gain }];
      const then = on(withMod(text, p.lines));
      const gain = then && since(then);
      return gain && both(gain) > SEEN ? [{ ...p, gain }] : [];
    });
    const costs = lost.map(({ mod, text, then }) => ({
      mod,
      text,
      ...since(then!),
    }));
    const mean = (k: "damage" | "survival") =>
      costs.reduce((a, c) => a + c[k], 0) / costs.length;
    const byCost = [...costs].sort((a, b) => both(a) - both(b));
    const bad = byCost[0];
    const mid = byCost[Math.floor(byCost.length / 2)];
    return picks.map((p) => ({
      slot: w.slot,
      name: p.name,
      lines: p.lines,
      ex: p.ex,
      gain: {
        damage: sum(p.gain.damage, mean("damage")),
        survival: sum(p.gain.survival, mean("survival")),
        whole: code,
      },
      of: costs.length,
      text: withMod(mid.text, p.lines),
      worst: {
        mod: bad.mod,
        gain: {
          damage: sum(p.gain.damage, bad.damage),
          survival: sum(p.gain.survival, bad.survival),
          whole: code,
        },
      },
    }));
  });
  return left
    ? { rows: [], left }
    : {
        rows: rows
          .filter((r) => both(r.gain) > 0.01)
          .sort((a, b) => both(b.gain) - both(a.gain)),
        left,
      };
}
