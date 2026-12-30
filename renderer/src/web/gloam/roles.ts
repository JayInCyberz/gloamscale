// What each of your skills is for, from the game's own data. For any build that
// has no written play order in coach.ts.
import type { GloamConfig } from "./config";
import {
  deals,
  factsOf,
  mainSkill,
  type SkillFacts,
  wrongWeapon,
} from "./style";
import { sayKindOf } from "./weapons";

export interface Role {
  name: string;
  how: string;
  skills: Array<{ name: string; text: string; needs?: string }>;
}
type Is = (f: SkillFacts, main: boolean) => boolean;
const any =
  (...kinds: string[]): Is =>
  (f) =>
    kinds.some((k) => f.kinds.has(k));

/** in the order you use them; the first that fits takes the skill */
const ROLES: Array<[string, string, Is]> = [
  ["Your damage", "The one to raise and support first.", (_, main) => main],
  [
    "Always on",
    "Turn them on once and leave them. They take Spirit, not a key press.",
    any("Persistent", "Herald"),
  ],
  [
    "Get in and get out",
    "Keep one of them ready for when it goes wrong.",
    any("Travel", "GrantsStealth"),
  ],
  [
    "Before you hit",
    "Put these on strong enemies first, so every hit after them does more.",
    any("AppliesCurse", "Mark"),
  ],
  [
    "Set up",
    "Use them just before a big fight and again when they run out.",
    any("Warcry", "Offering", "Banner", "EmpowersOtherSkill", "SummonsTotem"),
  ],
  ["Also does damage", "For what your main skill can't reach.", deals],
  [
    "For the moment",
    "Press them when you need what they do.",
    any("Buff", "Cooldown"),
  ],
];
const ORDER = [
  "Always on",
  "Before you hit",
  "Set up",
  "Your damage",
  "Also does damage",
  "For the moment",
  "Get in and get out",
  "Not known",
];

export function rolesOf(cfg: GloamConfig): Role[] {
  const main = mainSkill(cfg);
  const wrong = new Map(wrongWeapon(cfg).map((w) => [w.skill, w.needs]));
  const out = new Map<string, Role>();
  const seen = new Set<string>();
  for (const { name } of cfg.character?.skills ?? []) {
    if (seen.has(name)) continue;
    seen.add(name);
    const f = factsOf(name);
    const [role, how] = (f &&
      ROLES.find(([, , is]) => is(f, name === main))) ?? [
      f ? "For the moment" : "Not known",
      f
        ? "Press them when you need what they do."
        : "The app has no data on these.",
    ];
    if (!out.has(role)) out.set(role, { name: role, how, skills: [] });
    const needs = wrong.get(name);
    out.get(role)!.skills.push({
      name,
      text: f?.text ?? "",
      ...(needs && {
        needs:
          needs.length > 3
            ? "another weapon"
            : needs.map((n) => sayKindOf(n)).join(" or "),
      }),
    });
  }
  return [...out.values()].sort(
    (a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name),
  );
}
