// The last hours of the currency exchange, asked for once an hour at most and
// only when something on screen needs them.
import { shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { useLeagues } from "../background/Leagues";
import { COIN_HOURS } from "./coins";
import { type HourSales, loadSales } from "./reward-prices";

export const useCoins = createGlobalState(() => {
  const { selectedId } = useLeagues();
  const hours = shallowRef<HourSales[]>([]);
  const busy = shallowRef(false);
  /** the hour these are from */
  let asOf = 0;

  async function load() {
    const league = selectedId.value;
    const now = Math.floor(Date.now() / 3600e3);
    if (!league || busy.value || asOf === now) return;
    busy.value = true;
    try {
      const got = await loadSales(league, COIN_HOURS);
      if (league !== selectedId.value) return;
      hours.value = got;
      if (got.length) asOf = now;
    } catch (e) {
      console.warn("No exchange hours", e);
    } finally {
      busy.value = false;
    }
  }
  watch(selectedId, () => {
    hours.value = [];
    asOf = 0;
  });
  return { hours, busy, load, league: selectedId };
});
