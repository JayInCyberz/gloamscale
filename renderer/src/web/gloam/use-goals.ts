import { needRes } from "./style";
import { computed } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { toListPrice } from "./build";
import { bestTier, rankFarms } from "./farms";
import { Coin, Goal, move, progress, rateOf } from "./goals";
import { useLedger } from "./use-ledger";
import { useSales } from "./use-sales";
import { useMoney } from "./useMoney";

export const useGoals = createGlobalState(() => {
  const { toEx, itemEx, rates } = useMoney();
  const { dbVersion } = usePoeninja();
  const { tabs, book, outcome, loot, now } = useLedger();
  const { open: sales } = useSales();
  const cfg = computed(() => AppConfig().gloam);

  /** what poe.ninja prices by name; gear only counts once it is sold */
  const inStash = computed(() =>
    tabs.value.reduce(
      (sum, t) =>
        sum + t.list.reduce((a, r) => a + (r.live ? (r.total ?? 0) : 0), 0),
      0,
    ),
  );
  const gearInStash = computed(() =>
    tabs.value.reduce(
      (sum, t) =>
        sum + t.list.reduce((a, r) => a + (r.live ? 0 : (r.total ?? 0)), 0),
      0,
    ),
  );
  const onSale = computed(() =>
    sales.value.reduce((a, s) => a + (toEx(s.amount, s.currency) ?? 0), 0),
  );
  const have = computed(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    const { amount, coin, stash } = cfg.value.purse;
    return (toEx(amount || 0, coin) ?? 0) + (stash ? inStash.value : 0);
  });

  const farm = computed(() => {
    const c = cfg.value;
    const [pick] = rankFarms({
      tier: bestTier(c),
      res: needRes(c),
      budgetEx: c.budgetEx || 0,
      toEx,
    }).filter((p) => !p.blockers.length && p.farm.rate);
    const ex = pick && toEx(pick.farm.rate!, "divine");
    return ex ? { name: pick.farm.name, exPerHour: ex } : null;
  });
  const rate = computed(() => {
    const { ms, net } = outcome.value;
    const { maps } = book.value.session;
    return rateOf(
      [
        ...cfg.value.paces,
        ...(ms && loot.value.ex ? [{ at: now.value, ms, net, maps }] : []),
      ],
      farm.value,
      now.value,
    );
  });

  const exOf = (g: Goal) =>
    (g.live && itemEx(g.live)) || toEx(g.amount, g.coin);
  const steps = computed(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    return progress(cfg.value.goals, have.value, exOf, rate.value);
  });
  /** what something else at this price would take if you bought it next */
  const hoursFor = (ex: number) =>
    progress(
      [{ id: "", name: "", about: "", amount: ex, coin: "exalted", at: 0 }],
      have.value,
      () => ex,
      rate.value,
    )[0];

  function add(
    g: Omit<Goal, "id" | "at" | "amount" | "coin"> & { ex: number },
  ) {
    const { ex, ...rest } = g;
    const { amount, currency } = toListPrice(ex, rates());
    addTyped({ ...rest, amount, coin: currency as Coin });
  }
  function addTyped(g: Omit<Goal, "id" | "at">) {
    const at = Date.now();
    const same = cfg.value.goals.find(
      (x) => x.name === g.name && x.about === g.about,
    );
    if (same) Object.assign(same, g, { at });
    else
      cfg.value.goals = [
        ...cfg.value.goals,
        { ...g, id: at.toString(36) + cfg.value.goals.length, at },
      ];
    saveConfig();
  }
  const has = (name: string, about = "") =>
    cfg.value.goals.some((g) => g.name === name && g.about === about);
  function drop(id: string) {
    cfg.value.goals = cfg.value.goals.filter((g) => g.id !== id);
    saveConfig();
  }
  /** the money you typed in goes down with it; the stash counts itself again */
  function bought(id: string) {
    const step = steps.value.find((s) => s.goal.id === id);
    const { purse } = cfg.value;
    const each = toEx(1, purse.coin);
    if (step?.ex && each) {
      purse.amount =
        Math.round(Math.max(0, purse.amount - step.ex / each) * 100) / 100;
    }
    drop(id);
  }
  function shift(id: string, by: 1 | -1) {
    cfg.value.goals = move(cfg.value.goals, id, by);
    saveConfig();
  }

  return {
    steps,
    have,
    inStash,
    gearInStash,
    onSale,
    rate,
    hoursFor,
    add,
    addTyped,
    has,
    drop,
    bought,
    shift,
  };
});
