// What to do next, put together from what the other tabs already know.
// No Vue here, so the order can be tested alone.
import { fullName } from "./alerts";
import { CAMPAIGN } from "./campaign";
import { ELEMENTS, GloamConfig } from "./config";
import { sayStep, type Step } from "./goals";
import type { FarmPick } from "./farms";
import type { Check } from "./guide";
import type { Place } from "./nav";
import type { Trip } from "./plan";
import { playOf, needRes } from "./style";
import type { Seen } from "./profiles";
import type { Sale } from "./sales";
import {
  goalOf,
  isFree,
  SKIPPED_STEP,
  SPIRIT_STEP,
  Suggestion,
} from "./suggest";

export interface Row {
  id: string;
  /** what it is about, in a word or two */
  about: string;
  title: string;
  why: string;
  to: Place;
  /** time matters: a price or a listing */
  now?: boolean;
}

export interface HomeInput {
  cfg: GloamConfig;
  now: number;
  /** what is on sale, with its nudge, the most pressing first */
  sales: Array<Sale & { nudge: { text: string; act: boolean } }>;
  upgrades: Suggestion[];
  /** the runes of the first of them, when one trip gets several */
  trip?: Trip | null;
  /** the next points of the build you follow; "done" when you have them all */
  passive: { name: string; points: string; why: string } | "done" | null;
  /** what differs from the build, most important first */
  build: Check[];
  farms: FarmPick[];
  /** the next point on the atlas tree, null when there is none or no data */
  atlas: { name: string; tree: string; why: string } | null;
  /** the endgame path to work on, null before maps */
  path?: { name: string; step: string; why: string } | null;
  tier: number;
  /** the waystone advice of the XP tab */
  xp: string;
  /** a name in the game's log that no character has */
  asked?: Seen | null;
  fmtEx: (ex: number) => string;
  /** what of yours a game update changed; null = not looked at yet */
  changed?: number | null;
  /** GGG's newest notes you haven't looked at that name something of yours */
  notes?: { title: string; yours: Set<string> } | null;
  /** what you save for, with where you stand */
  goal?: Step | null;
  /** how many more there are after it */
  goalsLeft?: number;
}

const DAY = 864e5;

