import { needRes, styleOf } from "./style";
import { whyFailed } from "@/web/price-check/trade/common";
// The searches behind the gear plan. They run only when you press the button,
// one after the other, and wait whenever the trade site's limit is near.
import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig } from "@/web/Config";
import { useLeagues } from "@/web/background/Leagues";
import {
  getTradeEndpoint,
  RATE_LIMIT_RULES,
  searchesLeft,
} from "@/web/price-check/trade/common";
import {
  PricingResult,
  requestResults,
  requestTradeResultList,
} from "@/web/price-check/trade/pathofexile-trade";
import { RateLimiter } from "@/web/price-check/trade/RateLimiter";
import { RES_KEY, resOf, runeRes, scoreMods, STAT_LABELS } from "./build";
import { Element, ELEMENTS, GloamConfig } from "./config";
import { GearPlans, Piece, PLAN_SLOTS, planGear, Res } from "./gear-plan";
import { buildRequest, listingTypeOf, readListing } from "./shop";
import {
  CATEGORY,
  CHAOS_GOAL,
  cheapRolls,
  goalOf,
  Want,
  WantedStat,
} from "./suggest";
import { num, useMoney } from "./useMoney";

const levelOf = (cfg: GloamConfig) =>
  cfg.character
    ? Math.max(cfg.character.level, cfg.level)
    : cfg.level > 1
      ? cfg.level
      : 70;

function spareOf(cfg: GloamConfig) {
  const s = cfg.character?.stats ?? {};
  const out: Partial<Record<"str" | "dex" | "int", number>> = {};
  for (const [key, name] of [
    ["str", "Str"],
    ["dex", "Dex"],
    ["int", "Int"],
  ] as const) {
    if (s[name] != null && s[`Req${name}`] != null) {
      out[key] = s[name] - s[`Req${name}`];
    }
  }
  return out;
}

/** The two resistances you lack most; one you don't know counts by its priority */
function mostNeeded(cfg: GloamConfig): Element[] {
  const now = needRes(cfg);
  const need = (el: Element) => {
    const have = now[el] ?? 0;
    const gap = Math.max(0, goalOf(el) - have) / goalOf(el);
    return (cfg.weights[RES_KEY[el]] ?? 0) * gap;
  };
  const short = ELEMENTS.filter((el) => need(el) > 0).sort(
    (a, b) => need(b) - need(a),
  );
  return (short.length ? short : [...ELEMENTS]).slice(0, 2);
}

/** What to search for, one search for both rings */
export function wantsFor(cfg: GloamConfig): Want[] {
  const worn = new Map(cfg.worn.map((w) => [w.slot, w]));
  const rolls = cheapRolls(levelOf(cfg));
  const stat = (key: string, min: number): WantedStat => ({
    key,
    label: STAT_LABELS[key],
    min,
  });
  const res = (el: Element) =>
    stat(
      RES_KEY[el],
      Math.floor((el === "chaos" ? rolls.chaos : rolls.ele) * 0.8),
    );
  return PLAN_SLOTS.filter((slot) => {
    if (slot === "Right ring") return false;
    const open = (s: string) => {
      const item = worn.get(s);
      return item ? item.rarity !== "Unique" : cfg.character != null;
    };
    return open(slot) || (slot === "Left ring" && open("Right ring"));
  }).map((slot) => {
    const speed =
      slot === "Boots"
        ? (worn.get(slot)?.mods.find((m) => m.key === "moveSpeed")?.value ?? 0)
        : 0;
    return {
      slot,
      category: CATEGORY[slot],
      must:
        speed >= 10 ? [stat("moveSpeed", Math.min(30, Math.floor(speed)))] : [],
      // two useful resistances, one of them what you are shortest of
      any: mostNeeded(cfg).map(res),
      anyMin: 1,
      also: { min: 2, any: ELEMENTS.map(res) },
    };
  });
}

export function pieceOf(
  r: PricingResult,
  ex: number | null,
  link: string,
): Piece | null {
  if (ex == null || !r.priceAmount) return null;
  const read = readListing(r, true);
  if (!read) return null;
  const mods = scoreMods(read.item);
  const runes = runeRes(read.item) ?? {};
  const sockets = r.displayItem!.sockets ?? [];
  return {
    id: r.id,
    name: read.name,
    base: read.base,
    price: `${num(r.priceAmount)} ${r.priceCurrency}`,
    ex,
    seller: r.ign || r.accountName,
    listed: r.relativeDate,
    link,
    lines: read.lines,
    mods,
    res: Object.fromEntries(
      ELEMENTS.map((el) => [el, resOf(mods, el) + (runes[el] ?? 0)]),
    ),
    text: read.item.rawText,
    emptySockets: r.corrupted ? 0 : sockets.filter((s) => !s.item).length,
  };
}

