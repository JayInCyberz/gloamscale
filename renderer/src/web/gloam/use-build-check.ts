import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { compareBuild } from "./guide";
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
  const found = computed(() => {
    void tables.value;
    return compareBuild(AppConfig().gloam, priceOf);
  });
  return { found, priceOf };
});
