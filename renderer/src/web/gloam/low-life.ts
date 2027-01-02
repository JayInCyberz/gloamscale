// Supports that do something only while you are on Low Life yourself. Builds that
// live off them wear a piece that always counts you as on it.
import type { GloamConfig } from "./config";

/** how much of it waits for that */
const ALL = "It only works";
const PART = "Half of it only works";
const NEEDS: Record<string, string> = {
  "Direstrike I": ALL,
  "Direstrike II": ALL,
  "Execute III": PART,
};
/** not "while at 35% of maximum Mana" or "if you reached it recently" */
const ALWAYS = /^You count as on Low Life\s*$/im;
/** in case the build's code has no text for its pieces */
const PIECE = "Coward's Legacy";

/** What to know before you use this support; "" when it always works for you */
export function lowLife(cfg: GloamConfig, support: string): string {
  const needs = NEEDS[support];
  if (
    !needs ||
    cfg.worn.some((w) => w.name === PIECE || ALWAYS.test(w.text ?? ""))
  )
    return "";
  const { guide } = cfg;
  const theirs = guide?.gearSets[guide.gearPick]?.gear.find(
    (p) => p.name.startsWith(PIECE) || ALWAYS.test(p.text ?? ""),
  );
  return `${needs} while you are on Low Life, at 35% of your life or less.${
    theirs
      ? ` The build you follow always counts as that through ${theirs.name}, which you don't wear.`
      : ""
  }`;
}
