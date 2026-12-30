// What the game's own data says about gems and passives, cut down to what can
// be compared from one patch to the next. Source: github.com/repoe-fork/poe2
// (MIT), read a day or less after each patch. No Vue here.
const BASE = "raw.githubusercontent.com/repoe-fork/poe2/master";
export const VERSION_URL = `${BASE}/exported-version.txt`;
export const DATA_URLS = {
  skills: `${BASE}/data/skills.json`,
  gems: `${BASE}/data/skill_gems.json`,
  tree: `${BASE}/data/passive_skill_trees/Default.json`,
};

export interface Digest {
  version: string;
  /** what each gem says at level 20, or at its highest */
  gems: Record<string, string[]>;
  /** by the number of the point: its name and its raw stats */
  passives: Record<string, [name: string, stats: Record<string, number>]>;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = Record<string, any>;

/** "[Critical|Critical Hit Chance]" shows the second half */
const clean = (s: string) =>
  s
    .replace(/\[([^\]|]*)\|([^\]]*)\]/g, "$2")
    .replace(/\[([^\]]*)\]/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
const sec = (ms: number) => `${Math.round(ms / 10) / 100} s`;

function linesOf(skill: Raw): string[] {
  const at = (levels: Raw | undefined): Raw =>
    levels?.["20"] ??
    levels?.[String(Math.max(...Object.keys(levels ?? {}).map(Number)))] ??
    {};
  const all = { ...skill.static, ...at(skill.per_level) };
  const out: string[] = [];
  for (const [what, n] of Object.entries(
    (all.costs ?? {}) as Record<string, number>,
  )) {
    out.push(`Costs ${n} ${what}`);
  }
  if (all.cooldown) out.push(`Cooldown ${sec(all.cooldown)}`);
  if (!skill.is_support && skill.cast_time)
    out.push(`Use time ${sec(skill.cast_time)}`);
  if (all.cost_multiplier && all.cost_multiplier !== 100)
    out.push(`Cost multiplier ${all.cost_multiplier}%`);
  if (all.attack_speed_multiplier)
    out.push(`Attack speed ${100 + all.attack_speed_multiplier}% of base`);
  for (const set of skill.stat_sets ?? []) {
    const s = { ...set.static, ...at(set.per_level) };
    if (s.damage_multiplier)
      out.push(`Attack damage ${100 + s.damage_multiplier}% of base`);
    if (s.crit_chance) out.push(`Crit chance ${s.crit_chance / 100}%`);
    for (const text of Object.values({
      ...set.static?.stat_text,
      ...at(set.per_level).stat_text,
    } as Record<string, string>)) {
      out.push(clean(text));
    }
  }
  return [...new Set(out)];
}

export function digest(
  version: string,
  skills: Raw,
  gems: Raw,
  tree: Raw,
): Digest {
  const out: Digest = { version, gems: {}, passives: {} };
  for (const gem of Object.values(gems)) {
    const { display_name: name, release_state: state } = gem.base_item ?? {};
    if (!name || state === "unreleased") continue;
    const lines = (gem.grants_skills ?? []).flatMap((id: string) =>
      skills[id] ? linesOf(skills[id]) : [],
    );
    if (lines.length) out.gems[name] = [...new Set<string>(lines)];
  }
  for (const p of Object.values((tree.passives ?? {}) as Raw)) {
    if (!p.name || !Object.keys(p.stats ?? {}).length) continue;
    out.passives[p.hash] = [p.name, p.stats];
  }
  return out;
}
