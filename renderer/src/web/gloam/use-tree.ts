// The passive tree tab and the price window share this: your tree, the target, the plan.
import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { ELEMENTS, Lane, TreeSpec } from "./config";
import { codeFrom, PobError, readTrees } from "./pob";
import { goalOf } from "./suggest";
import {
  chain,
  classOf,
  countPoints,
  describe,
  emptyTree,
  laneOf,
  mark,
  nearRes,
  Needs,
  openTree,
  planTree,
  RawTree,
  STAT_WORDS,
  Step,
  TreeData,
} from "./tree";

/** Public codes of a popular guide, newest first. Found on poebuilds.cc on 29 Dec 2026. */
export const GUIDE = {
  name: "SiahZ, 22 Dec 2026",
  link: "https://pobb.in/1Ud7KhI4otbi",
};

export const useTree = createGlobalState(() => {
  const data = shallowRef<TreeData>();
  const failed = shallowRef(false);
  let loading: Promise<void> | undefined;
  function open() {
    loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/passive-tree.json`)
      .then(async (res) => {
        data.value = openTree((await res.json()) as RawTree);
        failed.value = false;
      })
      .catch((e: unknown) => {
        console.error(e);
        failed.value = true;
        loading = undefined;
      });
    return loading;
  }

  const cfg = computed(() => AppConfig().gloam);
  const target = computed(() => {
    const t = cfg.value.targetTree;
    return t ? (t.specs[t.pick] ?? t.specs[0] ?? null) : null;
  });
  const mine = computed(() => cfg.value.myTree?.spec ?? null);
  const needs = computed((): Needs => ({
    weights: cfg.value.weights,
    res: { ...cfg.value.res },
  }));
  const className = computed(() => {
    const spec = target.value ?? mine.value;
    return data.value && spec ? classOf(data.value, spec).name : "";
  });
  /** the two trees belong to different classes */
  const otherClass = computed(
    () =>
      target.value != null &&
      mine.value != null &&
      target.value.classId !== mine.value.classId,
  );

  const plan = computed(() =>
    data.value && target.value
      ? planTree(
          data.value,
          otherClass.value ? null : mine.value,
          target.value,
          needs.value,
          new Set(
            cfg.value
              .targetTree!.specs.slice(cfg.value.targetTree!.pick + 1)
              .flatMap((s) => s.nodes),
          ),
        )
      : null,
  );
  const near = computed(() => {
    const own = mine.value;
    if (!data.value || !own) return [];
    return nearRes(
      data.value,
      own,
      target.value,
      needs.value,
      Object.fromEntries(ELEMENTS.map((el) => [el, goalOf(el)])),
    );
  });
  const count = (spec: TreeSpec | null) =>
    data.value && spec ? countPoints(data.value, spec) : null;
  /** your points that the build has too, in the same weapon set; all of them without a build */
  const shared = computed(() => {
    const own = mine.value;
    const goal = target.value;
    if (!own || !goal) return count(own);
    return count({
      ...own,
      nodes: own.nodes.filter(
        (id) => goal.nodes.includes(id) && laneOf(goal, id) === laneOf(own, id),
      ),
      sets: Object.fromEntries(
        Object.entries(own.sets).map(([n, ids]) => [
          n,
          ids.filter((id) => laneOf(goal, id) === Number(n)),
        ]),
      ),
    });
  });
  const targetCount = computed(() => count(target.value));

  const about = (id: number) =>
    describe(
      data.value!.nodes.get(id)!,
      className.value,
      target.value ?? undefined,
    );
  const pointsOf = (n: number) => `${n} point${n === 1 ? "" : "s"}`;
  function whyOf(step: Pick<Step, "by">) {
    return Object.entries(step.by)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k]) => STAT_WORDS[k])
      .join(", ");
  }

  async function read(text: string, as: "target" | "mine", name?: string) {
    const code = await codeFrom(text, (url) => Host.proxy(url));
    const { specs, active } = await readTrees(code);
    await open();
    const c = cfg.value;
    const at = Date.now();
    if (as === "mine") c.myTree = { spec: specs[active], at };
    else {
      const link = /^https?:\/\/\S+$/.exec(text.trim())?.[0];
      c.targetTree = {
        name: name ?? link?.replace(/^https?:\/\//, "") ?? "Pasted build",
        importedAt: at,
        specs,
        pick: active,
      };
    }
    saveConfig();
  }

  function setMine(ids: number[], lane: Lane | null) {
    const like = mine.value ?? target.value;
    if (!like || otherClass.value) return;
    cfg.value.myTree = {
      spec: mark(mine.value ?? emptyTree(like), ids, lane),
      at: cfg.value.myTree?.at ?? Date.now(),
    };
    saveConfig();
  }
  function take(step: Step) {
    let spec = mine.value ?? (target.value && emptyTree(target.value));
    if (!spec || otherClass.value) return;
    const path = chain(data.value!, spec, plan.value?.steps ?? [], step);
    for (const { id, lane } of path) spec = mark(spec, [id], lane);
    cfg.value.myTree = { spec, at: cfg.value.myTree?.at ?? Date.now() };
    saveConfig();
  }

  return {
    open,
    data,
    failed,
    mine,
    target,
    className,
    otherClass,
    plan,
    near,
    shared,
    targetCount,
    about,
    pointsOf,
    whyOf,
    read,
    setMine,
    take,
    PobError,
  };
});
