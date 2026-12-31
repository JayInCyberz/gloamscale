import { whyFailed } from "@/web/price-check/trade/common";
// The trade search behind the jewel advice. One press, one search.
import { computed, shallowReactive } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig } from "@/web/Config";
import { useLeagues } from "@/web/background/Leagues";
import { getTradeEndpoint } from "@/web/price-check/trade/common";
import {
  requestResults,
  requestTradeResultList,
} from "@/web/price-check/trade/pathofexile-trade";
import type { GloamConfig } from "./config";
import { pickSkill, skillsOf } from "./full-damage";
import { JewelKind, jewelKinds, jewelStats, judgeJewel, Judged } from "./gems";
import { buildRequest, listingTypeOf, readListing } from "./shop";
import { ItemCategory } from "@/parser";
import { room } from "./use-gear-plan";
import { num, useMoney } from "./useMoney";

export interface JewelOffer {
  id: string;
  name: string;
  lines: string[];
  price: string;
  ex: number;
  seller: string;
  listed: string;
  judged: Judged;
}
export interface JewelSearch {
  busy: boolean;
  error?: string;
  offers?: JewelOffer[];
  total?: number;
  /** how many wanted rolls it asked for */
  asked?: number;
  link?: string;
}

export function jewelRequest(
  kind: JewelKind,
  cfg: GloamConfig,
  min: number,
  listing: string,
) {
  const stats = jewelStats(cfg);
  const body = buildRequest(
    {
      slot: "",
      category: ItemCategory.Jewel,
      must: [],
      anyMin: 0,
      any: [],
    },
    cfg.budgetEx,
    null,
    listing,
  );
  body.query.type = kind.base;
  body.query.stats = [
    {
      type: "count",
      value: { min },
      filters: [...kind.before, ...kind.after].map((k) => ({
        id: stats[k].ref,
      })),
    },
  ] as unknown as typeof body.query.stats;
  return body;
}

export const useGems = createGlobalState(() => {
  const leagues = useLeagues();
  const { toEx } = useMoney();
  const cfg = computed(() => AppConfig().gloam);
  const cold = computed(() => {
    const skills = skillsOf(cfg.value)?.skills;
    const types = skills && pickSkill(skills, cfg.value)?.types;
    if (!types) return false;
    const all = Object.values(types).reduce((a, n) => a + n, 0);
    return (types.Cold ?? 0) > all / 4;
  });
  const kinds = computed(() => jewelKinds(cfg.value, cold.value));
  const found = shallowReactive<Record<string, JewelSearch>>({});

  async function look(kind: JewelKind) {
    if (found[kind.base]?.busy) return;
    found[kind.base] = { busy: true };
    try {
      const league = leagues.selectedId.value!;
      // four useful rolls hardly exist on a budget, one is what everyone sells
      let min = 3;
      const ask = async () => {
        await room();
        return requestTradeResultList(
          jewelRequest(kind, cfg.value, min, listingTypeOf()),
          league,
        );
      };
      let list = await ask();
      if (!list.total) {
        min = 2;
        list = await ask();
      }
      const page = list.result.slice(0, 10);
      const results = page.length
        ? await requestResults(list.id, page, {
            accountName: AppConfig().accountName,
          })
        : [];
      const offers = results.flatMap<JewelOffer>((r) => {
        const read = readListing(r);
        const ex = toEx(r.priceAmount, r.priceCurrency);
        if (!read || ex == null) return [];
        return [
          {
            id: r.id,
            name: read.name,
            lines: read.lines,
            price: `${num(r.priceAmount)} ${r.priceCurrency}`,
            ex,
            seller: r.ign || r.accountName,
            listed: r.relativeDate,
            judged: judgeJewel(read.lines, jewelStats(cfg.value)),
          },
        ];
      });
      found[kind.base] = {
        busy: false,
        total: list.total,
        asked: min,
        link: `https://${getTradeEndpoint()}/trade2/search/poe2/${encodeURIComponent(league)}/${list.id}`,
        offers: offers
          .sort((a, b) => b.judged.score - a.judged.score || a.ex - b.ex)
          .slice(0, 5),
      };
    } catch (e) {
      found[kind.base] = { busy: false, error: whyFailed(e) };
    }
  }
  return { kinds, found, look };
});
