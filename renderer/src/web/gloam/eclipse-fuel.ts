// What brings Eclipse back. It asks for 100 Glory and gets a point for each point of
// Darkness you gain, both by the game's own data; no Glory comes in while it runs.
import type { GloamConfig } from "./config";
import { cannotWear } from "./prospero";
import { factsOf, mySkills } from "./style";

const FULL = 100;
/** what a use leaves behind when something of yours keeps Glory */
const KEPT = 40;
const ENTER = 10;

export interface Fuel {
  id: string;
  name: string;
  /** what it gives and when */
  gives: string;
  have: boolean;
  /** Glory a second it brings by itself */
  rate?: number;
  /** Glory for a press of each skill it is on */
  press?: number;
  /** more Glory from everything, 0.5 for 50% */
  more?: number;
  /** chance to keep 40 of the 100 */
  keep?: number;
  /** to buy it, when you lack it */
  buy?: { name: string; base?: string };
}
export interface Refill {
  /** seconds from a use to the next, with what comes in by itself; null when nothing does */
  alone: number | null;
  /** the same with each of your stealth skills pressed once */
  pressed: number | null;
}

const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
/** the numbers of every line that fits */
const found = (lines: string[], re: RegExp) =>
  lines.flatMap((l) => {
    const m = re.exec(l);
    return m ? [Number(m[1])] : [];
  });
const RANGE = String.raw`(?:\([^)]*\))?`;
const num = (rest: string) => new RegExp(`^([\\d.]+)${RANGE}${rest}`);
const num2 = (before: string, rest: string) =>
  new RegExp(`${before}([\\d.]+)${RANGE}${rest}`);
const GENERATION = num("% increased Glory generation(?! for)");
const KEEPS = num("% chance for Skills to retain 40% of Glory on use");

export interface Piece {
  slot: string;
  name: string;
  text: string;
}
/** null when you don't use Eclipse. `tree` is what your passive points say, `worn`
 * your gear as the game words it. */
