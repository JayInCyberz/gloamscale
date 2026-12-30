import { shallowRef } from "vue";
import type { ParsedItem } from "@/parser";
import { AppConfig } from "@/web/Config";
import { usePoeninja } from "@/web/background/Prices";
import type { FitResult } from "./build";
import { adviseCraft, craftToSell, loadCraftData } from "./craft";
import { useMoney } from "./useMoney";

const ready = shallowRef(false);

export function useCraft() {
  const { itemEx } = useMoney();
  const { dbVersion } = usePoeninja();
  loadCraftData()
    .then(() => {
      ready.value = true;
    })
    .catch((e) => console.warn("No crafting data", e));

  /** call it inside a computed: follows prices and settings */
  function craftFor(item: ParsedItem, fit: FitResult, worth: number | null) {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    if (!ready.value) return null;
    return adviseCraft(item, fit, AppConfig().gloam, itemEx, worth);
  }
  function saleFor(item: ParsedItem, worth: number | null) {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    if (!ready.value) return null;
    return craftToSell(item, itemEx, worth, AppConfig().gloam.budgetEx);
  }
  return { craftFor, saleFor };
}
