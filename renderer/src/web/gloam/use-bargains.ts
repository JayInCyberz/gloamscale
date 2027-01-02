import { whyFailed, getTradeEndpoint } from "@/web/price-check/trade/common";
// The searches behind the bargain finder. They run only when you press the
// button, one after the other, and wait whenever the site's limit is near.
import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { ItemRarity, type ParsedItem } from "@/parser";
import { AppConfig } from "@/web/Config";
import { useLeagues } from "@/web/background/Leagues";
import {
  requestResults,
  requestTradeResultList,
} from "@/web/price-check/trade/pathofexile-trade";
import {
  byCall,
  type Judged,
  judge,
  type Kind,
  promise as promiseOf,
  wantOf,
} from "./bargains";
import { evaluateFit, priceFromListings, scoreMods } from "./build";
import { wearer } from "./char-sheet";
import { meOf } from "./full-damage";
import { both, Gain, gainOf } from "./gains";
import { compareWith, DAY } from "./pricer";
import { kindOf, withLesson } from "./learn";
import { itemRisks, type Level, levelOf, type Reason } from "./risk";
import { buildRequest, listingTypeOf, readListing } from "./shop";
import type { Want } from "./suggest";
import { room } from "./use-gear-plan";
import { useDeals } from "./use-deals";
import { useOffers } from "./use-offers";
import { useSales } from "./use-sales";
import { num, useMoney } from "./useMoney";

export interface Find {
  id: string;
  name: string;
  base: string;
  item: ParsedItem;
  lines: string[];
  price: string;
  ask: number;
  seller: string;
  listed: string;
  link: string;
  /** when it's for you: where it goes and what it brings */
  slot: string;
  gain: Gain | null;
  list: number | null;
  judged: Judged;
  /** hours since it was put up */
  age?: number;
  /** what can go wrong with selling it on */
  reasons: Reason[];
  level: Level;
}
/** one that is likely to go wrong comes after those that aren't */
const byRisk = (a: Find, b: Find) =>
  Number(a.level === "high") - Number(b.level === "high") || byCall(a, b);

/** looked at closely in one press */
const CLOSE = { flip: 3, wear: 3 };

