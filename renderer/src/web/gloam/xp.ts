// Full XP inside 3 + (level / 16, rounded down) levels of the area.
// Waystone tier N is area level 64 + N.
export const band = (level: number) => 3 + Math.floor(level / 16);
export const tierLevel = (tier: number) => 64 + tier;

/** 0 is full XP, negative means the area is too low, positive too high */
export function offBand(level: number, area: number) {
  const diff = area - level;
  const b = band(level);
  if (Math.abs(diff) <= b) return 0;
  return diff < 0 ? diff + b : diff - b;
}

/** Share of XP kept, 0-1. Same formula as Exiled Exchange 2's tracker, with the band applied on both sides. */
export function xpShare(level: number, area: number) {
  const over = Math.abs(offBand(level, area));
  if (!over) return 1;
  return Math.max(0.01, ((level + 5) / (level + 5 + over ** 2.5)) ** 1.3);
}

/**
 * What a death takes, as a share of the level's XP: nothing below area level 65,
 * a tenth from there on, and never a level. The omen saves three quarters.
 * raiddex.com (26 Dec 2026), ninthskygames.com (13 Dec), aelegionbuilds.com (28 Dec).
 */
export const DEATH = { from: 65, share: 0.1, omen: "Omen of Amelioration" };
export const deathCost = (area: number, omen = false) =>
  area < DEATH.from ? 0 : DEATH.share * (omen ? 0.25 : 1);

export interface XpAdvice {
  low: number;
  high: number;
  tiers: Array<{ tier: number; area: number; share: number }>;
  text: string;
  why: string;
}

/** What keeps you from going as high as you could; made by xpLimit in farms.ts */
export interface XpLimit {
  tier: number;
  /** "Run tier 5 until ..." */
  until: string;
}

/** `most`: the highest tier you can run; the advice stays within it */
export function advise(
  level: number,
  most = 16,
  limit?: XpLimit | null,
): XpAdvice {
  const b = band(level);
  const tiers = Array.from({ length: 16 }, (_, i) => {
    const area = tierLevel(i + 1);
    return { tier: i + 1, area, share: xpShare(level, area) };
  });
  const full = tiers.filter((t) => t.share === 1).map((t) => t.tier);
  let text: string;
  let why: string;
  if (full.length) {
    const top = full[full.length - 1];
    const best = Math.min(top, most || top);
    // a death takes more than the higher tier brings
    const safe = limit ? Math.max(full[0], limit.tier) : best;
    if (safe < best) {
      return {
        low: Math.max(1, level - b),
        high: level + b,
        tiers,
        text: `Run tier ${safe} ${limit!.until}. Full XP starts at tier ${full[0]}.`,
        why: "You could go higher, but a death costs more XP than a higher tier brings. Where to stop is this app's rule of thumb: go up when you hardly ever die, down when you do.",
      };
    }
    text =
      full.length > 1 && best > full[0]
        ? `Run tier ${best}. Full XP starts at tier ${full[0]}.`
        : `Run tier ${best} waystones.`;
    why =
      "Higher tiers have higher-level monsters, which give more XP. Take the highest one you clear quickly without dying, because a death costs XP.";
  } else if (level + b < tierLevel(1)) {
    text = "Stay in the campaign for now.";
    why = "Even tier 1 waystones (area level 65) are above your full-XP range.";
  } else {
    text =
      most && most < 15
        ? `Run tier ${most}, the highest you have open.`
        : "Run tier 16, or 15 if that is all you have.";
    why =
      "No waystone gives full XP at your level, so the highest area level loses the least.";
  }
  return { low: Math.max(1, level - b), high: level + b, tiers, text, why };
}
