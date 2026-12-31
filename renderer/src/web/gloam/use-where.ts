// Where you are now, for Home, the boss sheets and your times per map
import { computed, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import type { ClientLogEvent } from "@ipc/types";
import { AppConfig, saveConfig } from "../Config";
import { readLines } from "../client-log/client-log-parser";
import { LAUNCH } from "./bosses";
import { active } from "./profiles";
import {
  bonusesAt,
  ended,
  keepRun,
  type MapRun,
  NOWHERE,
  runsIn,
  sheetFor,
  spotAt,
  stepWhere,
  type Zones,
} from "./where";

/** after this long without a new area the game is probably closed */
const OLD_MS = 3 * 36e5;

/** maps of an earlier league say little: other maps, another character */
const SINCE = LAUNCH.replaceAll("-", "/");

/** until the app knows your name, every death counts as yours */
const isMe = (name: string) => {
  const me = active(AppConfig().gloam)?.name;
  return !me || me === name;
};

const where = shallowRef(NOWHERE);
/** called for every line of the log that means something */
export const logWhere = (e: ClientLogEvent) => {
  where.value = stepWhere(where.value, e, isMe);
};

const zones = shallowRef<Zones>({});
let loading: Promise<void> | undefined;
/** the names of all areas; read once, when a page needs them */
export function useZones() {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/zones.json`)
    .then(async (res) => {
      zones.value = ((await res.json()) as { zones: Zones }).zones;
    })
    .catch((e: unknown) => {
      console.error(e);
      loading = undefined;
    });
  return zones;
}

export const useWhere = createGlobalState(() => {
  useZones();
  const cfg = computed(() => AppConfig().gloam);
  const now = shallowRef(Date.now());
  setInterval(() => (now.value = Date.now()), 1000);

  const spot = computed(() =>
    now.value - where.value.at < OLD_MS
      ? spotAt(where.value.zone, zones.value)
      : null,
  );
  const sheet = computed(() =>
    spot.value ? sheetFor(where.value.zone) : null,
  );
  const bonuses = computed(() =>
    spot.value
      ? bonusesAt(spot.value, cfg.value.campaignDone)
      : { here: [], behind: [] },
  );
  /** the map you are in or came from, with its clock */
  const run = computed(() => {
    const { run: r, since } = where.value;
    if (!r) return null;
    const ms = r.ms + (since == null ? 0 : Math.max(0, now.value - since));
    return { ...r, ms, on: since != null };
  });
  /** the runs of the character in use */
  const runs = computed(() =>
    cfg.value.mapRuns.filter((r) => !r.char || r.char === cfg.value.charId),
  );
  return { where, zones, spot, sheet, bonuses, run, runs, now };
});

function keep(runs: MapRun[]) {
  const c = AppConfig().gloam;
  let list = c.mapRuns;
  for (const r of runs) list = keepRun(list, { ...r, char: c.charId });
  if (list === c.mapRuns) return;
  c.mapRuns = list;
  saveConfig();
}
/** Only the overlay keeps your runs, or two open windows would each do it */
export function keepRuns() {
  // several lines can come at once, so each one counts at once
  watch(where, (w, was) => keep(ended(was, w)), { flush: "sync" });
}
/** Once, on a click: the maps you ran before the app kept your times.
 * Gives back how many it found */
export async function readOldRuns(): Promise<number> {
  const res = await fetch(`/status/maps?since=${encodeURIComponent(SINCE)}`);
  if (!res.ok) throw new Error(String(res.status));
  const found = runsIn(readLines((await res.json()) as string[]), isMe);
  keep(found);
  return found.length;
}
