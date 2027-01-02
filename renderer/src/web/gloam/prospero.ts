// Prospero's Coins: two extra slots an Assassin gets from Prospero's Blade. Each
// coin has a prefix and a suffix and drops corrupted, so what counts is which one
// to put in. What the mods do comes from the damage engine.
import { shallowRef } from "vue";
import type { ParsedItem } from "@/parser";
import type { GloamConfig, SkillInfo } from "./config";
import { both, type Gain, sayGain } from "./gains";
import { BLADE, COIN_SLOTS } from "./coin-slots";
import { pickSkill, skillsOf, vitalsOf } from "./full-damage";
import { linesGain, SEEN } from "./line-gains";

const COIN = "Prospero's Coin";

export interface CoinMod {
  side: "p" | "s";
  lines: string[];
}
export const coinMods = shallowRef<CoinMod[]>([]);
export const setCoinMods = (rows: Array<["p" | "s", string[]]>) => {
  coinMods.value = rows.map(([side, lines]) => ({ side, lines }));
};
let loading: Promise<void> | null = null;
export function loadCoinMods(): Promise<void> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/coins.json`)
    .then((r) => r.json())
    .then(setCoinMods)
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

export const isCoin = (item: ParsedItem) => item.info.refName === COIN;

/** Can this character wear one? "" when it can, or nobody knows */
export function cannotWear(cfg: GloamConfig): string {
  const who = cfg.character;
  if (!who) return "";
  if (who.ascendancy !== "Assassin") return "Only an Assassin can wear it.";
  const nodes = cfg.myTree?.spec.nodes;
  return nodes?.length && !nodes.includes(BLADE)
    ? "You need the ascendancy point Prospero's Blade before you can wear it."
    : "";
}

export interface CoinRow extends CoinMod {
  gain: Gain;
}
export const shieldless = (cfg: GloamConfig) =>
  !cfg.worn.some((w) => /Shield|Targe|Buckler/i.test(w.category ?? ""));

/** What each mod does for you, the most first; `left`: still being tried */
export function rankCoins(cfg: GloamConfig): {
  rows: CoinRow[];
  left: number;
} {
  const noBlock = shieldless(cfg);
  let left = 0;
  const rows = coinMods.value.flatMap((m): CoinRow[] => {
    // the engine lets you block with bare hands
    if (noBlock && m.lines.some((l) => /\bBlock/.test(l))) return [];
    const gain = linesGain(cfg, m.lines);
    if (!gain) left++;
    return gain && both(gain) > SEEN ? [{ ...m, gain }] : [];
  });
  return { rows: rows.sort((a, b) => both(b.gain) - both(a.gain)), left };
}

const FEEDS: Array<[skill: string, re: RegExp, why: string]> = [
  [
    "Eclipse",
    /require Glory generate 10 Glory/,
    "fills Eclipse within ten seconds, as long as you drink a life flask every four",
  ],
  [
    "Eclipse",
    /retain 40% of Glory/,
    "leaves Glory behind for the next Eclipse",
  ],
  ["Eclipse", /^(?!.*\bBanner).*\bGlory\b/, "fills Eclipse sooner"],
  ["Eclipse", /Maximum Darkness/, "more Darkness to spend"],
  ["Eclipse", /Shade Limit/, "one more Shade under Eclipse"],
  [
    "Eclipse",
    /Remnants you create have \d+% increased effect/,
    "more Darkness from Remnants",
  ],
  ...["Blade of Night", "Shadow Assault"].flatMap(
    (skill): Array<[string, RegExp, string]> => [
      [
        skill,
        /^Physical Damage is Pinning/,
        "holds what you hit in place, and with a second coin that stops Pinned enemies from acting they do nothing at all",
      ],
      [
        skill,
        /^Pinned enemies cannot perform actions/,
        "keeps enemies you Pin from doing anything, once something of yours Pins",
      ],
    ],
  ),
  [
    "Shroud",
    /^(?!.*(Meta|Warcry|Minion|Companion)).*increased Cooldown Recovery Rate$/,
    "brings Shroud back sooner",
  ],
];
/** Why a skill of yours runs on it, though no number shows that; "" when none does */
export const feeds = (skills: SkillInfo[], lines: string[]) =>
  FEEDS.find(
    ([skill, re]) =>
      skills.some((s) => s.name === skill) && lines.some((l) => re.test(l)),
  )?.[2] ?? "";
/** The ones without a number that a skill of yours runs on */
export const feeding = (skills: SkillInfo[]) =>
  coinMods.value.flatMap((m) => {
    const why = feeds(skills, m.lines);
    return why ? [{ ...m, why }] : [];
  });

const SPIRITED = /\bSpirit\b|Reservation/;
/** Spirit your buffs lack, now and with this on; null when it doesn't matter
 * here, undefined while it is worked out */
function shortBy(cfg: GloamConfig, lines: string[]) {
  if (!lines.some((l) => SPIRITED.test(l))) return null;
  const opened = skillsOf(cfg);
  const skill = pickSkill(opened?.skills ?? [], cfg);
  const now = Math.ceil(-(opened?.stats.spiritLeft ?? 0));
  if (!skill || now < 1) return null;
  const v = vitalsOf(cfg, skill, { line: lines.join("\n") });
  return v && { now, then: Math.ceil(-v.spiritLeft) };
}

export interface CoinCall {
  label: string;
  why: string;
  tone: "good" | "mid" | "low";
}
/** Keep it or not, for a coin you copied */
export function coinCall(cfg: GloamConfig, lines: string[]): CoinCall {
  const no = cannotWear(cfg);
  if (no) return { label: "Not for you now", why: no, tone: "mid" };
  const mid = (why: string): CoinCall => ({ label: "", why, tone: "mid" });
  if (!lines.length) return mid("Identify it first.");
  if (!cfg.character?.code) {
    return mid(
      "Read in your character or your gear under What to fix, and this says what the coin does for you.",
    );
  }
  const gain = linesGain(cfg, lines);
  if (!gain) return mid("Trying it on your build.");
  const does = `About ${sayGain(gain)}`;
  const short = shortBy(cfg, lines);
  if (short === undefined) return mid("Trying it on your build.");
  if (short && short.then < 1)
    return {
      label: "Keep it",
      why: `With it all your buffs fit in your Spirit, which is ${short.now} short for them now. ${does}.`,
      tone: "good",
    };
  const blank = lines.filter((l) => {
    if (short && SPIRITED.test(l)) return false;
    const g = linesGain(cfg, [l]);
    return g && Math.abs(both(g)) <= SEEN;
  });
  const unseen = blank.length
    ? ` Not in that number: ${blank.join(", ")}. Judge that by what it does.`
    : "";
  const rest = short
    ? ` It leaves your buffs ${short.then} Spirit short instead of ${short.now}.${unseen}`
    : unseen;
  if (cfg.character.coins?.some((c) => c.join() === lines.join()))
    return { label: "Yours", why: "You wear this one.", tone: "mid" };
  const mine = (cfg.character.coins ?? []).map((c) => linesGain(cfg, c));
  if (mine.some((g) => !g)) return mid("Trying it on your build.");
  if (!cfg.character.coins) {
    return mid(
      `${does}.${rest} ${
        cfg.character.made == null
          ? "Read in your character again"
          : "Read your own coins in under What to fix"
      } to compare it with your own coins.`,
    );
  }
  if (mine.length < COIN_SLOTS && cfg.character.made == null) {
    return {
      label: "Put it in",
      why: `${does}, and you have a free slot for a coin.${rest}`,
      tone: "good",
    };
  }
  const weakest = Math.min(...mine.map((g) => both(g!)));
  if (both(gain) > weakest + SEEN) {
    return {
      label: "Better than yours",
      why: `${does}. Your weaker coin gives ${Math.round(weakest * 1000) / 10}% in all.${rest}`,
      tone: "good",
    };
  }
  return blank.length
    ? mid(`${does}, less than either of yours.${rest}`)
    : {
        label: "No better",
        why: `${does}, less than either of yours.`,
        tone: "low",
      };
}
