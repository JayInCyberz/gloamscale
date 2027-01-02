// The farms in the order that suits you, by today's prices. Every page that
// names a farm or its income goes by this one list.
import { computed } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { bestTier, rankFarms } from "./farms";
import { needRes } from "./style";
import { useMoney } from "./useMoney";

export const useFarms = createGlobalState(() => {
  const { toEx } = useMoney();
  const { listExchange, dbVersion } = usePoeninja();
  return computed(() => {
    const cfg = AppConfig().gloam;
    return rankFarms({
      tier: bestTier(cfg),
      res: needRes(cfg),
      budgetEx: cfg.budgetEx || 0,
      toEx,
      done: cfg.atlas.done,
      rows: dbVersion.value ? listExchange() : [],
    });
  });
});
