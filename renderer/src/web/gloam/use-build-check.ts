import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { triedOn } from "./full-damage";
import type { Gain } from "./gains";
import { byGain, compareBuild } from "./guide";
import { SEEN } from "./line-gains";
import { loadPieceData } from "./pieces";
import { useMoney } from "./useMoney";

/** Your character beside the build you follow, with levels and prices known */
export const useBuildCheck = createGlobalState(() => {
  const { dbVersion, listPriced } = usePoeninja();
  const { divToEx } = useMoney();
  // the levels come from the tables; without them the steps still work
  const tables = shallowRef(false);
  loadPieceData().then(
    () => (tables.value = true),
    () => {},
  );

  /** the cheapest version of each unique */
  const uniques = computed(() => {
    const out = new Map<string, number>();
    if (!dbVersion.value) return out;
    for (const r of listPriced()) {
      if (r.ns !== "UNIQUE") continue;
      out.set(r.name, Math.min(r.value, out.get(r.name) ?? Infinity));
    }
    return out;
  });
  /** in exalted */
  const priceOf = (name: string) => {
    const div = uniques.value.get(name);
    return div ? divToEx(div) : null;
  };
  const plain = computed(() => {
    void tables.value;
    return compareBuild(AppConfig().gloam, priceOf);
  });
  /** what each of the build's pieces would do in place of yours; empty until all
   * of them are worked out, so the list changes its order only once */
  const onYou = computed(() => {
    const out = new Map<string, Gain>();
    for (const { id, piece } of plain.value?.todo ?? []) {
      if (!piece) continue;
      const cfg = AppConfig().gloam;
      const damage = triedOn(cfg, [piece]);
      const survival = triedOn(cfg, [piece], "guard");
      if (damage === undefined || survival === undefined) return new Map();
      if (Math.abs(damage ?? 0) > SEEN || Math.abs(survival ?? 0) > SEEN)
        out.set(id, { damage, survival, whole: true });
    }
    return out;
  });
  const found = computed(
    () =>
      plain.value && {
        ...plain.value,
        todo: byGain(plain.value.todo, onYou.value),
      },
  );
  return { found, onYou, priceOf };
});
