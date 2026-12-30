// One set of gear, needs, build and loot filter for each character. The one in
// use sits in the settings themselves, where everything reads it; the others
// wait in `chars`. No Vue here, so it can be tested alone.
import {
  Defaults,
  defaultGloam,
  GloamConfig,
  PER_CHAR,
  SavedChar,
} from "./config";
import { CAMPAIGN } from "./campaign";
import { ELEMENTS } from "./config";
import { baseClass, weightsFor } from "./kit";

const copy = <T>(x: T): T =>
  x === undefined ? x : (JSON.parse(JSON.stringify(x)) as T);

/** what belongs to the character in use now */
const pack = (cfg: GloamConfig): Defaults =>
  copy(Object.fromEntries(PER_CHAR.map((k) => [k, cfg[k]])) as Defaults);

export const active = (cfg: GloamConfig): SavedChar =>
  cfg.chars.find((c) => c.id === cfg.charId) ?? cfg.chars[0];

/** The class of the character in use, "" when nothing says it */
export const classNow = (cfg: GloamConfig): string =>
  baseClass(cfg.character?.className) ||
  baseClass(active(cfg)?.className) ||
  baseClass(cfg.guide?.className);

export interface CharRow {
  id: string;
  name: string;
  className: string;
  level: number;
  now: boolean;
}
export const charRows = (cfg: GloamConfig): CharRow[] =>
  cfg.chars.map((c) => {
    const now = c.id === cfg.charId;
    const from = now ? cfg : c.data;
    const asc = from?.character?.ascendancy;
    return {
      id: c.id,
      name: c.name,
      className:
        (asc && asc !== "None" && asc) ||
        from?.character?.className ||
        c.className,
      level: from?.level ?? 1,
      now,
    };
  });
export const titleOf = (r: Pick<CharRow, "name" | "className">) =>
  r.name || r.className || "My character";

export function switchTo(cfg: GloamConfig, id: string): boolean {
  const next = cfg.chars.find((c) => c.id === id);
  if (!next || id === cfg.charId) return false;
  const old = pack(cfg);
  const data = { ...freshFor(cfg, next.className, 1), ...copy(next.data) };
  // the game's folder is the same for all of them
  data.loot = { ...data.loot, folder: cfg.loot.folder };
  cfg.chars = cfg.chars.map((c) =>
    c.id === cfg.charId
      ? { ...c, data: old }
      : c.id === id
        ? { ...c, data: null }
        : c,
  );
  cfg.charId = id;
  Object.assign(cfg, data);
  return true;
}

function freshFor(
  cfg: GloamConfig,
  className: string,
  level: number,
): Defaults {
  const base = pack(defaultGloam());
  return {
    ...base,
    level,
    res: { cold: null, chaos: null, lightning: null, fire: null },
    weights: weightsFor(baseClass(className)),
    budgetEx: cfg.budgetEx,
    planEx: cfg.planEx,
    loot: { ...base.loot, folder: cfg.loot.folder },
  };
}

/** Adds a character and turns to it */
export function addChar(
  cfg: GloamConfig,
  who: { name: string; className: string; level: number },
): string {
  let n = cfg.chars.length + 1;
  while (cfg.chars.some((c) => c.id === `c${n}`)) n++;
  const id = `c${n}`;
  cfg.chars = [
    ...cfg.chars,
    {
      id,
      name: who.name.trim(),
      className: baseClass(who.className),
      data: freshFor(cfg, who.className, who.level),
    },
  ];
  switchTo(cfg, id);
  return id;
}

export function editChar(
  cfg: GloamConfig,
  id: string,
  change: Partial<Pick<SavedChar, "name" | "className">>,
) {
  const now = id === cfg.charId ? classNow(cfg) : "";
  cfg.chars = cfg.chars.map((c) => (c.id === id ? { ...c, ...change } : c));
  if (id !== cfg.charId) return;
  // another class starts with its own priorities, unless you set yours
  const next = classNow(cfg);
  const untouched = Object.entries(weightsFor(now || "Shadow")).every(
    ([k, v]) => (cfg.weights[k] ?? 0) === v,
  );
  if (next && next !== now && untouched) cfg.weights = weightsFor(next);
}

/** The one in use can't be removed */
export function removeChar(cfg: GloamConfig, id: string) {
  if (id !== cfg.charId) cfg.chars = cfg.chars.filter((c) => c.id !== id);
}

export interface Seen {
  name: string;
  className: string;
  level: number;
}
/**
 * Whose name is this in the game's log? Other players near you show up there
 * too, so a new name is never taken for yours without asking.
 */
export function whoIs(
  cfg: GloamConfig,
  name: string,
): "me" | "mine" | "stranger" | "new" {
  if (active(cfg).name === name) return "me";
  if (cfg.chars.some((c) => c.name === name)) return "mine";
  return cfg.notMine.includes(name) ? "stranger" : "new";
}
/** Until the character in use has a name, a level-up that fits it is taken for its own */
export function fitsMe(cfg: GloamConfig, seen: Seen): boolean {
  const me = active(cfg);
  if (me.name) return me.name === seen.name;
  const cls = classNow(cfg);
  return (
    !cfg.notMine.includes(seen.name) &&
    (!cls || cls === baseClass(seen.className)) &&
    (cfg.level <= 1 || (seen.level > cfg.level && seen.level <= cfg.level + 2))
  );
}

/** "+10% to [Resistances|Cold Resistance]." from the log: a campaign bonus you just took */
export function takeBonus(cfg: GloamConfig, text: string) {
  const m = /^\+?(\d+)% to .*?\b(Fire|Cold|Lightning|Chaos) Resistance/i.exec(
    text,
  );
  if (!m) return;
  const el = ELEMENTS.find((x) => x === m[2].toLowerCase())!;
  const gain = Number(m[1]);
  if (cfg.res[el] != null) cfg.res = { ...cfg.res, [el]: cfg.res[el]! + gain };
  const spot = CAMPAIGN.find(
    (c) =>
      !cfg.campaignDone.includes(c.id) &&
      c.gives.toLowerCase() === `+${gain}% ${el} resistance`,
  );
  if (spot) cfg.campaignDone = [...cfg.campaignDone, spot.id];
}
