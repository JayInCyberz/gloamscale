// Runes and soul cores tried on your whole build, in each piece you wear. One
// over another destroys the old one, so each counts against the one it replaces.
import { ITEM_BY_REF, ITEMS_ITERATOR } from "@/assets/data";
import type { GloamConfig } from "./config";
import { pickSkill, runeAdds, runesIn, skillsOf } from "./full-damage";
import { both, type Gain, hasCatch } from "./gains";
import { SEEN } from "./line-gains";
import { lifted, MASTER, wayTo } from "./masterwork";
import { guessOn } from "./sure";
import { shieldless } from "./prospero";
import { runeLines } from "./rune-lines";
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
  /** what to buy for it, where that is not the rune itself */
  buy?: string[];
  /** it lifts the rune in that socket, from 1, which then isn't lost */
  lifts?: { rune: string; at: number };
}
export interface RuneSlot {
  slot: string;
  /** what comes out; null when the socket is empty */
  out: { rune: string; does: string } | null;
  /** the socket it is in, from 1 */
  at?: number;
  /** the best first; none when yours is the best */
  tries: RuneTry[];
  /** runes of yours in this piece that no number can show */
  blind: Array<{ rune: string; does: string }>;
}

const linesFor = (rune: string, category: string) =>
  runeLines(ITEM_BY_REF("ITEM", rune)?.[0]?.augment, category);
/** "+22% to Cold Resistance" */
export const runeDoes = (rune: string, category: string) =>
  linesFor(rune, category)
    .map((l) => l.text.replace(/\s*\n\s*/g, " "))
    .join(", ");
const ARMOUR = ["Helmet", "Body Armour", "Gloves", "Boots"];
const SHIELDS = ["Buckler", "TowerShield", "Targe", "CrestShield"];
const CASTER = ["Wand", "Staff", "Sceptre"];
const MARTIAL =
  "Bow,Claw,Crossbow,Dagger,Flail,One Hand Axe,One Hand Mace,One Hand Sword,Spear,Talisman,Two Hand Axe,Two Hand Mace,Two Hand Sword,Warstaff".split(
    ",",
  );
