// Quality for your rings and amulet, and for jewels with the Refined kinds: a
// catalyst makes the mods of one kind stronger.
// Each kind is tried on your whole build, or on your panel without its code.
import type { GloamConfig, ScoredMod, WornItem } from "./config";
import { catalystAdds, meOf, pickSkill, skillsOf } from "./full-damage";
import { both, type Gain, gainOf } from "./gains";
import { plainJewel } from "./gems";
import type { PriceOf } from "./runes";

/** what each makes stronger */
export const CATALYSTS: Record<string, string> = {
  "Flesh": "life",
  "Neural": "mana",
  "Carapace": "armour, evasion and energy shield",
  "Uul-Netol's": "physical",
  "Xoph's": "fire",
  "Tul's": "cold",
  "Esh's": "lightning",
  "Chayula's": "chaos",
  "Reaver": "attack",
  "Sibilant": "caster",
  "Skittering": "speed",
  "Adaptive": "attribute",
  "Necrotic": "minion",
};
/** One adds 5%, by a guide of August 2026, and a normal piece takes 20% */
export const PER_PIECE = 4;
const SLOTS = ["Amulet", "Left ring", "Right ring"];
const LEAST = 0.005;

/** the mods each works on, by their words */
const WORKS_ON: Record<string, RegExp> = {
  "Flesh": /\bLife\b/,
  "Neural": /\bMana\b/,
  "Carapace": /\b(Armour|Evasion|Energy Shield)\b/,
  "Uul-Netol's": /\bPhysical\b/,
  "Xoph's": /\bFire\b|Elemental Resistances/,
  "Tul's": /\bCold\b|Elemental Resistances/,
  "Esh's": /\bLightning\b|Elemental Resistances/,
  "Chayula's": /\bChaos\b/,
  "Reaver": /\b(Attacks?|Accuracy|Melee|Projectile)\b/,
  "Sibilant": /\b(Spells?|Cast)\b/,
  "Skittering": /\bSpeed\b/,
  "Adaptive": /\b(Strength|Dexterity|Intelligence|Attributes)\b/,
  "Necrotic": /\bMinions?\b/,
};
/** Its mods with 20% of that quality; a whole number stays one, rounded down */
const withQuality = (mods: ScoredMod[], id: string) =>
  mods.map((m) => {
    if (!WORKS_ON[id].test(m.text)) return m;
    const more = m.value * 1.2;
    return {
      ...m,
      value: Number.isInteger(m.value) ? Math.floor(more + 1e-9) : more,
    };
  });
/** Off your panel and the weapons you read in. A piece that has quality is left
 * out: how much of its mods is that isn't known. */
function guessed(cfg: GloamConfig, w: WornItem, id: string): Gain | null {
  if (/^Quality\b/m.test(w.text ?? "")) return null;
  const { damage, survival } = gainOf(
    { ...meOf(cfg), full: undefined, guard: undefined },
    w.slot,
    withQuality(w.mods, id),
    null,
    w.text,
  );
  return { damage: damage ?? 0, survival: survival ?? 0 };
}

export interface CatalystRow {
  /** "Reaver Catalyst" */
  name: string;
  /** the kind of mods it makes stronger */
  kind: string;
  /** for all four; null when it has no price */
  ex: number | null;
  gain: Gain;
}
export interface CatalystSlot {
  slot: string;
  worn: string;
  corrupted: boolean;
  /** the most first; what doesn't help is left out unless you ask for one by name */
  rows: CatalystRow[];
}

/** `most`: what four may cost; null: whatever they cost */
export function rankCatalysts(
  cfg: GloamConfig,
  priceOf: PriceOf,
  most: number | null,
  /** just this one, "Reaver Catalyst" */
  only?: string,
): { slots: CatalystSlot[]; left: number } {
  const code = Boolean(cfg.character?.code);
  const skill = code ? pickSkill(skillsOf(cfg)?.skills ?? [], cfg) : null;
  if (code && !skill) return { slots: [], left: 1 };
  let left = 0;
  const slots = SLOTS.flatMap((slot): CatalystSlot[] => {
    const worn = cfg.worn.find((w) => w.slot === slot);
    if (!worn) return [];
    const row = { slot, worn: worn.name, corrupted: !!worn.corrupted };
    if (worn.corrupted) return [{ ...row, rows: [] }];
    const rows = Object.entries(CATALYSTS).flatMap(([id, kind]) => {
      const name = `${id} Catalyst`;
      if (only && only !== name) return [];
      const one = priceOf(name);
      const ex = one == null ? null : one * PER_PIECE;
      if (!only && most != null && (ex == null || ex > most)) return [];
      if (!skill) {
        const gain = guessed(cfg, worn, id);
        return gain && (only || both(gain) > LEAST)
          ? [{ name, kind, ex, gain }]
          : [];
      }
      const swap = { slot, name: id };
      const damage = catalystAdds(cfg, skill, swap);
      const survival = catalystAdds(cfg, skill, swap, "catalyseGuard");
      if (damage === undefined || survival === undefined) left++;
      if (damage == null || survival == null) return [];
      const gain: Gain = { damage, survival, whole: true };
      return only || both(gain) > LEAST ? [{ name, kind, ex, gain }] : [];
    });
    return [{ ...row, rows: rows.sort((a, b) => both(b.gain) - both(a.gain)) }];
  });
  return { slots, left };
}

const REFINED = "Refined ";
export const isRefined = (name: string) =>
  name.startsWith(REFINED) &&
  name.slice(REFINED.length).replace(/ Catalyst$/, "") in CATALYSTS;
export interface JewelQuality extends CatalystSlot {
  /** of the jewel's socket */
  node: number;
  base: string;
}
/** The same for the jewels in your tree, which only the whole build can tell.
 * Uniques and Time-Lost ones are left out: no source says whether they take it. */
export function rankRefined(
  cfg: GloamConfig,
  priceOf: PriceOf,
  most: number | null,
  only?: string,
): { slots: JewelQuality[]; left: number } {
  const jewels = (cfg.character?.jewels ?? []).filter(plainJewel);
  if (!cfg.character?.code || !jewels.length) return { slots: [], left: 0 };
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  if (!skill) return { slots: [], left: 1 };
  let left = 0;
  const slots = jewels.map((j): JewelQuality => {
    const rows = Object.entries(CATALYSTS).flatMap(([id, kind]) => {
      const name = `${REFINED}${id} Catalyst`;
      if (only && only !== name) return [];
      if (!j.lines.some((l) => WORKS_ON[id].test(l))) return [];
      const one = priceOf(name);
      const ex = one == null ? null : one * PER_PIECE;
      if (!only && most != null && (ex == null || ex > most)) return [];
      const swap = { slot: `Jewel ${j.node}`, name: id };
      const damage = catalystAdds(cfg, skill, swap);
      const survival = catalystAdds(cfg, skill, swap, "catalyseGuard");
      if (damage === undefined || survival === undefined) left++;
      if (damage == null || survival == null) return [];
      const gain: Gain = { damage, survival, whole: true };
      return both(gain) > LEAST ? [{ name, kind, ex, gain }] : [];
    });
    return {
      slot: `Jewel ${j.node}`,
      node: j.node,
      base: j.base,
      worn: j.name,
      corrupted: false,
      rows: rows.sort((a, b) => both(b.gain) - both(a.gain)),
    };
  });
  const top = (s: JewelQuality) => (s.rows[0] ? both(s.rows[0].gain) : 0);
  return { slots: slots.sort((a, b) => top(b) - top(a)), left };
}
