// Which buff to put your spare Spirit in: every Spirit gem you could use now,
// tried beside all you have. Many of them have no number in Path of Building,
// so the game's own words stand next to it.
import type { EngineBuff } from "@ipc/engine";
import type { GloamConfig, SkillInfo } from "./config";
import { buffAdds, pickSkill, skillsOf } from "./full-damage";
import type { Gain } from "./gains";
import { SEEN } from "./line-gains";
import { SPIRIT_GEMS } from "./spirit-gems";
import { SKILL_ROWS, SUPPORT_ROWS } from "./skill-data";
import { factsOf, styleOf } from "./style";

/** the cheapest buffs take 30, a little less with some passives */
export const LEAST_SPIRIT = 25;
/** these set off a spell or curse you put in them, and are nothing by themselves */
const EMPTY = /^Cast on |Invocation$|^Blasphemy$/;

export interface Buff extends EngineBuff {
  gain: Gain;
  text: string;
  /** what it hangs on and no skill of yours makes: "impales" */
  lacks: string;
  /** the build you follow has it */
  followed: boolean;
}
/** what a buff can live off, by its text and by that of the skill that makes it */
const FUEL: Array<[string, RegExp, RegExp]> = [
  ["impales", /Impale/, /Impal/],
  ["a freeze", /Shatter/, /Fr[eo]e?ze|Frozen|Cold/i],
  ["traps or grenades", /Traps|Grenades/, /\b(Trap|Grenade)/],
  [
    "charges",
    /your active Charges/,
    /gain[^.]*(Power|Frenzy|Endurance) Charge/i,
  ],
];
export function lacksFor(text: string, skills: SkillInfo[]): string {
  const said = skills
    .flatMap((s) => [
      SKILL_ROWS[s.name]?.[0],
      SKILL_ROWS[s.name]?.[3],
      ...s.supports.map((n) => SUPPORT_ROWS.find(([x]) => x === n)?.[1]),
    ])
    .join(" ");
  return (
    FUEL.find(([, by, made]) => by.test(text) && !made.test(said))?.[0] ?? ""
  );
}

export const spareSpirit = (cfg: GloamConfig) =>
  Math.floor(cfg.character?.stats.SpiritUnreserved ?? 0);

export function rankBuffs(cfg: GloamConfig): { rows: Buff[]; left: number } {
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  const spirit = spareSpirit(cfg);
  if (!skill || spirit < LEAST_SPIRIT) return { rows: [], left: skill ? 0 : 1 };
  const mine = new Set((cfg.character?.skills ?? []).map((s) => s.name));
  const set =
    cfg.guide?.skillSets[cfg.guide.skillPick] ?? cfg.guide?.skillSets[0];
  const theirs = new Set((set?.skills ?? []).map((s) => s.name));
  const { held } = styleOf(cfg);
  /** some work only with a kind of weapon */
  const fits = (name: string) => {
    const weapons = factsOf(name)?.weapons ?? [];
    return (
      !weapons.length || !held.length || weapons.some((w) => held.includes(w))
    );
  };
  let left = 0;
  const rows: Buff[] = [];
  for (const name of SPIRIT_GEMS) {
    if (mine.has(name) || EMPTY.test(name) || !fits(name)) continue;
    const b = buffAdds(cfg, skill, name, spirit);
    if (b === undefined) left++;
    if (!b) continue;
    rows.push({
      ...b,
      gain: { damage: b.more, survival: b.tougher, whole: true },
      text: SKILL_ROWS[name]?.[3] ?? "",
      lacks: lacksFor(SKILL_ROWS[name]?.[3] ?? "", cfg.character?.skills ?? []),
      followed: theirs.has(name),
    });
  }
  const worth = (b: Buff) => {
    const n = b.more + b.tougher;
    return (b.followed ? 100 : 0) + (n > SEEN ? n : 0) - (b.lacks ? 10 : 0);
  };
  rows.sort(
    (a, b) =>
      worth(b) - worth(a) ||
      a.spirit - b.spirit ||
      a.name.localeCompare(b.name),
  );
  return { rows, left };
}
