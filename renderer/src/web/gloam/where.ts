// Where you are, from the zone lines the app already reads out of Client.txt:
// what kind of place it is, what there is to do, and how long your maps take.
// No Vue here, so it can be tested alone.
import type { ClientLogEvent } from "@ipc/types";
import { CAMPAIGN, type CampaignBonus } from "./campaign";
import { BREAK_MS } from "./run-log";
import { deathCost, offBand, xpShare } from "./xp";

/** public/data/gloam/zones.json, made by tools/make-zones.py */
export interface Zone {
  /** its name in the game */
  n: string;
  /** act, for campaign areas */
  a?: number;
  /** a town or hideout */
  t?: 1;
  /** its bosses */
  b?: string[];
  /** it has a waypoint */
  w?: 1;
}
export type Zones = Record<string, Zone>;

/** One map you ran; what is kept of it */
export interface MapRun {
  /** the log's own name of the map, in small letters */
  id: string;
  seed: number;
  /** when you first went in */
  at: number;
  /** time inside, without the trips to town */
  ms: number;
  area: number;
  deaths: number;
  /** whose it was; a new character is slower */
  char?: string;
  /** the mods of its waystone, as places in `mapMods`; missing when unknown */
  mods?: number[];
}
export interface Where {
  zone: string;
  area: number;
  /** when you came in */
  at: number;
  /** the map you are in, or were in last */
  run: MapRun | null;
  /** since when its clock runs; null while you are in town or away */
  since: number | null;
}
export const NOWHERE: Where = {
  zone: "",
  area: 0,
  at: 0,
  run: null,
  since: null,
};

export const isMap = (zone: string) =>
  /^map/.test(zone) &&
  // merchants, story stops and the way between maps
  !/^map(uniquemerchant|leagueportal|_hilda|voidreliquary)/.test(zone);
export const isHome = (zone: string) =>
  !isMap(zone) && /town|hideout/.test(zone);
const inCampaign = (zone: string) => /^g[1-6]_\d/.test(zone);

/** nobody stands in one place this long and still plays the map */
const AWAY_MS = 45 * 6e4;
/** the clock stops: what ran since goes to the map */
function halt(w: Where, ts: number): Where {
  if (!w.run || w.since == null) return w;
  const ran = ts - w.since;
  // the game was closed inside the map, or its clock was changed
  const ms = ran > 0 && ran < AWAY_MS ? ran : 0;
  return { ...w, run: { ...w.run, ms: w.run.ms + ms }, since: null };
}

/** `mine`: a death in the log can be someone else's in your party */
export function stepWhere(
  w: Where,
  e: ClientLogEvent,
  mine: (name: string) => boolean = () => true,
): Where {
  if (e.type === "player-death") {
    return w.run && w.since != null && mine(e.charName)
      ? { ...w, run: { ...w.run, deaths: w.run.deaths + 1 } }
      : w;
  }
  if (e.type === "afk") {
    if (e.isAfk) return halt(w, e.ts);
    return w.run && isMap(w.zone) && w.since == null
      ? { ...w, since: e.ts }
      : w;
  }
  if (e.type !== "load-zone") return w;
  const to = { zone: e.zone, area: e.areaLevel, at: e.ts };
  if (isHome(e.zone)) return { ...halt(w, e.ts), ...to };
  if (!isMap(e.zone)) {
    // a side area of the map counts as the map; the campaign doesn't
    return inCampaign(e.zone) ? { ...halt(w, e.ts), ...to } : { ...w, ...to };
  }
  const same =
    w.run?.id === e.zone &&
    w.run.seed === e.seed &&
    e.ts - w.run.at < 4 * BREAK_MS;
  if (same) return { ...w, ...to, since: w.since ?? e.ts };
  return {
    ...to,
    run: {
      id: e.zone,
      seed: e.seed,
      at: e.ts,
      ms: 0,
      area: e.areaLevel,
      deaths: 0,
    },
    since: e.ts,
  };
}

/** The runs that just ended or paused, between one state and the next */
export function ended(was: Where, w: Where): MapRun[] {
  const out: MapRun[] = [];
  // the next map began without a stop in town
  if (was.run && was.since != null && was.run.at !== w.run?.at)
    out.push(halt(was, w.at).run!);
  if (w.run && w.since == null && was.since != null) out.push(w.run);
  return out;
}
/** Every run in older lines of the log */
export function runsIn(
  events: ClientLogEvent[],
  mine?: (name: string) => boolean,
): MapRun[] {
  let w = NOWHERE;
  let list: MapRun[] = [];
  for (const e of events) {
    const next = stepWhere(w, e, mine);
    for (const r of ended(w, next)) list = keepRun(list, r);
    w = next;
  }
  return list;
}

// ------------------------------------------------------------ what to do there

export type Spot =
  | { kind: "home"; name: string; act?: number }
  | { kind: "map"; name: string; bosses: string[] }
  | { kind: "campaign"; name: string; act: number; bosses: string[] }
  | { kind: "other"; name: string; bosses: string[] };

/** "mapSpiderWoods_02" for a map the list doesn't have yet */
const guess = (zone: string) => {
  const s = zone
    .replace(/^map_?/, "")
    .replace(/[_\d]+$/, "")
    .replace(/_/g, " ")
    .trim();
  return s && s[0].toUpperCase() + s.slice(1);
};
const find = (zone: string, zones: Zones): Zone | undefined =>
  zones[zone.toLowerCase()] ??
  zones[`${zone.toLowerCase()}_`] ??
  zones[zone.toLowerCase().replace(/_+$/, "")];
