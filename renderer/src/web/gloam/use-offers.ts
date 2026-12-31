// What your searches found so far, for every slot, by what a coin of it buys.
import { computed, shallowReactive } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig } from "../Config";
import { Bid, gainOf, rankBids, survivalOf } from "./gains";
import { attributesOf, meOf, addsOf } from "./full-damage";
import type { ShopResult } from "./shop";
import { suggest } from "./suggest";
import { useGearPlan } from "./use-gear-plan";
import { num, useMoney } from "./useMoney";

export interface Found {
  busy: boolean;
  error?: string;
  result?: ShopResult;
}

export const useOffers = createGlobalState(() => {
  const { toEx, itemEx, fmtEx } = useMoney();
  const { pieces } = useGearPlan();
  /** offers by step */
  const found = shallowReactive<Record<string, Found>>({});
  const cfg = computed(() => AppConfig().gloam);
  const steps = computed(() =>
    suggest(cfg.value, itemEx, attributesOf(cfg.value), addsOf(cfg.value)),
  );
  const me = computed(() => meOf(cfg.value));

  const market = computed((): Bid[] => [
    ...steps.value.flatMap((s) =>
      (found[s.id]?.result?.offers ?? []).flatMap((o) => {
        const ex = toEx(o.priceAmount, o.priceCurrency);
        return ex == null || !s.want
          ? []
          : [
              {
                id: o.id,
                slot: s.want.slot,
                name: o.name,
                price: `${num(o.priceAmount)} ${o.priceCurrency}`,
                ex,
                gain: o.brings,
                link: found[s.id].result!.link,
                about: o.mods.join(", "),
              },
            ];
      }),
    ),
    ...Object.entries(pieces.value).flatMap(([slot, list]) =>
      list.map((p) => ({
        id: p.id,
        slot,
        name: p.name,
        price: p.price,
        ex: p.ex,
        gain: gainOf(me.value, slot, p.mods, null, p.text),
        link: p.link,
        about: p.lines.join(", "),
      })),
    ),
  ]);
  const runes = computed((): Bid[] =>
    steps.value.flatMap((s) => {
      const ex = s.buy && itemEx(s.buy);
      if (!ex || !s.gains.length) return [];
      const n = s.count ?? 1;
      const survival = survivalOf(me.value, {
        res: Object.fromEntries(
          s.gains.map((g) => [g.el, (g.to - g.from) / n]),
        ),
      });
      // "rune-Boots-0"
      const slot = s.id.split("-")[1] ?? "";
      return [
        {
          id: s.id,
          slot: `${slot} rune`,
          name: s.buy!,
          price: fmtEx(ex),
          ex,
          gain: { damage: null, survival },
          about: "",
        },
      ];
    }),
  );
  const offers = computed(() => market.value.length);
  const bids = computed(() => rankBids([...market.value, ...runes.value]));

  function forget() {
    for (const id in found) delete found[id];
  }
  return { found, steps, me, offers, bids, forget };
});
