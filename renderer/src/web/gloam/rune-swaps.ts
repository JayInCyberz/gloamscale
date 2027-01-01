// Runes and soul cores tried on your whole build, in each piece you wear. One
// over another destroys the old one, so each counts against the one it replaces.
import { ITEM_BY_REF, ITEMS_ITERATOR } from "@/assets/data";
import type { GloamConfig } from "./config";
import { pickSkill, runeAdds, runesIn, skillsOf } from "./full-damage";
import { both, type Gain } from "./gains";
import { SEEN } from "./line-gains";
import { guessOn } from "./sure";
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
/** The list keeps some numbers per minute and some times in milliseconds */
function asShown(n: number, line: string): string {
  const real =
    /# seconds/.test(line) && n >= 1000
      ? n / 1000
      : /(Regenerat(e|ed|ion)|^Lose) .*per second/i.test(line) && n >= 20
        ? n / 60
        : n;
  return String(Math.round(real * 100) / 100);
}
/** "+22% to Cold Resistance" */
export function runeDoes(
  rune: string,
  category: string,
  /** just this line of it */
  at?: number,
): string {
  // each line holds the numbers of all of them: its own come in their turn, and
  // one without a number has a place among them too
  let next = 0;
  return linesFor(rune, category)
    .map((l) => {
      let i = next;
      next += Math.max(1, l.string.split("#").length - 1);
      const plus = /^#%? to (?!#)| by # of your /.test(l.string);
      return l.string
        .replace(/#/g, () => {
          const n = l.values[Math.min(i++, l.values.length - 1)];
          if (n == null) return "?";
          return (plus && n > 0 ? "+" : "") + asShown(n, l.string);
        })
        .replace(/\s*\n\s*/g, " ")
        .replace(/-([\d.]+%) increased/g, "$1 reduced")
        .replace(/-([\d.]+%) more/g, "$1 less")
        .replace(/-([\d.]+%) faster/g, "$1 slower");
    })
    .filter((_, n) => at == null || n === at)
    .join(", ");
}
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

const RUNE_LINE = /^(?!\{).* \(rune\)\s*$/;
/**
 * One rune in each piece you read in, without a build code: off your panel and
 * your weapons. Which runes are in a piece isn't known, only what they give.
 */
export function guessRune(
  cfg: GloamConfig,
  rune: string,
  ex: number,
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
    const guess = guessOn(cfg, w, w.text);
    const plus = (more: string[]) =>
      guess(
        `${text.join("\n").trimEnd()}\n--------\n{ Suffix Modifier "Rune" }\n${more.join("\n")}`,
      );
    const gain = plus(lines.map((_, i) => runeDoes(rune, w.category!, i)));
    if (!gain) return [];
    // what no number shows can't be held against the one it replaces
    const unseen = Math.abs(both(gain)) <= SEEN;
    // all of them off, shared out over the sockets that are filled
    const filled = w.sockets.current - w.sockets.empty;
    const full = !w.sockets.empty;
    const old = had.map((l) => l.replace(" (rune)", "").trim());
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
        out: full
          ? {
              rune: filled > 1 ? "one of the runes in it" : "the rune in it",
              does: old.join(", "),
            }
          : null,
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
        blind: [],
      },
    ];
  });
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
