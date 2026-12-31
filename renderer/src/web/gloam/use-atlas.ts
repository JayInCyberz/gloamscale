// The atlas tree view and the home page share this: the data, your marks, the plan.
import { needRes } from "./style";
import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig } from "../Config";
import {
  Atlas,
  FARM_PLANS,
  keepLinked,
  openAtlas,
  planAtlas,
  planFor,
  RawAtlas,
  take,
  TreeId,
  untake,
} from "./atlas";
import { bestTier, FARMS, rankFarms } from "./farms";
import { useMoney } from "./useMoney";

export const useAtlas = createGlobalState(() => {
  const data = shallowRef<Atlas>();
  const failed = shallowRef(false);
  let loading: Promise<void> | undefined;
  function open() {
    loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/atlas-tree.json`)
      .then(async (res) => {
        data.value = openAtlas((await res.json()) as RawAtlas);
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
  const { toEx } = useMoney();
  /** the farm you picked, or the first one that suits you now */
  const farm = computed(() => {
    const own = FARMS.find((f) => f.id === cfg.value.atlas.farm);
    if (own) return own;
    return rankFarms({
      tier: bestTier(cfg.value),
      res: needRes(cfg.value),
      budgetEx: cfg.value.budgetEx || 0,
      toEx,
    })[0].farm;
  });
  const farmTree = computed(() => FARM_PLANS[farm.value.id].tree ?? null);
  const taken = (id: TreeId) =>
    data.value
      ? keepLinked(data.value[id], cfg.value.atlas.taken)
      : new Set<number>();
  const plan = (id: TreeId) =>
    data.value
      ? planAtlas(
          data.value[id],
          cfg.value.atlas.taken,
          planFor(farm.value.id, id),
          new Set(cfg.value.atlas.shut),
        )
      : [];

  /** what it was before each change, for Undo */
  const before = shallowRef<number[][]>([]);
  function set(next: number[]) {
    before.value = [...before.value.slice(-49), cfg.value.atlas.taken];
    cfg.value.atlas.taken = next;
    cfg.value.atlas.shut = cfg.value.atlas.shut.filter(
      (x) => !next.includes(x),
    );
  }
  function toggle(id: TreeId, node: number) {
    const tree = data.value![id];
    set(
      (taken(id).has(node) ? untake : take)(
        tree,
        [...cfg.value.atlas.taken],
        node,
      ),
    );
  }
  function undo() {
    const last = before.value.at(-1);
    if (!last) return;
    before.value = before.value.slice(0, -1);
    cfg.value.atlas.taken = last;
  }
  return {
    data,
    failed,
    open,
    farm,
    farmTree,
    taken,
    plan,
    toggle,
    undo,
    before,
  };
});
