// Flasks and charms you check: what one does for you, and which would do more.
// Numbers from poe2db.tw/us/Life_Flasks, Mana_Flasks and Charms, 2026-12-31.
import { beltOf, charmsOf, needsThawing } from "./charms";
import { ItemCategory, ParsedItem } from "@/parser";
import { Element, ELEMENTS, GloamConfig } from "./build";
import { needRes, styleOf } from "./style";
import { goalOf, takeLess } from "./suggest";
import { aOrAn } from "./words";

type Tier = [name: string, level: number, amount: number, seconds: number];
const FLASKS: Record<"Life" | "Mana", Tier[]> = {
  Life: [
    ["Ultimate", 60, 920, 3],
    ["Transcendent", 50, 840, 4],
    ["Gargantuan", 40, 710, 5],
    ["Colossal", 30, 450, 4],
    ["Giant", 23, 340, 4],
    ["Grand", 16, 260, 5],
    ["Greater", 10, 150, 4],
    ["Medium", 4, 90, 5],
    ["Lesser", 1, 50, 3],
  ],
  Mana: [
    ["Ultimate", 60, 310, 3],
    ["Transcendent", 50, 285, 3.5],
    ["Gargantuan", 40, 185, 2],
    ["Colossal", 30, 165, 2.5],
    ["Giant", 23, 165, 3.5],
    ["Grand", 16, 110, 2.5],
    ["Greater", 10, 90, 2.5],
    ["Medium", 4, 70, 3],
    ["Lesser", 1, 50, 2],
  ],
};

/** the charm for each resistance, and how much it adds while it lasts */
const RES_CHARM: Record<Element, [name: string, adds: number, level: number]> =
  {
    fire: ["Ruby Charm", 25, 5],
    cold: ["Sapphire Charm", 25, 5],
    lightning: ["Topaz Charm", 25, 5],
    chaos: ["Amethyst Charm", 18, 40],
  };
const AGAINST: Record<string, string> = {
  "Thawing Charm":
    "The moment you freeze it frees you and keeps you free for a few seconds. You can do nothing while frozen, so one of your charms should be this.",
  "Stone Charm":
    "The moment you are stunned it makes you immune to stuns for a few seconds.",
  "Silver Charm": "It takes slows off you for a few seconds.",
  "Staunching Charm": "It ends bleeding, which hurts most while you move.",
  "Antidote Charm": "It ends poison.",
  "Dousing Charm": "It puts out ignites, the burning after a fire hit.",
  "Grounding Charm": "It ends shock, which makes every hit do more to you.",
  "Cleansing Charm": "It takes curses off you for a few seconds.",
  "Golden Charm":
    "It is for loot: more rarity for a second when you kill a rare or a boss.",
};

const amountOf = (text: string) => {
  const m = /([\d.,]+)(?: \(augmented\))? (Life|Mana) over ([\d.]+)/.exec(text);
  if (!m) return null;
  const kind = m[2] as "Life" | "Mana";
  return { kind, amount: Number(m[1].replace(/,/g, "")), seconds: +m[3] };
};

function sayFlask(item: ParsedItem, cfg: GloamConfig, level: number): string {
  const has = amountOf(item.rawText);
  if (!has) return "";
  const { kind, amount, seconds } = has;
  if (kind === "Life" && styleOf(cfg).ci)
    return "Your build has 1 life and lives on energy shield, so a life flask does nothing for you.";
  const own = item.info.refName;
  const best = FLASKS[kind].find(([, at]) => at <= level);
  if (!best || !FLASKS[kind].some(([n]) => own === `${n} ${kind} Flask`))
    return "";
  const [name, , most, over] = best;
  if (own === `${name} ${kind} Flask`)
    return `It is the best kind of ${kind.toLowerCase()} flask you can use at level ${level}.`;
  const at = FLASKS[kind].find(([n]) => own === `${n} ${kind} Flask`)![1];
  if (at > level) return `You can use it from level ${at}.`;
  const what = `At level ${level} you can use the ${name} ${kind} Flask: ${most} ${kind.toLowerCase()} in ${over} seconds, where this one gives ${amount} in ${seconds}.`;
  if (/^Instant Recovery/m.test(item.rawText))
    return `${what.replace(/ in [\d.]+\.$/, " at once.")} The same mod on the bigger one is better still.`;
  return amount < most
    ? `${what} Even a white one without mods is better.`
    : `${what} With a mod like this one's it would give more still.`;
}

