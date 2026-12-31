// Quality for your rings and amulet: a catalyst makes the mods of one kind stronger.
// Each kind is tried on your whole build.
import type { GloamConfig } from "./config";
import { catalystAdds, pickSkill, skillsOf } from "./full-damage";
import { both, type Gain } from "./gains";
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
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  if (!skill) return { slots: [], left: 1 };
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
