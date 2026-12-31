// What each class uses, for a character whose gear is not known yet.
// Attributes, weapons and ascendancies: games.gg, all classes in 1.0, read on
// 29 Dec 2026. The stat weights are a hand-made rule of thumb.
import { DEFAULT_WEIGHTS, GloamConfig, GuideBuild } from "./config";

type Style = "melee" | "ranged" | "spell" | "both";
type Defence = "armour" | "evasion" | "es";
interface Kit {
  /** strength, dexterity, intelligence */
  stats: Array<"str" | "dex" | "int">;
  style: Style;
  /** weapons and offhands, by the parser's category */
  weapons: string[];
  /** pieces with this defence are not for the class */
  not: Defence[];
  ascendancies: string[];
}

export const KITS: Record<string, Kit> = {
  Shadow: {
    stats: ["dex", "int"],
    style: "melee",
    weapons: ["Dagger"],
    not: ["armour"],
    ascendancies: ["Assassin", "Infiltrator"],
  },
  Warrior: {
    stats: ["str"],
    style: "melee",
    weapons: ["One Hand Mace", "Two Hand Mace", "Shield"],
    not: ["evasion", "es"],
    ascendancies: ["Titan", "Warbringer", "Smith of Kitava"],
  },
  Ranger: {
    stats: ["dex"],
    style: "ranged",
    weapons: ["Bow", "Quiver"],
    not: ["armour"],
    ascendancies: ["Deadeye", "Pathfinder"],
  },
  Huntress: {
    stats: ["dex"],
    style: "melee",
    weapons: ["Spear", "Buckler"],
    not: ["armour"],
    ascendancies: ["Amazon", "Spirit Walker", "Ritualist"],
  },
  Duelist: {
    stats: ["str", "dex"],
    style: "melee",
    weapons: ["One Hand Sword", "Two Hand Sword"],
    not: ["es"],
    ascendancies: ["Master at Arms", "Knight"],
  },
  Mercenary: {
    stats: ["str", "dex"],
    style: "ranged",
    weapons: ["Crossbow"],
    not: ["es"],
    ascendancies: ["Tactician", "Witchhunter", "Gemling Legionnaire"],
  },
  Druid: {
    stats: ["str", "int"],
    style: "both",
    weapons: ["Talisman", "Staff"],
    not: ["evasion"],
    ascendancies: ["Oracle", "Shaman"],
  },
  Witch: {
    stats: ["int"],
    style: "spell",
    weapons: ["Wand", "Focus", "Sceptre", "Staff"],
    not: ["armour", "evasion"],
    ascendancies: ["Infernalist", "Blood Mage", "Lich", "Abyssal Lich"],
  },
  Sorceress: {
    stats: ["int"],
    style: "spell",
    weapons: ["Wand", "Focus", "Staff"],
    not: ["armour", "evasion"],
    ascendancies: ["Stormweaver", "Chronomancer", "Disciple of Varashta"],
  },
  Monk: {
    stats: ["dex", "int"],
    style: "melee",
    weapons: ["Warstaff"],
    not: ["armour"],
    ascendancies: ["Martial Artist", "Invoker", "Acolyte of Chayula"],
  },
};
export const CLASSES = Object.keys(KITS).sort();

/** "Assassin" and "Shadow" both give "Shadow"; "" for a name that is no class */
export function baseClass(name: string | undefined): string {
  const n = (name ?? "").trim().toLowerCase();
  if (!n) return "";
  return (
    CLASSES.find(
      (c) =>
        c.toLowerCase() === n ||
        KITS[c].ascendancies.some((a) => a.toLowerCase() === n),
    ) ?? ""
  );
}