export function homeRows(s: HomeInput): Row[] {
  // self-found: nothing to sell, buy or save up for
  const ssf = playOf(s.cfg).ssf;
  const cfg = ssf ? { ...s.cfg, alerts: [] } : s.cfg;
  const out: Row[] = [];

  const hits = cfg.alerts.filter((a) => a.hit && s.now - a.hit.at < DAY);
  if (hits.length) {
    const [a] = hits;
    out.push({
      id: "alerts",
      about: "Alert",
      title: `${fullName(a)} is at ${s.fmtEx(a.hit!.ex)}`,
      why:
        `That is ${a.when === "falls" ? "under" : "over"} your ${a.amount} ${a.currency}.` +
        (hits.length > 1 ? ` ${more(hits.length - 1, "alert")} went off.` : ""),
      to: { tab: "market", view: "alerts" },
      now: true,
    });
  }

  const due = ssf ? [] : s.sales.filter((x) => x.nudge.act);
  if (due.length) {
    const [a] = due;
    out.push({
      id: "sales",
      about: "Listing",
      title: `${a.name}, ${a.amount} ${a.currency}`,
      why:
        `${a.nudge.text}.` +
        (due.length > 1
          ? ` ${more(due.length - 1, "listing")} need${due.length === 2 ? "s" : ""} a look.`
          : ""),
      to: { tab: "market", view: "selling" },
      now: true,
    });
  }

  if (!ssf && s.goal?.ex != null) {
    const ready = s.goal.left <= 0;
    out.push({
      id: "goal",
      about: "Goal",
      title: ready
        ? `You can pay for ${s.goal.goal.name}`
        : `${s.goal.goal.name}, ${Math.floor(s.goal.share * 100)}% there`,
      why: ready
        ? "Check that it is still for sale at that price first."
        : sayStep(s.goal, s.fmtEx) +
          (s.goalsLeft ? ` ${more(s.goalsLeft, "thing")} on your list.` : ""),
      to: { tab: "character", view: "goal" },
      now: ready,
    });
  }

  if (s.asked) {
    out.push({
      id: "asked",
      about: "Character",
      title: `Is ${s.asked.name} yours?`,
      why: `The game says ${s.asked.className}, level ${s.asked.level}. Answer in the menu with your character's name, at the top right.`,
      to: { tab: "character", view: "fix" },
      now: true,
    });
  }
  const news = cfg.follow?.news;
  if (news) {
    out.push({
      id: "news",
      about: "Build",
      title: `${cfg.follow!.name} changed the build`,
      why:
        `${news.lines[0]}.` +
        (news.lines.length > 1
          ? ` ${more(news.lines.length - 1, "change")}.`
          : ""),
      to: { tab: "character", view: "build" },
      now: true,
    });
  }

  const { patch } = cfg;
  if (patch && !patch.seen && s.changed !== 0) {
    out.push({
      id: "patch",
      about: "Patch",
      title: s.changed
        ? `Patch ${patch.patch} changed ${s.changed} thing${s.changed === 1 ? "" : "s"} you use`
        : `The game is at patch ${patch.patch}`,
      why: "See the numbers before and after, and what is out of date here.",
      to: { tab: "character", view: "patch" },
      now: true,
    });
  }

  if (s.notes) {
    const [line] = s.notes.yours;
    out.push({
      id: "notes",
      about: "Hotfix",
      title: `${s.notes.title} names something you use`,
      why:
        line +
        (s.notes.yours.size > 1
          ? ` ${more(s.notes.yours.size - 1, "line")}.`
          : ""),
      to: { tab: "character", view: "patch" },
      now: true,
    });
  }

  if (cfg.setup !== "done") {
    out.push({
      id: "setup",
      about: "Setup",
      title: "Set it up for your character",
      why: "League, character, keys and loot filter. It takes about three minutes.",
      to: { tab: "setup" },
      now: true,
    });
  }

  const known = cfg.character != null || cfg.worn.length > 0;
  if (!known) {
    out.push({
      id: "import",
      about: "Character",
      title: "Read in your character",
      why: "Copy it from your poe.ninja page or Path of Building once, and gear, skills and passive advice fit you. Without one, check each piece you wear in the game once.",
      to: { tab: "character", view: "fix" },
    });
  } else {
    const grown = cfg.character ? cfg.level - cfg.character.level : 0;
    if (grown >= 2) {
      out.push({
        id: "reimport",
        about: "Character",
        title:
          cfg.character!.made == null
            ? "Read in your character again"
            : "Bring your whole character up to date",
        why: `You were level ${cfg.character!.level} then and are ${cfg.level} now, so the advice below may be out of date.${
          cfg.character!.made == null
            ? ""
            : " Read in what you changed, and it is made again."
        }`,
        to: { tab: "character", view: "fix" },
      });
    }
  }
  const trip = s.trip;
  const skipped = s.upgrades.find((u) => u.id === SKIPPED_STEP);
  if (skipped)
    out.push({
      id: "skipped",
      about: "Free fix",
      title: skipped.title,
      why: skipped.why,
      to: { tab: "xp" },
    });
  const spirit = s.upgrades.find((u) => u.id === SPIRIT_STEP);
  if (spirit)
    out.push({
      id: "spirit",
      about: "Free fix",
      title: spirit.title,
      why: spirit.why,
      to: { tab: "character", view: "gems" },
    });
  const toBuy = s.upgrades.filter((u) => !isFree(u));
  const [up, then] = trip ? toBuy.slice(trip.steps - 1) : toBuy;
  const after = then ? ` After that: ${lower(then.title)}.` : "";
  if (up) {
    out.push({
      id: "upgrade",
      about: "Upgrade",
      title: trip?.title ?? up.title,
      why:
        (trip
          ? trip.why
          : up.gains.length
            ? `${cap(up.gains.map((g) => `${g.el} ${g.from}% to ${g.to}%`).join(", "))}.`
            : up.why) + after,
      to: { tab: "character", view: "fix" },
    });
  }
  if (known) {
    const unknown = ELEMENTS.filter((el) => cfg.res[el] == null);
    if (unknown.length) {
      out.push({
        id: "sheet",
        about: "Character",
        title: `Tell it your ${unknown.join(", ")} resistance`,
        why: cfg.sheetKey
          ? `Open the character panel in the game and press ${cfg.sheetKey}.`
          : "Paste a screenshot of your character panel.",
        to: { tab: "character", view: "fix" },
      });
    }
  }

  const [differs] = s.build;
  if (differs) {
    out.push({
      id: "build",
      about: "Build",
      title: differs.todo,
      why:
        differs.why +
        (s.build.length > 1
          ? ` ${more(s.build.length - 1, "difference")} from the build.`
          : ""),
      to: { tab: "character", view: "build" },
    });
  }

  if (known && cfg.targetTree && !cfg.guide) {
    out.push({
      id: "guide",
      about: "Build",
      title: "Compare your skills and gear with the build",
      why: "Load the build once more. Older versions kept only its passive tree.",
      to: { tab: "character", view: "build" },
    });
  }

  if (!cfg.targetTree && !cfg.guide) {
    out.push({
      id: "tree",
      about: "Passives",
      title: "Pick a build to follow",
      why: "Paste its link, and your next points show up here.",
      to: { tab: "tree" },
    });
  } else if (cfg.targetTree && s.passive && s.passive !== "done") {
    out.push({
      id: "passive",
      about: "Passives",
      title: `${s.passive.name}, ${s.passive.points}`,
      why: s.passive.why ? `${cap(s.passive.why)}.` : "Next on the way.",
      to: { tab: "tree" },
    });
  }

  // free resistance you may have walked past
  const res = needRes(cfg);
  const missed = CAMPAIGN.filter(
    (c) =>
      c.res &&
      !cfg.campaignDone.includes(c.id) &&
      ELEMENTS.some(
        (el) =>
          c.gives.toLowerCase().includes(el) &&
          res[el] != null &&
          res[el]! < goalOf(el),
      ),
  );
  if (missed.length && !skipped) {
    const [c] = missed;
    out.push({
      id: "campaign",
      about: "Free res",
      title: `${c.gives}, act ${c.act}`,
      why:
        `${c.what} in ${c.where}. Tick it off under Farm, XP and campaign.` +
        (missed.length > 1
          ? ` ${more(missed.length - 1, "bonus", "es")} to check.`
          : ""),
      to: { tab: "xp" },
    });
  }

  const farm = s.farms.find((f) => !f.blockers.length);
  if (s.tier && farm) {
    out.push({
      id: "farm",
      about: "Farm",
      title: farm.farm.name,
      why: `${farm.farm.tablets} ${s.xp}`,
      to: { tab: "farm", view: "where" },
    });
  } else {
    const [next] = s.farms;
    out.push({
      id: "farm",
      about: s.tier ? "Farm" : "XP",
      title: s.tier && next ? `Work toward ${next.farm.name}` : s.xp,
      why:
        s.tier && next
          ? `It needs ${next.blockers.join(", ")}.`
          : "Set your highest waystone tier under Farm once you run maps.",
      to: s.tier ? { tab: "farm", view: "where" } : { tab: "xp" },
    });
  }
  if (s.tier && s.path) {
    out.push({
      id: "path",
      about: "Endgame",
      title: `${s.path.name}: ${lower(s.path.step)}`,
      why: s.path.why,
      to: { tab: "farm", view: "paths" },
    });
  }
  if (s.tier && s.atlas) {
    const { name, tree, why } = s.atlas;
    out.push({
      id: "atlas",
      about: "Atlas",
      title: cfg.atlas.taken.length
        ? `${name}, ${tree}`
        : "Mark the atlas points you have",
      why: cfg.atlas.taken.length
        ? why
        : `Your next points then show up here. Without any, start with ${name} on the ${tree}.`,
      to: { tab: "farm", view: "atlas" },
    });
  }
  return out;
}

