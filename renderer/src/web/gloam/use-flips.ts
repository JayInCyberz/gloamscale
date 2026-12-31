// The gaps in the exchange feed for your purse, shared by Flips and tonight's plan
import { computed, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { useLeagues } from "../background/Leagues";
import { usePoeninja } from "../background/Prices";
import { loadFlips } from "./flips";
import { rowsOf } from "./stake";
import { trendsOf } from "./trends";
import { useDeals } from "./use-deals";

export const useFlips = createGlobalState(() => {
  const busy = shallowRef(false);
  const error = shallowRef("");
  const flips = shallowRef<Awaited<ReturnType<typeof loadFlips>>>();
  const leagues = useLeagues();
  const { purse, recordOf, open } = useDeals();
  const { listExchange, dbVersion } = usePoeninja();
  const trends = computed(() =>
    trendsOf(dbVersion.value ? listExchange() : []),
  );
  const rows = computed(() =>
    flips.value
      ? rowsOf(
          flips.value.flips,
          purse.value,
          flips.value.each,
          (name) => trends.value.get(name) ?? null,
          recordOf("exchange"),
          new Set(open.value.map((d) => d.name)),
        )
      : [],
  );
  const fits = computed(() => rows.value.filter((r) => r.stake));

  async function refresh() {
    const league = leagues.selectedId.value;
    if (!league) {
      error.value = "No league yet. The league list has not loaded.";
      return;
    }
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    try {
      const got = await loadFlips(league);
      if (league === leagues.selectedId.value) flips.value = got;
    } catch (e) {
      error.value =
        e instanceof TypeError
          ? "Could not reach GGG's exchange feed."
          : (e as Error).message;
    } finally {
      busy.value = false;
    }
    if (league !== leagues.selectedId.value) await refresh();
  }
  /** loads them unless the newest finished hour is there already */
  function keep() {
    if (busy.value || !leagues.selectedId.value) return;
    const hour = 36e5;
    // an hour is out some minutes after it ended
    if (flips.value && Date.now() - flips.value.asOf < 1.2 * hour) return;
    refresh();
  }
  watch(leagues.selectedId, () => (flips.value = undefined));

  return { busy, error, flips, rows, fits, refresh, keep };
});
