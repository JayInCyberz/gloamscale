// Prospero's Coins: two extra slots an Assassin gets from Prospero's Blade. Each
// coin has a prefix and a suffix and drops corrupted, so what counts is which one
// to put in. What the mods do comes from the damage engine.
import { shallowRef } from "vue";
import type { ParsedItem } from "@/parser";
import type { GloamConfig, SkillInfo } from "./config";
import { lineAdds, pickSkill, skillsOf } from "./full-damage";
import { both, type Gain, sayGain } from "./gains";
import { settleRolls } from "./pob";

const COIN = "Prospero's Coin";
/** the ascendancy point that opens the two slots */
const BLADE = 1053;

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

/** The mods of a copied coin: what stands under the item level */
export function linesOf(raw: string): string[] {
  const parts = raw.split(/\r?\n-{4,}\r?\n/);
  const at = parts.findIndex((p) => /^Item Level:/m.test(p));
  return (parts[at + 1] ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^[{(]/.test(l) && !/^Corrupted$/.test(l))
    .map(settleRolls);
}

/** "(18-28)% increased" in the middle of its range */
const middle = (lines: string[]) => lines.map((l) => settleRolls(l));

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

/** undefined while it is worked out; a null inside: the numbers can't show it */
export function coinGain(cfg: GloamConfig, lines: string[]): Gain | undefined {
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  if (!skill || !lines.length) return undefined;
  const text = middle(lines).join("\n");
  const damage = lineAdds(cfg, skill, text);
  const survival = lineAdds(cfg, skill, text, "linesGuard");
  return damage === undefined || survival === undefined
    ? undefined
    : { damage, survival, whole: true };
}

export interface CoinRow extends CoinMod {
  gain: Gain;
}
const SEEN = 0.002;
const shieldless = (cfg: GloamConfig) =>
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
    const gain = coinGain(cfg, m.lines);
    if (!gain) left++;
    return gain && both(gain) > SEEN ? [{ ...m, gain }] : [];
  });
  return { rows: rows.sort((a, b) => both(b.gain) - both(a.gain)), left };
}

const FEEDS: Array<[skill: string, re: RegExp, why: string]> = [
  ["Eclipse", /\bGlory\b/, "fills Eclipse sooner"],
  ["Eclipse", /Maximum Darkness/, "more Darkness to spend"],
  ["Eclipse", /Shade Limit/, "one more Shade under Eclipse"],
];
/** The ones without a number that a skill of yours runs on */
export const feeding = (skills: SkillInfo[]) =>
  coinMods.value.flatMap((m) => {
    const hit = FEEDS.find(
      ([skill, re]) =>
        skills.some((s) => s.name === skill) && m.lines.some((l) => re.test(l)),
    );
    return hit ? [{ ...m, why: hit[2] }] : [];
  });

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
      "Read in your character under What to fix, and this says what the coin does for you.",
    );
  }
  const gain = coinGain(cfg, lines);
  if (!gain) return mid("Trying it on your build.");
  const does = `About ${sayGain(gain)}`;
  const blank = lines.filter((l) => {
    const g = coinGain(cfg, [l]);
    return g && Math.abs(both(g)) <= SEEN;
  });
  const rest = blank.length
    ? ` Not in that number: ${blank.join(", ")}. Judge that by what it does.`
    : "";
  const mine = (cfg.character.coins ?? []).map((c) => coinGain(cfg, c));
  if (mine.some((g) => !g)) return mid("Trying it on your build.");
  if (!cfg.character.coins) {
    return mid(
      `${does}.${rest} Read in your character again to compare it with your own coins.`,
    );
  }
  if (mine.length < 2) {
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
