// Which jewel rolls suit how you play, for a build nobody wrote up. What a jewel
// can roll comes from Path of Building's data; how much a roll counts for a way
// to play is a rule of thumb.
import { JEWEL_ROWS } from "./jewel-data";
import { type PlayStyle, uselessFor } from "./style";

export type JewelBase = "Ruby" | "Emerald" | "Sapphire";
export interface Roll {
  key: string;
  side: "p" | "s";
  bases: JewelBase[];
  line: string;
  label: string;
  top: number;
  weight: number;
}

function weightOf(line: string, s: PlayStyle): number {
  const has = (k: string) => s.kinds.has(k);
  const attack = s.way === "attack";
  const spell = s.way === "spell";
  const minion = s.way === "minion";
  const el = /(Fire|Cold|Lightning|Chaos|Physical)/.exec(line)?.[1];
  const mine = el != null && (s.hits as string[]).includes(el);
  if (/^Minions deal/.test(line)) return minion ? 10 : 2;
  if (/^Minions have #% increased Attack and Cast/.test(line))
    return minion ? 10 : 2;
  if (/^Minions have #% increased Critical/.test(line)) return minion ? 5 : 1;
  if (/^Minions have #% increased maximum Life/.test(line))
    return minion ? 5 : 2;
  if (/^Minions/.test(line)) return minion ? 3 : 0;
  if (/^Companions deal/.test(line)) return has("CreatesCompanion") ? 8 : 0;
  if (/increased Totem Damage/.test(line)) return has("SummonsTotem") ? 8 : 0;
  if (/increased Trap Damage/.test(line)) return has("ThrowsTrap") ? 10 : 0;
  if (/for throwing Traps/.test(line)) return has("ThrowsTrap") ? 6 : 0;
  // staying alive helps everyone
  if (/maximum Energy Shield$/.test(line) && /increased/.test(line))
    return s.ci ? 8 : s.shield ? 6 : 0;
  if (/increased Evasion Rating$/.test(line)) return s.evades ? 5 : 0;
  if (/increased Armour$/.test(line)) return s.armoured ? 5 : 0;
  if (/to Maximum \w+ Resistance$/.test(line)) return s.hard ? 5 : 2;
  if (/^#% increased Movement Speed$/.test(line)) return 3;
  if (minion) return 0;
  if (/increased Attack Speed$/.test(line)) return attack ? 10 : 0;
  if (/increased Attack Damage$/.test(line)) return attack ? 9 : 0;
  // while Eclipse lasts every attack you use is one
  if (/Damage with Ambushing Skills$/.test(line))
    return attack && s.eclipse ? 9 : 0;
  if (/increased Damage with (?!Hits|Ambush|Plant|Warcr)/.test(line))
    return attack ? 9 : 0;
  if (/increased Melee Damage$/.test(line)) return attack && s.melee ? 9 : 0;
  if (/increased Projectile Damage$/.test(line))
    return has("Projectile") && !s.melee ? 9 : 0;
  if (/increased Spell Damage$/.test(line) && !/^Triggered/.test(line))
    return spell ? 9 : 0;
  if (/increased Cast Speed$/.test(line)) return spell ? 10 : 0;
  if (/increased Critical Damage Bonus$/.test(line)) return s.crit ? 8 : 0;
  if (/against Rare and Unique/.test(line)) return 7;
  if (/increased Elemental Damage$/.test(line))
    return s.hits.some((h) => h !== "Physical" && h !== "Chaos") ? 9 : 0;
  if (/increased (Fire|Cold|Lightning|Chaos) Damage$/.test(line))
    return mine ? 9 : 0;
  if (/Global Physical Damage$/.test(line))
    return mine || (attack && !s.hits.length) ? 8 : 0;
  if (/^Damage Penetrates/.test(line)) return mine ? 8 : 0;
  if (/faster$/.test(line) && /Damaging Ailments/.test(line)) return 0;
  if (/^Sand Disks|^Triggered/.test(line)) return 0;
  if (/increased Area of Effect$/.test(line)) return has("Area") ? 3 : 0;
  if (/increased Mana Regeneration/.test(line)) return spell ? 3 : 0;
  return 0;
}
const short = (line: string) => {
  const text = line
    .replace(/^Minions (deal|have) /, "Minion ")
    .replace(/[+-]?#%? (increased |to |additional )?/, "")
    .replace(/ #%/, "")
    .replace(/^Damage with Hits against/, "Damage against")
    .replace(/ increased /, " ");
  return text[0].toUpperCase() + text.slice(1).toLowerCase();
};

/** Every roll that helps, the best first */
export const rollsFor = (s: PlayStyle): Roll[] =>
  JEWEL_ROWS.flatMap(([side, bases, key, line, top]) => {
    const weight = uselessFor(line, s) ? 0 : weightOf(line, s);
    return weight
      ? [
          {
            key,
            side,
            bases: bases as JewelBase[],
            line,
            label: short(line),
            top,
            weight,
          },
        ]
      : [];
  }).sort((a, b) => b.weight - a.weight);
