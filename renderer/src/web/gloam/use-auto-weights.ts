// Priorities work themselves out on your whole build once a character is read in.
// Yours stay as you set them, and so do those of a build you follow.
import { watchEffect } from "vue";
import { AppConfig } from "../Config";
import { buildWeights } from "./build-weights";
import type { GloamConfig } from "./config";
import { engine, nameOf, pickSkill, skillsOf } from "./full-damage";
import { sameWeights } from "./kit";
import { playOf, styleOf } from "./style";

/** raise it when the engine counts something new, so they are worked out anew */
const RULES = 2;
/** what the numbers were worked out for; another gives them anew */
export const workedFor = (cfg: GloamConfig) => {
  const { main, hard, enemy, shades, states } = playOf(cfg);
  return [
    cfg.character?.importedAt,
    main ?? "",
    hard,
    enemy ?? "",
    RULES,
    shades ?? "",
    (states ?? []).join(),
  ].join("|");
};
/** the skills an Eclipse Assassin does damage with; the rest only sets them up */
const HITTERS = ["Blade of Night", "Shadow Assault"];

export function mayWorkOut(cfg: GloamConfig): boolean {
  const play = playOf(cfg);
  if (!cfg.character?.code || !play.auto) return false;
  if (play.worked === workedFor(cfg)) return false;
  if (!sameWeights(cfg.weights, play.auto)) return false;
  return byBuild(cfg);
}
/** beside a followed build its gear says what counts, but for the Eclipse one */
const byBuild = (cfg: GloamConfig) => styleOf(cfg).eclipse || !cfg.guide;

/** Fills them in and remembers they are the app's, so the next read renews them */
export function takeWorked(cfg: GloamConfig, next: Record<string, number>) {
  cfg.weights = { ...next };
  if (byBuild(cfg))
    cfg.play = { ...playOf(cfg), auto: { ...next }, worked: workedFor(cfg) };
}

/** One step: undefined while the engine is at it or has nothing to say */
export function autoWeights(
  cfg: GloamConfig,
): Record<string, number> | undefined {
  if (!mayWorkOut(cfg)) return undefined;
  const lead = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  if (!lead) return undefined;
  if (styleOf(cfg).eclipse && !HITTERS.includes(nameOf(lead))) return undefined;
  const { weights, left } = buildWeights(cfg);
  return left ? undefined : weights;
}

export function followWeights() {
  watchEffect(() => {
    const cfg = AppConfig().gloam;
    if (engine.error) return;
    const next = autoWeights(cfg);
    if (next) takeWorked(cfg, next);
  });
}
