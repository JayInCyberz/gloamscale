import { computed, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "@/web/Config";
import { usePoeninja } from "@/web/background/Prices";
import { alertKey, check } from "./alerts";
import type { PriceAlert } from "./config";
import { useMoney } from "./useMoney";

/** how long the message stays over the game */
const SHOW_MS = 12_000;
/** prices are asked for again after half an hour at the earliest, see Prices.ts */
const LOOK_MS = 5 * 60_000;

export const useAlerts = createGlobalState(() => {
  const { dbVersion, kept, findPriceByQuery, queuePricesFetch } = usePoeninja();
  const { divToEx, rates } = useMoney();

  const alerts = computed(() => AppConfig().gloam.alerts);
  const priceEx = (a: Pick<PriceAlert, "ns" | "name" | "variant">) => {
    const { ns, name, variant } = a;
    const div =
      name === "Divine Orb"
        ? 1
        : findPriceByQuery({ ns, name, variant })?.primaryValue;
    return div ? divToEx(div) : null;
  };
  function set(next: PriceAlert[]) {
    AppConfig().gloam.alerts = next;
    saveConfig();
  }

  /** The same thing in the same direction and currency is replaced */
  const add = (a: PriceAlert) =>
    set([
      ...alerts.value.filter(
        (x) =>
          alertKey(x) !== alertKey(a) ||
          x.when !== a.when ||
          x.currency !== a.currency,
      ),
      a,
    ]);

  /** The overlay does the watching, a browser page only shows what it found */
  function watchPrices() {
    const waiting = () => alerts.value.some((a) => !a.hit);
    watch(
      [dbVersion, kept, alerts],
      () => {
        // an old price must not set one off
        if (!dbVersion.value || kept.value || !waiting()) return;
        const next = check(alerts.value, priceEx, rates(), Date.now());
        if (next !== alerts.value) set(next);
      },
      { deep: true, immediate: true },
    );
    const ask = () => {
      if (waiting()) queuePricesFetch();
    };
    setInterval(ask, LOOK_MS);
    watch(waiting, ask, { immediate: true });
  }

  // ---- the message, once for each alert that gets there
  const showing = shallowRef<PriceAlert[]>([]);
  const seen = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  watch(
    alerts,
    (list) => {
      const fresh = list.filter((a) => {
        if (!a.hit) return false;
        const key = alertKey(a) + a.when + a.currency;
        const isNew =
          seen.get(key) !== a.hit.at && Date.now() - a.hit.at < 60_000;
        seen.set(key, a.hit.at);
        return isNew;
      });
      if (!fresh.length) return;
      showing.value = [...showing.value, ...fresh].slice(-4);
      clearTimeout(timer);
      timer = setTimeout(() => {
        showing.value = [];
      }, SHOW_MS);
    },
    { deep: true, immediate: true },
  );

  return { alerts, priceEx, set, add, watchPrices, showing };
});
