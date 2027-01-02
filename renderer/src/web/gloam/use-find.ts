import { computed, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { useFarms } from "./use-farms";
import {
  amountOf,
  collect,
  convert,
  helpFor,
  Hit,
  prepare,
  search,
} from "./find";
import { gemHits, passiveHits, uniqueSays } from "./find-gems";
import { loadPieceData, uniqueNamed, uniqueNames } from "./pieces";
import { useLedger } from "./use-ledger";
import { useSales } from "./use-sales";
import { useTree } from "./use-tree";
import { num, useMoney } from "./useMoney";

export const useFind = createGlobalState(() => {
  const { listPriced, listExchange, dbVersion } = usePoeninja();
  const { divToEx, fmtEx, itemEx } = useMoney();
  const farms = useFarms();
  const { tabs } = useLedger();
  const { open: sales, sold } = useSales();
  /** collected only while somebody looks */
  const looking = shallowRef(false);
  const query = shallowRef("");
  const { data: tree, open, mine } = useTree();
  /** what the uniques are; null until the list is in */
  const uniques = shallowRef<Map<string, { says: string[]; fixed: boolean }>>();
  watch(looking, (on) => {
    if (!on || uniques.value) return;
    open();
    loadPieceData()
      .then(() => {
        const all = new Map<string, { says: string[]; fixed: boolean }>();
        for (const name of uniqueNames()) {
          const u = uniqueNamed(name);
          if (u) all.set(name, { says: uniqueSays(u), fixed: !u.varies });
        }
        uniques.value = all;
      })
      .catch((e) => console.warn("No list of uniques", e));
  });

  const ready = computed(() => {
    if (!looking.value) return [];
    const cfg = AppConfig().gloam;
    const traded = dbVersion.value ? listExchange() : [];
    const more = new Map(traded.map((t) => [t.name, t]));
    const prices = [
      ...traded.map((t) => ({
        ns: "ITEM",
        name: t.name,
        value: t.value,
        variant: undefined as string | undefined,
      })),
      ...(dbVersion.value ? listPriced() : []).filter(
        (p) => p.ns === "UNIQUE" || !more.has(p.name),
      ),
    ].flatMap((p) => {
      const ex = divToEx(p.value);
      return ex == null
        ? []
        : [
            {
              name: p.name,
              variant: p.variant,
              unique: p.ns === "UNIQUE",
              ex,
              change: more.get(p.name)?.change,
              volume: more.get(p.name)?.volume,
            },
          ];
    });
    return prepare(
      collect({
        cfg,
        prices,
        farms: farms.value,
        mine: [
          ...sales.value.map((s) => ({
            id: `sale:${s.key}`,
            name: s.name,
            value: `${num(s.amount)} ${s.currency}`,
            line: s.nudge.text ? `On sale. ${s.nudge.text}.` : "On sale.",
            to: { tab: "market", view: "selling" } as const,
          })),
          ...sold.value.slice(0, 500).map((s) => ({
            id: `sold:${s.key}:${s.soldAt}`,
            name: s.name,
            value: `${num(s.amount)} ${s.currency}`,
            line: `You sold it on ${new Date(s.soldAt!).toLocaleDateString([], { day: "numeric", month: "short" })}.`,
            to: { tab: "market", view: "sold" } as const,
            show: s.name,
          })),
          ...tabs.value.flatMap((t) =>
            t.list.map((r) => ({
              id: `stash:${t.id}:${r.key}`,
              name: r.name,
              value: r.total == null ? "" : fmtEx(r.total),
              line: `${num(r.count)} in your tab ${t.name}.`,
              to: { tab: "market", view: "stash" } as const,
            })),
          ),
        ],
        fmtEx,
        uniques: uniques.value,
        more: [
          ...gemHits(cfg, itemEx, fmtEx),
          ...(tree.value
            ? passiveHits(tree.value, mine.value?.nodes ?? [])
            : []),
        ],
      }),
    );
  });

  const hits = computed<Hit[]>(() => {
    const q = query.value;
    const asked = amountOf(q);
    const sum =
      asked &&
      convert(
        asked,
        ready.value,
        (n) => (n === "Exalted Orb" ? 1 : itemEx(n)),
        num,
      );
    if (sum) return [sum];
    const named = search(ready.value, q);
    const help = looking.value ? helpFor(q) : null;
    if (!help) return named;
    return help.first ? [help.hit, ...named] : [...named.slice(0, 8), help.hit];
  });

  return { query, hits, looking };
});
