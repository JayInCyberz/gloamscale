import { computed } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import {
  type Deal,
  dealBooks,
  type DealKind,
  KEEP_DEALS,
  recordRisk,
} from "./deals";
import type { Purse } from "./stake";
import { useGoals } from "./use-goals";
import { useMoney } from "./useMoney";

export const useDeals = createGlobalState(() => {
  const { have } = useGoals();
  const { toEx } = useMoney();
  const cfg = computed(() => AppConfig().gloam);
  const league = () => AppConfig().leagueId ?? "";
  const deals = computed(() =>
    cfg.value.deals.filter((d) => !d.league || d.league === league()),
  );
  const open = computed(() => deals.value.filter((d) => !d.end));
  const done = computed(() =>
    deals.value.filter((d) => d.end).sort((a, b) => b.end!.at - a.end!.at),
  );
  const books = computed(() => dealBooks(deals.value));
  const purse = computed<Purse>(() => ({
    free: have.value,
    tied: books.value.tied,
    gold: cfg.value.gold,
  }));
  const recordOf = (kind: DealKind) => recordRisk(deals.value, kind);

  /** Moves the money you typed in; returns how much of it really moved */
  function pay(ex: number): number {
    const { purse } = cfg.value;
    const each = toEx(1, purse.coin);
    if (!each) return 0;
    const before = purse.amount || 0;
    purse.amount = Math.round(Math.max(0, before - ex / each) * 100) / 100;
    return (before - purse.amount) * each;
  }
  const put = (d: Deal, next: Deal) => {
    cfg.value.deals = cfg.value.deals.map((x) => (x.id === d.id ? next : x));
    saveConfig();
  };

  function buy(d: Pick<Deal, "kind" | "name" | "n" | "ex" | "hope">) {
    const at = Date.now();
    cfg.value.deals = [
      {
        ...d,
        id: `${at.toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        at,
        league: league(),
        took: pay(d.ex),
        end: null,
      },
      ...cfg.value.deals,
    ].slice(0, KEEP_DEALS);
    saveConfig();
  }
  /** you paid something else than the app thought */
  function paid(d: Deal, ex: number) {
    if (!(ex > 0)) return;
    const took = (d.took ?? 0) + (d.took ? pay(ex - d.ex) : 0);
    put(d, { ...d, ex, took });
  }
  /** money only goes back into the purse it came from: the stash counts itself */
  const share = (d: Deal) => (d.ex > 0 ? Math.min(1, (d.took ?? 0) / d.ex) : 0);
  function sold(d: Deal, ex: number) {
    if (!(ex >= 0)) return;
    pay(-ex * share(d));
    put(d, { ...d, end: { ex, at: Date.now() } });
  }
  function reopen(d: Deal) {
    if (!d.end) return;
    pay(d.end.ex * share(d));
    put(d, { ...d, end: null });
  }
  /** never happened, so an open one gives its money back */
  function forget(d: Deal) {
    if (!d.end) pay(-(d.took ?? 0));
    cfg.value.deals = cfg.value.deals.filter((x) => x.id !== d.id);
    saveConfig();
  }
  return {
    open,
    done,
    books,
    purse,
    recordOf,
    buy,
    paid,
    sold,
    reopen,
    forget,
  };
});