const MANY: Record<string, string> = {
  Gloves: "gloves",
  Boots: "boots",
  Staff: "staves",
  Warstaff: "quarterstaves",
  Focus: "foci",
  Targe: "targes",
  TowerShield: "tower shields",
  CrestShield: "crest shields",
};
/** "Helmets, gloves and boots" */
export function sayKinds(kinds: string[]): string {
  // the list names shields in general and some of their kinds
  const left = new Set(kinds);
  const parts: string[] = [];
  const take = (all: string[], as: string) => {
    if (!all.every((k) => left.has(k))) return;
    all.forEach((k) => left.delete(k));
    parts.push(as);
  };
  take(MARTIAL, "weapons you attack with");
  take(CASTER, "wands, staves and sceptres");
  take(ARMOUR, "armour");
  if (left.delete("Shield")) {
    SHIELDS.forEach((k) => left.delete(k));
    parts.push("shields");
  }
  take(SHIELDS, "shields");
  if (kinds.length >= 30) return "Every kind of piece";
  for (const k of left) parts.push(MANY[k] ?? `${k.toLowerCase()}s`);
  const last = parts.pop() ?? "";
  const all = parts.length ? `${parts.join(", ")} and ${last}` : last;
  return all.charAt(0).toUpperCase() + all.slice(1);
}
/** What it gives on every kind of piece it goes into */
export function runeGives(rune: string): Array<{ on: string; does: string }> {
  const kinds = new Map<string, string[]>();
  for (const k of new Set(
    (ITEM_BY_REF("ITEM", rune)?.[0]?.augment ?? []).flatMap(
      (l) => l.categories as string[],
    ),
  )) {
    // no piece of this kind is in the game yet
    if (k === "TrapTool") continue;
    const does = runeDoes(rune, k);
    kinds.set(does, [...(kinds.get(does) ?? []), k]);
  }
  return [...kinds].map(([does, on]) => ({ on: sayKinds(on), does }));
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

type Guess = ReturnType<typeof guessOn>;
function remember(guess: Guess): Guess {
  const had = new Map<string, ReturnType<Guess>>();
  return (text) => {
    if (!had.has(text)) had.set(text, guess(text));
    return had.get(text)!;
  };
}
const RUNE_LINE = /^(?!\{).* \(rune\)\s*$/;
/**
 * One rune in each piece you read in, without a build code: off your panel and
 * your weapons. Which runes are in a piece isn't known, only what they give.
 */
export function guessRune(
  cfg: GloamConfig,
  rune: string,
  ex: number,
  /** the same pieces come up with every rune */
  asked = new Map<string, Guess>(),
): RuneSlot[] {
  const noBlock = shieldless(cfg);
  return RUNE_SLOTS.flatMap((slot): RuneSlot[] => {
    const w = cfg.worn.find((x) => x.slot === slot);
    const lines = w?.category ? linesFor(rune, w.category) : [];
    if (!w?.text || !w.sockets?.current || !lines.length) return [];
    const does = runeDoes(rune, w.category!);
    if (noBlock && /Block chance/.test(does)) return [];
    const text = w.text.split(/\r?\n/);
    const had = text.filter((l) => RUNE_LINE.test(l));
    const guess = asked.get(slot) ?? remember(guessOn(cfg, w, w.text));
    asked.set(slot, guess);
    const plus = (more: string[]) =>
      guess(
        `${text.join("\n").trimEnd()}\n--------\n{ Suffix Modifier "Rune" }\n${more.join("\n")}`,
      );
    const gain = plus(lines.map((l) => l.text));
    if (!gain) return [];
    // what no number shows can't be held against the one it replaces
    const unseen =
      Math.abs(both(gain)) <= SEEN || hasCatch(lines.map((l) => l.text));
    // all of them off, shared out over the sockets that are filled
    const filled = w.sockets.current - w.sockets.empty;
    const full = !w.sockets.empty;
    const old = had.map((l) => l.replace(" (rune)", "").trim());
    // "Bonded" lines need points that few have
    const dark = old.some((l) => {
      if (/^Bonded: /.test(l)) return false;
      const g = plus([l]);
      return !g || Math.abs(both(g)) <= SEEN;
    });
    const out = full
      ? {
          rune: filled > 1 ? "one of the runes in it" : "the rune in it",
          does: old.join(", "),
        }
      : null;
    const lost = { damage: 0, survival: 0 };
    if (full && had.length && !unseen) {
      // a weapon counts its runes, the mods of other pieces leave them out
      lost.damage = /hand$/.test(slot)
        ? -(
            guess(text.filter((l) => !RUNE_LINE.test(l)).join("\n"))?.damage ??
            0
          )
        : (plus(old)?.damage ?? 0);
      lost.survival = plus(old)?.survival ?? 0;
    }
    const share = (n: number) => n / Math.max(1, filled);
    return [
      {
        slot,
        out,
        tries: [
          {
            rune,
            does,
            ex,
            gain: {
              damage: unseen ? 0 : gain.damage - share(lost.damage),
              survival: unseen ? 0 : gain.survival - share(lost.survival),
            },
          },
        ],
        blind: out && dark ? [out] : [],
      },
    ];
  });
}

/** Every rune your budget buys, tried that way */
export function guessRunes(cfg: GloamConfig, priceOf: PriceOf): RuneSlot[] {
  const slots = new Map<string, RuneSlot>();
  const asked = new Map<string, Guess>();
  const cheapest = (rune: string) => wayTo(rune, priceOf)?.ex ?? null;
  for (const rune of allRunes()) {
    const way = wayTo(rune, priceOf);
    if (!way?.ex || way.ex > (cfg.budgetEx || 1)) continue;
    const { ex, buy } = way;
    if (pointless(rune, ex, cheapest)) continue;
    for (const s of guessRune(cfg, rune, ex, asked)) {
      const at = slots.get(s.slot) ?? { ...s, tries: [] };
      at.tries.push(
        ...s.tries
          .filter((t) => both(t.gain) > 0.005)
          .map((t) => ({ ...t, buy })),
      );
      slots.set(s.slot, at);
    }
  }
  return [...slots.values()].map((s) => ({
    ...s,
    tries: worthBuying(s.tries),
  }));
}

/** undefined slots are left out; `left`: still being tried */
export function rankRunes(
  cfg: GloamConfig,
  priceOf: PriceOf,
  /** just this one, whatever it costs and does */
  only?: string,
): { slots: RuneSlot[]; left: number } {
  if (only && !cfg.character?.code)
    return { slots: guessRune(cfg, only, priceOf(only) ?? 0), left: 0 };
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
  const cheapest = (rune: string) => wayTo(rune, priceOf)?.ex ?? null;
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
      const way = wayTo(rune, priceOf) ?? (only ? { ex: 0 } : null);
      if (!way) return [];
      const { ex, buy } = way;
      if (!only && ex > (cfg.budgetEx || 1)) return [];
      if (!only && pointless(rune, ex, cheapest)) return [];
      const g = gain(slot, rune, from.at);
      return g && (only || both(g) > 0.005)
        ? [{ rune, does, gain: g, ex, ...(!only && { buy }) }]
        : [];
    });
    // one it has made bigger: nothing is lost, and no rune to buy
    const one = only ? null : priceOf(MASTER);
    if (one && one <= (cfg.budgetEx || 1))
      for (const { rune, i } of free) {
        const to = lifted(rune);
        const g = to && gain(slot, to, i + 1);
        if (!g || both(g) <= 0.005) continue;
        tries.push({
          ...{ rune: to, does: runeDoes(to, category), gain: g, ex: one },
          buy: [MASTER],
          lifts: { rune, at: i + 1 },
        });
      }
    return [
      {
        slot,
        out: none ? null : { rune: from.rune, does: from.does },
        at: from.at,
        tries: worthBuying(tries),
        blind: blind.map(({ rune, does }) => ({ rune, does })),
      },
    ];
  });
  return { slots, left };
}

