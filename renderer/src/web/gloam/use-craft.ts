import { shallowRef } from "vue";
import type { ParsedItem } from "@/parser";
import { AppConfig } from "@/web/Config";
import { usePoeninja } from "@/web/background/Prices";
import type { FitResult } from "./build";
import {
  adviseCraft,
  basesOf,
  craftToSell,
  fromScratch,
  kindOf,
  loadCraftData,
} from "./craft";
import { useMoney } from "./useMoney";

const ready = shallowRef(false);

// The tag, the card and the sheet ask the same thing. Playing it all out takes
// a moment, so it is done once.
const done = new Map<string, unknown>();
function once<T>(key: string, work: () => T): T {
  if (!done.has(key)) {
    if (done.size >= 12) done.delete(done.keys().next().value!);
    done.set(key, work());
  }
  return done.get(key) as T;
}

export function useCraft() {
  const { itemEx } = useMoney();
  const { dbVersion } = usePoeninja();
  loadCraftData()
    .then(() => {
      ready.value = true;
    })
    .catch((e) => console.warn("No crafting data", e));

  /** everything the answer rests on; reading it also makes a computed follow it */
  const about = (...more: unknown[]) => {
    const { weights, useCaps, res, worn, budgetEx } = AppConfig().gloam;
    return JSON.stringify([
      dbVersion.value,
      itemEx("Greater Exalted Orb"),
      weights,
      useCaps,
      res,
      worn,
      budgetEx,
      ...more,
    ]);
  };

  /** call these inside a computed: they follow prices and settings */
  function craftFor(item: ParsedItem, fit: FitResult, worth: number | null) {
    if (!ready.value) return null;
    return once(about("me", item.rawText, worth), () =>
      adviseCraft(item, fit, AppConfig().gloam, itemEx, worth),
    );
  }
  function saleFor(item: ParsedItem, worth: number | null, slope?: number) {
    if (!ready.value) return null;
    return once(about("sell", item.rawText, worth, slope), () =>
      craftToSell(item, itemEx, worth, AppConfig().gloam.budgetEx, slope),
    );
  }
  function scratchFor(
    base: string,
    itemClass: string,
    itemLevel: number,
    slot: string,
    basePrice: number,
  ) {
    if (!ready.value) return null;
    return once(about("new", base, itemLevel, slot, basePrice), () =>
      fromScratch(
        base,
        itemClass,
        itemLevel,
        slot,
        AppConfig().gloam,
        itemEx,
        basePrice,
      ),
    );
  }
  return {
    ready,
    craftFor,
    saleFor,
    scratchFor,
    bases: (kind: string) => (ready.value ? basesOf(kind) : []),
    kind: (base: string) => (ready.value ? kindOf(base) : null),
  };
}
