// Your own prices in this league: the sheet, the tag and the loot filter ask here
import { computed } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { useLeagues } from "../background/Leagues";
import { usePoeninja } from "../background/Prices";
import {
  clearOwn,
  Coin,
  OwnEx,
  ownFor,
  OwnPrice,
  OwnTarget,
  setOwn,
} from "./own";
import type { PriceInfo } from "./build";
import { useMoney } from "./useMoney";

export const useOwn = createGlobalState(() => {
  const { selectedId } = useLeagues();
  const { dbVersion } = usePoeninja();
  const { toEx } = useMoney();
  const league = computed(() => selectedId.value ?? "");
  const all = computed(() => AppConfig().gloam.ownPrices);
  const list = computed(() =>
    all.value.filter((o) => o.league === league.value),
  );
  const inEx = computed((): OwnEx[] => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    return list.value.flatMap(({ kind, key, amount, coin }) => {
      const ex = toEx(amount, coin);
      return ex ? [{ kind, key, ex }] : [];
    });
  });

  function put(next: OwnPrice[]) {
    AppConfig().gloam.ownPrices = next;
    saveConfig();
  }
  return {
    list,
    /** in exalted, less those whose currency has no rate yet */
    inEx,
    find: (t: OwnTarget) => ownFor(all.value, t, league.value),
    /** as a price like any other, so every verdict can go by it */
    priceOf(t: OwnTarget): PriceInfo | null {
      const o = ownFor(all.value, t, league.value);
      const ex = o && toEx(o.amount, o.coin);
      if (!ex) return null;
      return {
        low: ex,
        mid: ex,
        list: ex,
        quick: ex,
        count: 0,
        source: t.kind === "drop" ? "poe.ninja" : "listings",
        trust: "good",
        skipped: 0,
        notes: [],
        own: true,
      };
    },
    set: ({ kind, key, name }: OwnTarget, amount: number, coin: Coin) =>
      put(
        setOwn(all.value, {
          kind,
          key,
          name,
          amount,
          coin,
          at: Date.now(),
          league: league.value,
        }),
      ),
    clear: (t: OwnTarget) => put(clearOwn(all.value, t, league.value)),
  };
});