function sayCharm(name: string, cfg: GloamConfig, level: number): string {
  const { ci } = styleOf(cfg);
  if (ci && (name === "Amethyst Charm" || name === "Staunching Charm"))
    return "Chaos Inoculation makes you immune to that already.";
  const el = (Object.keys(RES_CHARM) as Element[]).find(
    (e) => RES_CHARM[e][0] === name,
  );
  if (!el) return AGAINST[name] ?? "";
  const res = needRes(cfg);
  const have = res[el];
  if (have == null) return "";
  const adds = RES_CHARM[el][1];
  const lacks = (e: Element) => goalOf(e) - (res[e] ?? goalOf(e));
  const first = ELEMENTS.filter((e) => RES_CHARM[e][2] <= level).sort(
    (a, b) => lacks(b) - lacks(a),
  )[0];
  // what the other one would do for you, if that is more
  const other =
    lacks(first) > lacks(el) && lacks(first) > 0
      ? ` You lack more ${first} resistance, so ${aOrAn(RES_CHARM[first][0])} does more for you.`
      : "";
  if (have >= goalOf(el) && el !== "chaos")
    return `Your ${el} resistance is at its cap already, so it adds nothing.${other}`;
  const helps = `When ${el} hits you, it adds ${adds}% for a few seconds. ${takeLess(el, have, have + adds)}`;
  return first === el
    ? `${helps} It is the charm for the resistance you lack most.`
    : `${helps}${other}`;
}

export interface FightCharm {
  name: string;
  why: string;
  /** you wear it */
  on: boolean;
}
const MOST = 3;
/** Which charms help most in a fight with this damage */
export function fightCharms(
  cfg: GloamConfig,
  types: string[],
  short: Array<{ el: Element; have: number; want: number }>,
): FightCharm[] {
  const { ci } = styleOf(cfg);
  const worst = [...short]
    .filter((g) => !(ci && g.el === "chaos"))
    .sort((a, b) => b.want - b.have - (a.want - a.have))[0];
  const worn = charmsOf(cfg).list;
  const picks: Array<[name: string, why: string]> = [];
  // left out only where your gear keeps you from freezing
  if (
    types.includes("cold") &&
    (needsThawing(cfg) !== false ||
      worn.some((c) => c.base === "Thawing Charm"))
  )
    picks.push(["Thawing Charm", "frees you when you are frozen"]);
  if (worst) {
    const [name, adds] = RES_CHARM[worst.el];
    picks.push([name, `+${adds}% ${worst.el} resistance while it lasts`]);
  }
  if (types.includes("lightning"))
    picks.push(["Grounding Charm", "ends shock"]);
  if (types.includes("physical")) picks.push(["Stone Charm", "stops a stun"]);
  if (types.includes("fire")) picks.push(["Dousing Charm", "puts out ignites"]);
  return picks.slice(0, MOST).map(([name, why]) => ({
    name,
    why,
    on: worn.some((c) => c.base === name),
  }));
}

export interface BeltStep {
  id: string;
  title: string;
  why: string;
  because: string;
}
/** What to change on your flasks and charms, as far as they are known */
export function beltSteps(cfg: GloamConfig, level: number): BeltStep[] {
  const mine = beltOf(cfg);
  if (!mine.length) return [];
  const { ci } = styleOf(cfg);
  const out: BeltStep[] = [];
  for (const kind of ["Life", "Mana"] as const) {
    if (kind === "Life" && ci) continue;
    const own = mine.find((b) => b.base.endsWith(`${kind} Flask`));
    if (!own || own.unique) continue;
    const tier = FLASKS[kind].find(([n]) => own.base === `${n} ${kind} Flask`);
    const best = FLASKS[kind].find(([, at]) => at <= level);
    if (!tier || !best) continue;
    const less = (a: number, b: number) => a < b * 0.85;
    // a small one that works faster can be a choice
    if (!less(tier[2], best[2]) || !less(tier[2] / tier[3], best[2] / best[3]))
      continue;
    const name = `${best[0]} ${kind} Flask`;
    out.push({
      id: `flask-${kind}`,
      title: `Get ${aOrAn(name)}`,
      why: `Yours is ${aOrAn(tier[0])} one: ${tier[2]} ${kind.toLowerCase()} in ${tier[3]} seconds. At level ${level} you can use this one: ${best[2]} in ${best[3]}.`,
      because:
        "The size of a flask does more than its mods, and a white one is usually cheap. An Orb of Transmutation and an Orb of Augmentation give it both its mods.",
    });
  }
  const charms = mine.filter((b) => b.base.endsWith(" Charm"));
  if (!charms.length) return out;
  const { slots, all } = charmsOf(cfg);
  // some may not have been read in yet
  if (!all) return out;
  const res = needRes(cfg);
  const idle = charms.flatMap((c) => {
    if (c.unique) return [];
    if (ci && /^(Amethyst|Staunching) /.test(c.base))
      return [{ name: c.base, why: "with Chaos Inoculation it does nothing" }];
    const el = ELEMENTS.find((e) => RES_CHARM[e][0] === c.base);
    return el && el !== "chaos" && (res[el] ?? 0) >= goalOf(el)
      ? [
          {
            name: c.base,
            why: `your ${el} resistance is at its cap without it`,
          },
        ]
      : [];
  })[0];
  const has = (name: string) => charms.some((c) => c.base === name);
  const get = needsThawing(cfg)
    ? "Thawing Charm"
    : idle
      ? has("Stone Charm")
        ? null
        : "Stone Charm"
      : null;
  if (get)
    out.push({
      id: "charm",
      title: `Wear ${aOrAn(get)}`,
      why: `${
        idle
          ? `It can take the place of your ${idle.name}: ${idle.why}.`
          : charms.length < slots
            ? "You have room for one more charm."
            : "Put it in place of the charm you would miss least."
      } ${AGAINST[get]}`,
      because:
        get === "Thawing Charm"
          ? "13 of the 15 endgame builds this app was checked with wear one. A white one is usually cheap."
          : "A stun stops you in the middle of a fight, where the next hit lands. A white one is usually cheap.",
    });
  return out;
}