/**
 * Until the site allows one more search and its listings, or `on` says to stop.
 * These long lookups leave a quarter for the items you check meanwhile.
 */
export async function room(on = () => true) {
  const roomy = () => {
    const now = searchesLeft(RATE_LIMIT_RULES.SEARCH);
    return !now || now.left > Math.floor(now.of / 4);
  };
  while (on()) {
    if (!roomy()) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      continue;
    }
    const ms = Math.max(
      RateLimiter.estimateTime(1, RATE_LIMIT_RULES.SEARCH),
      RateLimiter.estimateTime(1, RATE_LIMIT_RULES.FETCH),
    );
    if (ms <= 0) return;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(ms + 50, 1000)),
    );
  }
}

export const useGearPlan = createGlobalState(() => {
  const leagues = useLeagues();
  const { toEx, itemEx } = useMoney();
  const pieces = shallowRef<Record<string, Piece[]>>({});
  const at = shallowRef<number | null>(null);
  const step = shallowRef<{ slot: string; n: number; of: number } | null>(null);
  const error = shallowRef("");
  let run = 0;

  const cfg = computed(() => AppConfig().gloam);
  const unknown = computed(() =>
    ELEMENTS.filter((el) => cfg.value.res[el] == null),
  );
  /** saved before runes were remembered */
  const stale = computed(() =>
    cfg.value.worn.some(
      (w) => !w.runes && w.sockets && w.sockets.current > w.sockets.empty,
    ),
  );
  const plans = computed((): GearPlans | null => {
    const c = cfg.value;
    if (unknown.value.length || !c.worn.length) return null;
    return planGear({
      // what can't hurt you counts as there
      res: {
        ...c.res,
        ...(styleOf(c).ci ? { chaos: CHAOS_GOAL } : {}),
      } as Res,
      worn: c.worn,
      wholeCharacter: c.character != null,
      level: levelOf(c),
      weights: c.weights,
      budgetEx: c.planEx,
      spare: spareOf(c),
      pieces: pieces.value,
      priceOf: itemEx,
    });
  });

  async function search() {
    const league = leagues.selectedId.value;
    if (!league) {
      error.value = "The league list has not loaded. Check your connection.";
      return;
    }
    const mine = ++run;
    const c = cfg.value;
    const wants = wantsFor(c);
    const found: Record<string, Piece[]> = {};
    error.value = "";
    try {
      for (const [i, want] of wants.entries()) {
        step.value = { slot: want.slot, n: i + 1, of: wants.length };
        await room();
        if (mine !== run) return;
        const body = buildRequest(
          want,
          c.planEx,
          c.character,
          listingTypeOf(),
          c.worn,
        );
        const list = await requestTradeResultList(body, league);
        const results = list.result.length
          ? await requestResults(list.id, list.result.slice(0, 10), {
              accountName: AppConfig().accountName,
            })
          : [];
        if (mine !== run) return;
        const link = `https://${getTradeEndpoint()}/trade2/search/poe2/${encodeURIComponent(league)}/${list.id}`;
        const read = results.flatMap((r) =>
          r.gone || r.isMine
            ? []
            : (pieceOf(r, toEx(r.priceAmount, r.priceCurrency), link) ?? []),
        );
        found[want.slot] = read;
        if (want.slot === "Left ring") found["Right ring"] = read;
        pieces.value = { ...pieces.value, ...found };
        at.value = Date.now();
      }
    } catch (e) {
      if (mine === run) {
        error.value = `${whyFailed(e)} The plan uses what was found so far.`;
      }
    } finally {
      if (mine === run) step.value = null;
    }
  }
  function stop() {
    run += 1;
    step.value = null;
  }
  function reset() {
    stop();
    pieces.value = {};
    at.value = null;
    error.value = "";
  }

  return {
    plans,
    unknown,
    stale,
    pieces,
    at,
    step,
    error,
    search,
    stop,
    reset,
    searches: computed(() => wantsFor(cfg.value).length),
  };
});
