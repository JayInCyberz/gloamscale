// Counts maps from the zone lines the app already reads out of Client.txt.
import type { ClientLogEvent } from "@ipc/types";
import { shallowRef } from "vue";

export interface RunLog {
  maps: number;
  deaths: number;
  start: number;
  last: number;
  seen: string;
}
/** a longer break than this starts a new session */
export const BREAK_MS = 45 * 6e4;
export const EMPTY: RunLog = {
  maps: 0,
  deaths: 0,
  start: 0,
  last: 0,
  seen: "",
};

export function stepRun(s: RunLog, e: ClientLogEvent): RunLog {
  if (e.type === "player-death") {
    return s.maps ? { ...s, deaths: s.deaths + 1, last: e.ts } : s;
  }
  if (e.type !== "load-zone" || !/^map/.test(e.zone)) return s;
  if (/hideout|town/.test(e.zone)) return s;
  const id = `${e.zone}#${e.seed}`;
  if (s.maps && e.ts - s.last < BREAK_MS) {
    // same seed = walking back into the same map
    if (id === s.seen) return { ...s, last: e.ts };
    return { ...s, maps: s.maps + 1, last: e.ts, seen: id };
  }
  return { maps: 1, deaths: 0, start: e.ts, last: e.ts, seen: id };
}

/** Finished maps an hour. The map you are in does not count yet. */
export function pace(s: RunLog) {
  const hours = (s.last - s.start) / 36e5;
  return s.maps > 1 && hours > 0 ? (s.maps - 1) / hours : null;
}

export const runs = shallowRef<RunLog>(EMPTY);
export const logRun = (e: ClientLogEvent) => {
  runs.value = stepRun(runs.value, e);
};
export const resetRuns = () => {
  runs.value = EMPTY;
};
