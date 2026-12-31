// The endgame page and Home share this: where you stand, and what to do next.
import { computed } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { type AtlasStep, planAtlas, planFor } from "./atlas";
import {
  focusOn,
  isFrail,
  jobFor,
  nextMaster,
  nextStep,
  type Path,
  pathNamed,
  type Standing,
  thenOn,
} from "./endgame";
import { bestTier, comfort } from "./farms";
import { styleOf } from "./style";
import { useAtlas } from "./use-atlas";

export const useEndgame = createGlobalState(() => {
  const cfg = computed(() => AppConfig().gloam);
  const atlas = useAtlas();
  const standing = computed((): Standing => {
    const c = cfg.value;
    const { ci, hard } = styleOf(c);
    // immune to chaos, so that number says nothing
    const res = ci ? { ...c.res, chaos: null } : c.res;
    return {
      ...comfort(res),
      res,
      hard,
      tier: bestTier(c),
      done: c.atlas.done ?? [],
      farm: c.atlas.farm,
      own: c.atlas.path,
    };
  });
  const frail = computed(() => isFrail(standing.value));
  const focus = computed(() => focusOn(standing.value));
  const later = computed(() => thenOn(standing.value, focus.value.path.id));
  /** the Fortress runs beside whatever league path you follow */
  const spine = computed(() =>
    nextStep(pathNamed("fortress")!.steps, standing.value),
  );
  const job = computed(() => jobFor(standing.value));
  const unlock = computed(() => nextMaster(standing.value));

  const isDone = (id: string) => standing.value.done.includes(id);
  /** a step can only be behind you when those before it are */
  function tick(steps: Array<{ id: string }>, id: string) {
    const at = steps.findIndex((s) => s.id === id);
    const before = steps.slice(0, at + 1).map((s) => s.id);
    const after = steps.slice(at).map((s) => s.id);
    const { done } = standing.value;
    cfg.value.atlas.done = isDone(id)
      ? done.filter((x) => !after.includes(x))
      : [...new Set([...done, ...before])];
    saveConfig();
  }
  /** null leaves the pick to the app */
  function follow(path: Path | null) {
    const { atlas: a } = cfg.value;
    a.path = path?.id ?? null;
    if (path?.farm) a.farm = path.farm;
    saveConfig();
  }
  /** whose points a path goes by; the main tree suits the path you follow */
  const farmFor = (path: Path) =>
    path.farm ??
    (path.tree === "main"
      ? (cfg.value.atlas.farm ?? focus.value.path.farm)
      : undefined) ??
    atlas.farm.value.id;
  /** the next points of its own tree, or of the main one */
  function pointsOf(path: Path): AtlasStep[] {
    const { data } = atlas;
    if (!data.value || !path.tree) return [];
    const { taken, shut } = cfg.value.atlas;
    return planAtlas(
      data.value[path.tree],
      taken,
      planFor(farmFor(path), path.tree),
      new Set(shut),
    );
  }
  return {
    standing,
    frail,
    focus,
    later,
    spine,
    job,
    unlock,
    isDone,
    tick,
    follow,
    farmFor,
    pointsOf,
    atlas,
  };
});
