// The maps around Weylin Acropolis, hit by the Weapon of Mass Corruption on 26
// December 2026. What GGG said: poe2db.tw/us/news, 27 December. Where it lies:
// games.gg, 30 December. The end isn't announced, so the note goes by itself.
export const ZONE_SEEN = "2026-12-30";
const GONE = Date.parse("2027-01-20");
export const ZONE_SOURCE = {
  name: "GAMES.GG, corrupted maps",
  url: "https://games.gg/path-of-exile-2/guides/path-of-exile-2-weapon-of-mass-corruption-karui-nuke/",
  date: ZONE_SEEN,
};

/** Where it lies on the atlas of your league; null in another one or later on */
export function zoneIn(league: string | undefined, now: number): string | null {
  if (!league || now > GONE || !/Conquerors of Wraeclast/i.test(league))
    return null;
  const hard = /\b(HC|Hardcore)\b/i.test(league);
  const solo = /\b(SSF|Solo Self-Found)\b/i.test(league);
  if (hard) return solo ? "-1, 7" : "-14, 6";
  return solo ? "-16, 8" : "-1, 10";
}