/** What the game calls it, "" for a place nobody named */
export const zoneName = (zone: string, zones: Zones): string =>
  find(zone, zones)?.n ?? (/^map/i.test(zone) ? guess(zone.toLowerCase()) : "");

export function spotAt(zone: string, zones: Zones): Spot | null {
  if (!zone) return null;
  const z = find(zone, zones);
  const name = zoneName(zone, zones);
  if (isHome(zone))
    return { kind: "home", name: name || "Hideout", ...(z?.a && { act: z.a }) };
  if (!name) return null;
  const bosses = z?.b ?? [];
  if (isMap(zone)) return { kind: "map", name, bosses };
  if (z?.a && inCampaign(zone))
    return { kind: "campaign", name, act: z.a, bosses };
  return { kind: "other", name, bosses };
}

/** The sheet in bosses.ts for the fight that waits there. The names are those of
 * the game's own list of areas, version 1.0.1.2.3 */
const SHEETS: Record<string, string> = {
  mapuberboss_monolith: "ash",
  mapuberboss_divinity: "divinity",
  breachdomain_01: "xesht",
  ritualleagueboss: "king",
  mapuberboss_ritual: "bodach",
  expeditionsubarea_olrothboss: "olroth",
  mapuberboss_fallenstar: "aberration",
  mapuberboss_delirium: "tangmazu",
  abyss_pinnacle: "kulemak",
  conquerors_castle_vampire_arena: "sevira",
  mapuberboss_ironcitadel: "geonor",
  mapuberboss_ironcitadel_quest: "geonor",
  mapuberboss_coppercitadel: "jamanra",
  mapuberboss_coppercitadel_quest: "jamanra",
  mapuberboss_stonecitadel: "doryani",
  mapuberboss_stonecitadel_quest: "doryani",
  sanctum_4: "zarokh",
  g3_10: "trialmaster",
};
export const sheetFor = (zone: string): string | null =>
  SHEETS[zone.toLowerCase()] ?? null;
export const SHEET_ZONES = Object.entries(SHEETS);

/** Permanent bonuses in this area, and those you walked past before it */
export function bonusesAt(
  spot: Spot,
  done: string[],
): { here: CampaignBonus[]; behind: CampaignBonus[] } {
  const act = "act" in spot ? spot.act : undefined;
  if (!act) return { here: [], behind: [] };
  return {
    here:
      spot.kind === "campaign"
        ? CAMPAIGN.filter((c) => c.act === act && c.where === spot.name)
        : [],
    // in this act you may simply not have got there yet
    behind: CAMPAIGN.filter((c) => c.act < act && !done.includes(c.id)),
  };
}

/** What the level of the area means for your XP */
export function sayXp(level: number, area: number): string {
  if (!area) return "";
  const off = offBand(level, area);
  const share = Math.floor(xpShare(level, area) * 100);
  const costs = deathCost(area);
  const xp =
    off === 0
      ? "Full XP here"
      : off > 0
        ? `${share}% of the XP: the area is ${off} level${off === 1 ? "" : "s"} too high for you`
        : `${share}% of the XP: you have outlevelled it by ${-off}`;
  return costs ? `${xp}. A death costs ${costs * 100}% of a level.` : `${xp}.`;
}

// ------------------------------------------------------------ your maps

/** kept runs; about a month of playing every evening */
export const KEEP_RUNS = 400;
/** shorter ones were a look inside */
export const SHORT_MS = 45_000;

/** Adds a run, or what came to it since */
export function keepRun(list: MapRun[], run: MapRun): MapRun[] {
  if (run.ms < SHORT_MS && !run.deaths) return list;
  const rest = list.filter((r) => !(r.id === run.id && r.at === run.at));
  return [...rest, run].sort((a, b) => a.at - b.at).slice(-KEEP_RUNS);
}

/** the runs of the character in use */
export const runsOf = (c: { mapRuns: MapRun[]; charId: string }): MapRun[] =>
  c.mapRuns.filter((r) => !r.char || r.char === c.charId);

export interface MapRow {
  name: string;
  runs: number;
  /** the usual time: half were faster, half slower */
  ms: number;
  deaths: number;
}
const middle = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
/** Your maps, the quickest first */
export function mapRows(list: MapRun[], zones: Zones): MapRow[] {
  const by = new Map<string, MapRun[]>();
  for (const r of list) {
    const name = zoneName(r.id, zones);
    if (name) by.set(name, [...(by.get(name) ?? []), r]);
  }
  return [...by]
    .map(([name, runs]) => ({
      name,
      runs: runs.length,
      ms: middle(runs.map((r) => r.ms)),
      deaths: runs.reduce((a, r) => a + r.deaths, 0),
    }))
    .sort((a, b) => a.ms - b.ms);
}
export const usualTime = (list: MapRun[]) =>
  list.length ? middle(list.map((r) => r.ms)) : null;

/** runs of one map before it says anything about it */
export const ENOUGH = 3;
export type Call = "quick" | "slow" | "deadly" | null;
/** Rules of thumb: a fifth quicker or slower than you usually are, or a death
 * in at least every third run */
export function callOf(row: MapRow, usual: number | null): Call {
  if (row.runs < ENOUGH || !usual) return null;
  if (row.deaths >= 2 && row.deaths / row.runs >= 1 / 3) return "deadly";
  if (row.ms <= usual * 0.8) return "quick";
  return row.ms >= usual * 1.25 ? "slow" : null;
}

/** "6:05", "1:02:10" */
export function sayTime(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const m = Math.floor(s / 60);
  return m < 60
    ? `${m}:${two(s % 60)}`
    : `${Math.floor(m / 60)}:${two(m % 60)}:${two(s % 60)}`;
}