export interface Lift {
  slot: string;
  rune: string;
  to: string;
  does: string;
  gain: Gain;
}
/** What a Masterwork Rune would do to each rune you wear, the most first */
export function rankLifts(cfg: GloamConfig): { rows: Lift[]; left: number } {
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  if (!skill) return { rows: [], left: 1 };
  let left = 0;
  const rows = RUNE_SLOTS.flatMap((slot): Lift[] => {
    const category = cfg.worn.find((x) => x.slot === slot)?.category;
    if (!category) return [];
    const runes = runesIn(cfg, skill, slot);
    if (runes === undefined) left++;
    return (runes ?? []).flatMap((rune, i): Lift[] => {
      const to = lifted(rune);
      if (!to) return [];
      const swap = { slot, rune: to, at: i + 1 };
      const damage = runeAdds(cfg, skill, swap);
      const survival = runeAdds(cfg, skill, swap, "runesGuard");
      if (damage === undefined || survival === undefined) left++;
      if (damage == null || survival == null) return [];
      const gain = { damage, survival, whole: true };
      return [{ slot, rune, to, does: runeDoes(to, category), gain }];
    });
  });
  return { rows: rows.sort((a, b) => both(b.gain) - both(a.gain)), left };
}
/** "Greater Iron Rune and a Masterwork Rune", and what the last one is for */
export const sayBuy = (r: RuneTry) =>
  r.lifts
    ? `a ${MASTER} on the ${r.lifts.rune} it has, which then becomes one`
    : r.buy
      ? `a ${r.buy[0]} first, then ${r.buy[1].replace(/^Master/, "a Master")} on it: cheaper than ready made`
      : "";
