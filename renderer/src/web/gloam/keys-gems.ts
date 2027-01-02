// Uncut gems and trial keys you check: what they are good for with your
// character. Both used to come with nothing but a price.
import { ItemCategory, ParsedItem } from "@/parser";
import { LOGBOOK } from "./bosses";
import { attrsShort, type GloamConfig } from "./build";
import { statsNow } from "./char-sheet";
import { SPIRIT_GEMS } from "./spirit-gems";
import { mainSkill, mySkills } from "./style";
import { gemAttrs, listed, needsLevel } from "./suggest";
import { ascendancyPointsByAreaLevel } from "@/web/price-check/filters/create-item-filters";
import { aOrAn } from "./words";

type PriceEx = (name: string) => string;

function sayGem(name: string, cfg: GloamConfig, level: number): string {
  const m = /^Uncut (Skill|Spirit|Support) Gem \(Level (\d+)\)$/.exec(name);
  if (!m) return "";
  const [, kind, n] = m;
  if (kind === "Support")
    return `It cuts a support gem of level ${n} or lower.`;
  const to = Number(n);
  const from = needsLevel(to);
  if (from > level)
    return `A level ${to} gem needs character level ${from}, and you are ${level}. Until then it does nothing for you.`;
  const main = mainSkill(cfg);
  const lifts = mySkills(cfg)
    .filter(
      (s) =>
        s.level > 0 &&
        s.level < to &&
        SPIRIT_GEMS.has(s.name) === (kind === "Spirit"),
    )
    .sort(
      (a, b) =>
        Number(b.name === main) - Number(a.name === main) || a.level - b.level,
    )
    .map((s) => {
      const stats = statsNow(cfg);
      const lack =
        "Dex" in stats ? attrsShort(gemAttrs(s.name, to), stats) : [];
      return `${s.name} (now ${s.level}${lack.length ? `, needs ${listed(lack.map((l) => `${l.more} more ${l.name}`))} first` : ""})`;
    });
  if (cfg.character?.skills.length || lifts.length)
    return lifts.length
      ? `It would lift one of yours to level ${to}: ${listed(lifts)}.`
      : `All your ${kind.toLowerCase()} gems are at level ${to} or higher, so it is one to sell.`;
  return `It cuts a new skill, or lifts one you have to level ${to}. At level ${level} you can use it.`;
}

function sayTrial(item: ParsedItem, priceOf: PriceEx): string {
  const name = item.info.refName;
  const area = item.areaLevel;
  if (!area) return "";
  const sets = ascendancyPointsByAreaLevel(name, area);
  const n = item.trials?.numberOfTrials;
  const points = `At area level ${area} it can take you to ${sets * 2} ascendancy points in all.`;
  if (name === "Djinn Barya")
    return `It is a way into the Trial of the Sekhemas${n ? `, ${n === 1 ? "one floor" : `${n} floors`} long` : ""}. Every hit you take costs Honour, and without Honour the run is over. ${points}${n === 4 ? " Zarokh waits at the end." : ""}`;
  const hint = item.trials?.ultimatumHint;
  const fate = hint && `${hint} Fate`;
  const worth = fate && priceOf(fate);
  return `It is a way into the Trial of Chaos${n ? `, ${n} rounds long` : ""}. Take the modifiers your build ignores, and leave with what you have if a round goes badly. ${points}${fate ? ` The word on it says it can end with ${aOrAn(fate)}${worth ? `, worth ${worth}` : ""}.` : ""}`;
}

const HONOUR = /([\d.]+)(?:\([^)]*\))?% to Honour Resistance/;
function sayRelic(item: ParsedItem): string {
  const has = HONOUR.exec(item.rawText)?.[1];
  return `It only works in the Trial of the Sekhemas. Honour resistance makes every hit cost you less Honour, so look for that first: ${has ? `this one has ${has}%, and ` : ""}small relics get up to 22%, the big ones up to 40%.`;
}

/** Empty for anything else */
export function sayKeyOrGem(
  item: ParsedItem,
  cfg: GloamConfig,
  level: number,
  priceOf: PriceEx,
) {
  const name = item.info.refName;
  if (item.category === ItemCategory.Relic) return sayRelic(item);
  if (name === LOGBOOK)
    return "On the atlas, at a Logbook Expedition, it uncovers a stretch of ocean with Grand Expeditions in it. Their chests need no strong character.";
  return name === "Djinn Barya" || name === "Inscribed Ultimatum"
    ? sayTrial(item, priceOf)
    : sayGem(name, cfg, level);
}