/** Starting priorities. The Shadow's are the ones this app began with. */
export function weightsFor(className: string): Record<string, number> {
  const kit = KITS[className];
  if (!kit || className === "Shadow") return { ...DEFAULT_WEIGHTS };
  const hits = kit.style !== "spell";
  const casts = kit.style === "spell" || kit.style === "both";
  const has = (d: Defence) => (kit.not.includes(d) ? 0 : 2);
  const attr = (s: "str" | "dex" | "int") => (kit.stats.includes(s) ? 1 : 0);
  return {
    ...Object.fromEntries(Object.keys(DEFAULT_WEIGHTS).map((k) => [k, 0])),
    coldRes: 4,
    chaosRes: 3,
    lightRes: 4,
    fireRes: 4,
    meleeLevel: kit.style === "melee" ? 3 : 0,
    projLevel: kit.style === "ranged" ? 3 : 0,
    skillLevel: casts ? 5 : 0,
    physPct: hits ? 3 : 0,
    flatPhys: hits ? 3 : 0,
    flatLight: hits ? 2 : 0,
    flatFire: hits ? 2 : 0,
    flatCold: hits ? 2 : 0,
    attackSpeed: hits ? 3 : 0,
    accuracy: hits ? 1 : 0,
    spellDmg: casts ? 4 : 0,
    castSpeed: casts ? 3 : 0,
    typeDmg: casts ? 2 : 0,
    extraDmg: 2,
    attackEle: hits ? 1 : 0,
    mana: casts ? 2 : 0,
    critDamage: 2,
    critChance: 2,
    moveSpeed: 3,
    life: 3,
    es: has("es"),
    evasion: has("evasion"),
    armourStat: has("armour"),
    spirit: 1,
    str: attr("str"),
    dex: attr("dex"),
    int: attr("int"),
    allAttr: 1,
  };
}

const RES = ["coldRes", "lightRes", "fireRes", "chaosRes"];
/** Priorities from what the followed build wears: the more pieces have a stat, the more it counts */
export function weightsFromBuild(
  guide: GuideBuild,
): Record<string, number> | null {
  const set = guide.gearSets[guide.gearPick] ?? guide.gearSets[0];
  const rares = (set?.gear ?? []).filter((g) => g.rarity !== "Unique");
  if (rares.length < 4) return null;
  const seen: Record<string, number> = {};
  for (const g of rares) {
    // there are few weapons, and the damage sits on them
    const n = /hand$/.test(g.slot) ? 2 : 1;
    for (const key of new Set(g.mods.map((m) => m.key))) {
      seen[key] = (seen[key] ?? 0) + n;
    }
  }
  const out: Record<string, number> = {};
  for (const key of Object.keys(DEFAULT_WEIGHTS)) {
    out[key] = seen[key] ? Math.min(5, 1 + seen[key]) : 0;
  }
  for (const key of RES) out[key] = Math.max(3, out[key]);
  out.moveSpeed = Math.max(3, out.moveSpeed);
  return out;
}

export const sameWeights = (
  a: Record<string, number>,
  b: Record<string, number>,
) => Object.keys(DEFAULT_WEIGHTS).every((k) => (a[k] ?? 0) === (b[k] ?? 0));

/** Up to 1.98 a Shadow began with cold and chaos far ahead of lightning and fire.
 * Settings that still have just those numbers get the level ones, once. */
export function levelRes(g: GloamConfig) {
  if (g.levelRes) return;
  const keys = ["coldRes", "chaosRes", "lightRes", "fireRes"];
  const fix = (w?: Record<string, number>) => {
    const had = keys.map((k) => w?.[k]).join();
    const hard = had === "5,5,3,2";
    if (!w || (had !== "5,5,2,1" && !hard)) return;
    for (const k of keys) w[k] = DEFAULT_WEIGHTS[k] + (hard ? 1 : 0);
  };
  for (const at of [g, ...(g.chars ?? []).map((c) => c.data)]) {
    fix(at?.weights);
    fix(at?.play?.auto);
  }
  g.levelRes = true;
}

/** Nobody moved a slider since the app last filled them in */
export const untouched = (
  cfg: Pick<GloamConfig, "weights" | "play">,
  className: string,
) =>
  sameWeights(cfg.weights, weightsFor(className || "Shadow")) ||
  (cfg.play?.auto != null && sameWeights(cfg.weights, cfg.play.auto));
