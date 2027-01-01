// About how much more a spell does with other gear on. Rougher than for attacks:
// the import doesn't say what your tree adds, so a usual amount stands in for it.
import { type ScoredMod, SKILL_SPEED, type WornItem } from "./config";
import { factsOf, type PlayStyle, uselessFor } from "./style";

/** "Increased" from tree and gems on a levelled character, a rule of thumb */
const TREE = { damage: 150, speed: 25, crit: 150, bonus: 60 };
/** a level's worth where the game's data has no number for the skill */
const LEVEL = 0.12;

export function spellPower(
  worn: Array<Pick<WornItem, "mods">>,
  s: PlayStyle,
  stats: Record<string, number> | undefined,
): number {
  const mods = worn
    .flatMap((w) => w.mods)
    .filter((m) => !uselessFor(m.text, s));
  const sum = (of: (m: ScoredMod) => boolean) =>
    mods.reduce((a, m) => (of(m) ? a + m.value : a), 0);
  const key = (k: string) => sum((m) => m.key === k);
  const speed = sum((m) => m.key === "castSpeed" || SKILL_SPEED.test(m.text));
  // on a wand or staff it says "more", which multiplies
  const more = mods.reduce(
    (a, m) => (/more Spell Damage/.test(m.text) ? a * (1 + m.value / 100) : a),
    1,
  );
  const inc = sum(
    (m) =>
      (m.key === "spellDmg" && !/more/.test(m.text)) || m.key === "typeDmg",
  );
  const spell = (m: ScoredMod) => !/Attack/.test(m.text);
  const chance = sum((m) => m.key === "critChance" && spell(m));
  const bonus = sum((m) => m.key === "critDamage" && spell(m));
  const base = Math.min(100, stats?.CritChance ?? 10) / 100;
  const extra = Math.max(0, (stats?.CritMultiplier ?? 2) - 1);
  // what the sheet shows holds the gear worn at the time; only the change counts
  const crits =
    1 +
    Math.min(1, base * (1 + chance / (100 + TREE.crit))) *
      extra *
      (1 + bonus / (100 + TREE.bonus));
  const grows = (s.main && factsOf(s.main)?.grows) || LEVEL;
  return (
    more *
    (1 + inc / (100 + TREE.damage)) *
    (1 + key("extraDmg") / 100) *
    (1 + speed / (100 + TREE.speed)) *
    (1 + grows) ** sum((m) => m.key === "skillLevel" && spell(m)) *
    crits
  );
}
