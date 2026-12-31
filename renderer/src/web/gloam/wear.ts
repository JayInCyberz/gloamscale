// "+6% damage −2% survival for your left ring": the line on the tag that says
// whether a find is worth putting on. No Vue here.
import { slotWords } from "./config";
import { both, type Gain, signed } from "./gains";

export interface Wear {
  parts: Array<{ text: string; up: boolean }>;
  than: string;
}
/** less than this is within what the estimate can be off by */
const FELT = 0.01;

/** null when putting it on wouldn't make you stronger: most finds, so the line
 * being there at all means "look again" */
export function wearLine(g: Gain, slot: string): Wear | null {
  if (both(g) < FELT) return null;
  const parts = (["damage", "survival"] as const).flatMap((what) => {
    const n = g[what];
    if (n == null || Math.abs(n) < FELT) return [];
    const about = what === "damage" && g.rough ? "about " : "";
    return [{ text: `${about}${signed(n)} ${what}`, up: n > 0 }];
  });
  return parts.some((p) => p.up)
    ? { parts, than: `vs your ${slotWords(slot)}` }
    : null;
}
