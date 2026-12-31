// What pays to put together today, shared by Flips, the Item page and the tag
import { computed } from "vue";
import { createGlobalState } from "@vueuse/core";
import { usePoeninja } from "../background/Prices";
import { combos } from "./combine";
import { useDeals } from "./use-deals";
import { useMoney } from "./useMoney";

export const useCombos = createGlobalState(() => {
  const { listExchange, dbVersion } = usePoeninja();
  const { divToEx } = useMoney();
  const { purse } = useDeals();
  const list = computed(() => {
    const divine = divToEx(1);
    if (!divine || !dbVersion.value) return [];
    return combos(listExchange(), purse.value, divine);
  });
  /** the one this item is a part of */
  const partOf = (name: string) =>
    list.value.find((c) => c.from.some((f) => f.name === name));
  return { list, partOf };
});