const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1);
const lower = (s: string) => s && s[0].toLowerCase() + s.slice(1);
const more = (n: number, what: string, end = "s") =>
  `${n} more ${what}${n > 1 ? end : ""}`;

/** Things people look for that are part of a page with another name */
export const PARTS: Array<{
  name: string;
  hint: string;
  to: Place;
  also?: string;
}> = [
  {
    name: "Tonight's plan",
    hint: "what to sell, buy and run in the time you have",
    also: "plan time hours evening session what to do next today",
    to: { tab: "home" },
  },
  {
    name: "Where you are",
    hint: "the area or map you are in, its boss and its bonuses",
    also: "right now zone area map timer campaign act",
    to: { tab: "home" },
  },
  {
    name: "Your map times",
    hint: "which maps go quickly for you, and which kill you",
    also: "fast slow layout best maps runs speed deaths timer",
    to: { tab: "farm", view: "pace" },
  },
  {
    name: "How you play",
    hint: "your main skill, self-found, hardcore",
    also: "playstyle build ssf hc solo trade minion spell attack",
    to: { tab: "build" },
  },
  {
    name: "Resistances",
    hint: "type them in",
    also: "cold fire lightning chaos res",
    to: { tab: "build" },
  },
  {
    name: "Campaign bonuses",
    hint: "tick off what you have",
    to: { tab: "xp" },
  },
  {
    name: "Backup",
    hint: "save everything in one file, or restore it",
    also: "export import restore move another pc",
    to: { tab: "health" },
  },
];