export const useBargains = createGlobalState(() => {
  const leagues = useLeagues();
  const { toEx } = useMoney();
  const { steps } = useOffers();
  const { lesson } = useSales();
  const { recordOf } = useDeals();
  const cfg = computed(() => AppConfig().gloam);

  const finds = shallowRef<Find[]>([]);
  const gainFor = (item: ParsedItem, slot: string) =>
    gainOf(
      meOf(cfg.value),
      slot,
      scoreMods(item),
      evaluateFit(item, cfg.value, slot).damage,
      item.rawText,
    );
  /** the damage of the whole build comes in after the find does */
  const shown = computed(() =>
    finds.value.map((f) =>
      f.gain ? { ...f, gain: gainFor(f.item, f.slot) } : f,
    ),
  );
  const step = shallowRef("");
  const error = shallowRef("");
  /** what the last press went through */
  const did = shallowRef<{ seen: number; total: number; at: number } | null>(
    null,
  );
  let run = 0;
  /** ids of a search not looked at yet, so "look further" needs no new search */
  let rest: { key: string; id: string; ids: string[]; total: number } | null =
    null;
  /** how many of those are left */
  const left = shallowRef(0);

  const wants = computed(() =>
    steps.value.flatMap((s) => (s.want ? [s.want] : [])).slice(0, 3),
  );

  async function search(want: Want, key: string, further: boolean) {
    const league = leagues.selectedId.value!;
    if (!further || rest?.key !== key) {
      const body = buildRequest(
        want,
        cfg.value.budgetEx,
        want.slot ? wearer(cfg.value) : null,
        // one nobody can buy on the spot is often bait
        want.slot ? listingTypeOf() : "securable",
        cfg.value.worn,
      );
      const trade = body.query.filters.trade_filters!.filters;
      trade.indexed = { option: DAY };
      const list = await requestTradeResultList(body, league);
      rest = { key, id: list.id, ids: [...list.result], total: list.total };
    }
    const from = rest!;
    const page = from.ids.splice(0, 10);
    left.value = from.ids.length;
    const results = page.length
      ? await requestResults(from.id, page, {
          accountName: AppConfig().accountName,
        })
      : [];
    const link = `https://${getTradeEndpoint()}/trade2/search/poe2/${encodeURIComponent(league)}/${from.id}`;
    return {
      total: from.total,
      seen: results.length,
      list: results.flatMap((r) => {
        const read = readListing(r);
        const ask = toEx(r.priceAmount, r.priceCurrency);
        if (!read || !ask || read.item.rarity === ItemRarity.Unique) return [];
        if (read.item.category !== want.category) return [];
        const mods = scoreMods(read.item);
        const { slot } = want;
        const gain = slot ? gainFor(read.item, slot) : null;
        // for you: what a coin of it buys; to sell: what buyers want on it
        const rank = gain
          ? both(gain) / Math.max(ask, 0.5)
          : promiseOf(mods, ask);
        return [
          {
            rank,
            find: {
              id: r.id,
              name: read.name,
              base: read.base,
              item: read.item,
              lines: read.lines,
              price: `${num(r.priceAmount)} ${r.priceCurrency}`,
              ask,
              seller: r.accountName,
              listed: r.relativeDate,
              link,
              slot,
              gain,
              list: null,
              judged: { call: "unsure", profit: 0, least: 0, why: "" },
              age: r.age,
              reasons: [],
              level: "some",
            } satisfies Find,
          },
        ];
      }),
    };
  }

  /** The market price of one, going by everybody but its seller */
  async function closer(f: Find): Promise<Find> {
    const found = await compareWith(f.item, leagues.selectedId.value!, 2);
    const asks = priceFromListings(
      found.listings.flatMap((l) => {
        const ex = toEx(l.priceAmount, l.priceCurrency);
        return ex == null || l.gone || l.accountName === f.seller
          ? []
          : [
              {
                ex,
                seller: l.accountName,
                age: l.age,
                instant: l.isInstantBuyout,
                ...found.likes.get(l.id),
              },
            ];
      }),
    );
    // what your own sales say about this kind counts here too
    const info = asks && withLesson(asks, lesson(kindOf(f.item)));
    const own = recordOf("item");
    const reasons =
      info && !f.slot
        ? [
            ...itemRisks({
              ask: f.ask,
              info,
              age: f.age,
              corrupted: Boolean(f.item.isCorrupted),
              market: evaluateFit(f.item, cfg.value).market,
            }),
            ...(own ? [own] : []),
          ]
        : [];
    return {
      ...f,
      list: info?.list ?? null,
      judged: judge(f.ask, info),
      reasons,
      level: levelOf(reasons),
    };
  }

  /** `kind` null: for yourself, by what your gear needs most */
  async function look(kind: Kind | null, further = false) {
    if (!leagues.selectedId.value) {
      error.value = "The league list has not loaded. Check your connection.";
      return;
    }
    const mine = ++run;
    const list = kind ? [wantOf(kind)] : wants.value;
    error.value = "";
    did.value = null;
    const known = further ? finds.value : [];
    finds.value = known;
    let seen = 0;
    let total = 0;
    const all: Awaited<ReturnType<typeof search>>["list"] = [];
    try {
      for (const want of list) {
        step.value = kind
          ? `Looking through ${kind.name.toLowerCase()}`
          : `Looking for your ${want.slot.toLowerCase()}`;
        await room(() => mine === run);
        if (mine !== run) return;
        const got = await search(
          want,
          `${kind?.id ?? want.slot}|${cfg.value.budgetEx}|${leagues.selectedId.value}`,
          further,
        );
        if (mine !== run) return;
        seen += got.seen;
        total += got.total;
        all.push(...got.list);
      }
      const slots = new Set<string>();
      const picks = all
        .sort((a, b) => b.rank - a.rank)
        .filter(({ rank, find }) => {
          if (known.some((k) => k.id === find.id)) return false;
          if (kind) return true;
          // one a slot, and only what really helps
          if (rank <= 0 || slots.has(find.slot)) return false;
          slots.add(find.slot);
          return true;
        })
        .slice(0, kind ? CLOSE.flip : CLOSE.wear);
      for (const [i, { find }] of picks.entries()) {
        step.value = `Comparing ${i + 1} of ${picks.length}: ${find.name}`;
        await room(() => mine === run);
        if (mine !== run) return;
        const judged = await closer(find);
        if (mine !== run) return;
        finds.value = [...finds.value, judged].sort(byRisk);
      }
    } catch (e) {
      if (mine === run) {
        const why = whyFailed(e);
        error.value = finds.value.length
          ? `${why} What it found so far is below.`
          : /again/.test(why)
            ? why
            : `${why} Try again in a minute.`;
      }
    } finally {
      if (mine === run) {
        step.value = "";
        did.value = { seen, total, at: Date.now() };
      }
    }
  }
  function stop() {
    run += 1;
    step.value = "";
  }
  function reset() {
    stop();
    finds.value = [];
    did.value = null;
    error.value = "";
    left.value = 0;
  }
  return { left, reset, finds: shown, step, error, did, wants, look, stop };
});