export function fuelsOf(
  cfg: GloamConfig,
  tree: string[],
  worn: Piece[],
): Fuel[] | null {
  const skills = mySkills(cfg);
  const eclipse = skills.find((s) => s.name === "Eclipse");
  if (!eclipse) return null;
  const has = (name: string) => skills.some((s) => s.name === name);
  const linesOf = (of: Piece[]) =>
    of.flatMap((w) => w.text.split("\n").map((l) => l.trim()));
  // coins and jewels are kept with the character
  const coins = cfg.character?.coins?.flat() ?? [];
  const gear = [
    ...linesOf(worn),
    ...coins,
    ...(cfg.character?.jewels ?? []).flatMap((j) => j.lines),
  ];
  const gloves = linesOf(worn.filter((w) => w.slot === "Gloves"));
  const out: Fuel[] = [];

  const regen = sum(found(tree, /^Regenerate (\d+) Darkness per second/));
  if (regen || cfg.character?.ascendancy === "Assassin")
    out.push({
      id: "fortune",
      name: "Dark Fortune",
      gives: "3 a second, always. An Assassin's ascendancy point.",
      have: regen > 0,
      rate: 3,
    });
  const bargain = has("Grim Bargain");
  out.push({
    id: "bargain",
    name: "Grim Bargain",
    gives: "3 a second while you have crit in the last 4 seconds.",
    have: bargain,
    rate: 3,
  });
  const EVERY2 = num2(
    "^Skills which require Glory generate ",
    " Glory every 2 s",
  );
  const every2 = sum(found(tree, EVERY2));
  const byGear = sum(found(gear, EVERY2));
  if (every2)
    out.push({
      id: "tree",
      name: "Your passive points",
      gives: `${every2 / 2} a second, always.`,
      have: true,
      rate: every2 / 2,
    });
  if (byGear || (cfg.character && !cannotWear(cfg)))
    out.push({
      id: "coin",
      name: byGear
        ? "Glory lines on your gear"
        : "A Prospero's Coin with Glory",
      gives: `${(byGear || 3) / 2} a second, always.${byGear ? "" : " The line is “Skills which require Glory generate 3 Glory every 2 seconds”."}`,
      have: byGear > 0,
      rate: (byGear || 3) / 2,
    });
  out.push({
    id: "girdle",
    name: "Meginord's Girdle",
    gives:
      "10 a second for 4 seconds after a life flask. You give up your belt.",
    have: worn.some((w) => w.name === "Meginord's Girdle"),
    rate: 10,
    buy: { name: "Meginord's Girdle", base: "Rawhide Belt" },
  });
  for (const s of skills.filter((x) =>
    ["Shroud", "Bloodstalker"].includes(x.name),
  ))
    out.push({
      id: `conceal:${s.name}`,
      name: `Conceal on ${s.name}`,
      gives: `${ENTER} each time it puts you into Stealth.`,
      have: s.supports.includes("Conceal"),
      press: ENTER,
    });
  out.push({
    id: "carnage",
    name: "Glorious Carnage on Eclipse",
    gives: "1 for each enemy you kill.",
    have: eclipse.supports.includes("Glorious Carnage"),
  });
  if (has("Blade of Night"))
    out.push({
      id: "remnants",
      name: "Blade of Night",
      gives: "3 for each Darkness Remnant you pick up.",
      have: true,
    });
  const mark = skills.find((s) => factsOf(s.name)?.kinds.has("Mark"))?.name;
  const thesis = gear.some((l) =>
    /50% of its maximum Glory when your Marks/.test(l),
  );
  if (mark || thesis)
    out.push({
      id: "thesis",
      name: "Quipolatl's Thesis in the helmet",
      gives: `Half of it at once when ${mark ?? "a mark of yours"} activates.`,
      have: thesis,
      buy: { name: "Quipolatl's Thesis" },
    });

  const onGloves = sum(found(gloves, GENERATION));
  out.push({
    id: "renown",
    name: "Rune of Renown in the gloves",
    gives: "50% more from everything here.",
    have: onGloves > 0,
    more: onGloves ? onGloves / 100 : 0.5,
    buy: { name: "Rune of Renown" },
  });
  const rest =
    sum(found([...tree, ...gear], GENERATION)) - sum(found(gloves, GENERATION));
  if (rest > 0)
    out.push({
      id: "more",
      name: "Glory generation on your tree and gear",
      gives: `${Math.round(rest)}% more from everything here.`,
      have: true,
      more: rest / 100,
    });

  const quality = (eclipse.quality ?? 0) * 1.25;
  const kept = sum(found(gear, KEEPS));
  out.push({
    id: "alloy",
    name: "The Runefather's Alloy on two maces",
    gives:
      kept > 0
        ? `${Math.round(kept)}% chance to keep 40 of the 100.`
        : "60 to 75% chance each to keep 40 of the 100. For weapon set II, with Eclipse on that set.",
    have: kept > 0,
    keep: kept > 0 ? kept / 100 : 1,
    buy: { name: "The Runefather's Alloy" },
  });
  if (quality > 0)
    out.push({
      id: "quality",
      name: `Quality on Eclipse, ${Math.round(eclipse.quality)}%`,
      gives: `${Math.round(quality)}% chance to keep 40 of the 100.`,
      have: true,
      keep: quality / 100,
    });
  return out;
}

/** How long until the next Eclipse, on average */
export function refill(fuels: Fuel[]): Refill {
  const mine = fuels.filter((f) => f.have);
  const all = (of: (f: Fuel) => number | undefined) =>
    sum(mine.map((f) => of(f) ?? 0));
  const more = 1 + all((f) => f.more);
  const rate = all((f) => f.rate) * more;
  const need =
    FULL -
    KEPT *
      Math.min(
        1,
        all((f) => f.keep),
      );
  const after = (head: number) =>
    rate ? Math.max(0, need - head) / rate : null;
  return { alone: after(0), pressed: after(all((f) => f.press) * more) };
}

/** What you lack, each with how soon Eclipse would be back with it, the best first */
export function fuelSteps(fuels: Fuel[]) {
  return fuels
    .filter((f) => !f.have)
    .map((f) => {
      const then = refill(
        fuels.map((x) => (x === f ? { ...x, have: true } : x)),
      );
      return { ...f, then };
    })
    .sort((a, b) => (a.then.pressed ?? 99) - (b.then.pressed ?? 99));
}

/** "Eclipse is back in about 6 seconds instead of 27." "" when it stays the same */
export function sayRefill(now: Fuel[], then: Fuel[]): string {
  const [a, b] = [refill(now).pressed, refill(then).pressed];
  if (b == null)
    return a == null ? "" : "Nothing would fill Eclipse by itself.";
  if (a == null) return `Eclipse would fill in about ${Math.round(b)} seconds.`;
  if (Math.abs(a - b) < 0.5) return "";
  return `Eclipse is back in about ${Math.round(b)} seconds instead of ${Math.round(a)}. No damage number counts that.`;
}