/** Empty for anything else, and where nothing sure can be said */
export function sayBelt(item: ParsedItem, cfg: GloamConfig, level: number) {
  if (item.category === ItemCategory.Flask) return sayFlask(item, cfg, level);
  if (item.category !== ItemCategory.Charm) return "";
  return sayCharm(item.info.refName, cfg, level).trim();
}

/**
 * What one use gives and how soon the next one is there, off the numbers on the
 * flask or charm. `pool`: your life and mana, where the app knows them.
 */
export function beltFacts(
  item: ParsedItem,
  pool: { Life?: number; Mana?: number } = {},
): string[] {
  if (
    item.category !== ItemCategory.Flask &&
    item.category !== ItemCategory.Charm
  )
    return [];
  const text = item.rawText.replace(/ \((augmented|unmet)\)/g, "");
  const out: string[] = [];
  const gives =
    /Recovers ([\d.,]+) (Life|Mana)(?: over ([\d.]+) Seconds?)?/.exec(text);
  if (gives) {
    const kind = gives[2] as "Life" | "Mana";
    const amount = Number(gives[1].replace(/,/g, ""));
    const all = pool[kind];
    const share = all ? Math.round((100 * amount) / all) : 0;
    const atOnce = /^Instant Recovery/m.test(text)
      ? 100
      : Number(
          /(\d+)(?:\([^)]*\))?% of Recovery applied Instantly/.exec(
            text,
          )?.[1] ?? 0,
        );
    const when =
      atOnce === 100
        ? " at once"
        : gives[3]
          ? ` in ${gives[3]} seconds${atOnce ? `, ${Math.round((amount * atOnce) / 100)} of it at once` : ""}`
          : "";
    out.push(
      `One use gives ${amount} ${kind.toLowerCase()}${when}${share ? `, ${share >= 100 ? "all" : `${share}%`} of yours` : ""}.`,
    );
  }
  const use = /Consumes (\d+) of (\d+) Charges/.exec(text);
  if (!use) return out;
  const [cost, holds] = [Number(use[1]), Number(use[2])];
  const uses = Math.floor(holds / cost);
  if (uses)
    out.push(`Full, it holds ${uses === 1 ? "one use" : `${uses} uses`}.`);
  const fills = Number(
    /Gains ([\d.]+)(?:\([^)]*\))? Charges per Second/.exec(text)?.[1] ?? 0,
  );
  const kills = Number(
    /(\d+)(?:\([^)]*\))?% Chance to gain a charge when you kill/i.exec(
      text,
    )?.[1] ?? 0,
  );
  if (fills)
    out.push(
      `It fills by itself, one use every ${Math.round(cost / fills)} seconds, also in a boss fight with nothing to kill.`,
    );
  if (kills)
    out.push(
      `That chance makes one more use out of some ${Math.round((100 * cost) / kills)} kills, and nothing in a fight against one boss.`,
    );
  return out;
}
