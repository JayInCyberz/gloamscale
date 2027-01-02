// Campaign bonuses you walked past, told from your own panel: what it shows
// without your gear is less than the campaign alone gives.
import { CAMPAIGN, type CampaignBonus } from "./campaign";
import { resOf } from "./build";
import { panelCounts } from "./char-sheet";
import { ELEMENTS, type GloamConfig } from "./config";

/** the level by which everybody is through it */
const THROUGH = 68;
const PENALTY = 60;
/** the panel shows no more than this, whatever you have */
const CAP = 75;

export interface Skipped {
  /** one of these, or more */
  of: CampaignBonus[];
  why: string;
}
export const spiritOf = (c: CampaignBonus) =>
  Number(/^\+(\d+) Spirit$/.exec(c.gives)?.[1] ?? 0);

/**
 * Only what is sure: a tree, a jewel or a piece that isn't read in can only add
 * to what the campaign gives, so a number under it means a bonus is missing.
 */
export function skippedIn(cfg: GloamConfig): Skipped[] {
  if (!panelCounts(cfg)) return [];
  const level = Math.max(cfg.level, cfg.character?.level ?? 0);
  if (level < THROUGH) return [];
  const on = cfg.worn.filter((w) => !w.slot.startsWith("Set II "));
  const out: Skipped[] = [];
  const open = (is: (c: CampaignBonus) => boolean) =>
    CAMPAIGN.filter((c) => is(c) && !cfg.campaignDone.includes(c.id));

  const coded = cfg.character != null && cfg.character.made == null;
  const spirit = (coded ? cfg.character!.stats : cfg.panelStats)?.Spirit;
  const lines = on.flatMap((w) => w.mods.map((m) => m.text));
  const all = CAMPAIGN.reduce((sum, c) => sum + spiritOf(c), 0);
  if (spirit && !lines.some((l) => /(reduced|less|no) Spirit/.test(l))) {
    const gear = lines.reduce(
      (sum, l) => sum + Number(/^\+(\d+) to Spirit$/.exec(l)?.[1] ?? 0),
      0,
    );
    const rest = spirit - gear;
    const of = open((c) => spiritOf(c) > 0);
    if (rest >= 0 && rest < all && of.length)
      out.push({
        of,
        why: `Your panel shows ${spirit} Spirit, ${gear ? `and ${gear} of it is from your gear` : "none of it from your gear"}. The campaign alone gives ${all}, so ${all - rest} is missing.`,
      });
  }

  for (const el of ELEMENTS) {
    const now = cfg.res[el];
    const of = open((c) => c.gives === `+10% ${el} resistance`);
    if (now == null || now >= CAP || !of.length) continue;
    const gear = on.reduce(
      (sum, w) => sum + resOf(w.mods, el) + (w.runes?.[el] ?? 0),
      0,
    );
    const rest = now - gear + PENALTY;
    // far under it is a panel read under a curse or in a map
    if (rest >= -10 && rest < 10)
      out.push({
        of,
        why: `Your panel shows ${now}% ${el} resistance and your gear gives ${gear}%. With this bonus it would be at least ${gear + 10 - PENALTY}%.`,
      });
  }
  return out;
}
