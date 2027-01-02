// The item you checked last, with its price and what to do with it.
// The tag at the cursor and the separate price window both show this.
import { whiteBase, whitePitch } from "./bases";
import {
  Pause,
  RATE_LIMIT_RULES,
  sayWait,
  searchesLeft,
  whyFailed,
} from "@/web/price-check/trade/common";
import { computed, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { ItemRarity, parseClipboard, ParsedItem } from "@/parser";
import { AppConfig, saveConfig } from "@/web/Config";
import {
  inText,
  keptUp,
  mustAsk,
  seen,
  startGear,
  stillToRead,
  takeMine,
} from "./gear-read";
import type { Place } from "@ipc/doll";
import { MainProcess } from "@/web/background/IPC";
import { useLeagues } from "@/web/background/Leagues";
import { usePoeninja } from "@/web/background/Prices";
import { getDetailsId } from "@/web/price-check/trends/getDetailsId";
import type { PricingResult } from "@/web/price-check/trade/pathofexile-trade";
import type { PriceCheckWidget } from "@/web/overlay/interfaces";
import type { PanelState } from "@ipc/panel";
import {
  evaluateFit,
  FRESH,
  JUNK,
  mainMods,
  titleOf,
  priceFromAverage,
  priceFromListings,
  PriceInfo,
  scoreMods,
  verdict,
  withEnchants,
} from "./build";
import { playOf, setSkills, styleOf } from "./style";
import { selfFound } from "./self-found";
import { useLedger } from "./use-ledger";
import { isTablet, isWaystone, readTablet } from "./maps";
import { waystoneFor } from "./my-waystone";
import { sawWaystone } from "./use-where";
import {
  DWELL_MS,
  forgetFound,
  Found,
  isWorn,
  itemKey,
  keep,
  look,
  nameIn,
  planFor,
  remembered,
  stale,
} from "./quick";
import { asBin, compareAll, presetOf, traitsOf } from "./pricer";
import { checked, forget, note, worth } from "./checked";
import {
  earlier,
  hash,
  loadHistory,
  Past,
  remember,
  saveHistory,
} from "./history";
import { reprice, rivals, tagFromNote } from "./reprice";
import { num, useMoney } from "./useMoney";
import { inOrder } from "./tree";
import { withHeadings } from "./pob";
import { craftLine } from "./craft";
import { useCraft } from "./use-craft";
import { brief, craftFirst, craftWhy } from "./sheet";
import { useSales } from "./use-sales";
import { ownTarget } from "./own";
import { useOwn } from "./use-own";
import { howLong, whenOf } from "./sales";
import { kindOf, withLesson } from "./learn";
import { useTree } from "./use-tree";
import { versus } from "./versus";
import { lacksWith, meOf, working } from "./full-damage";
import { both, type Gain, gainOf, sayGain } from "./gains";
import { shortLack } from "./lacks";
import { wearLine } from "./wear";
import { askFor, coinsOf, sayAsk } from "./coins";
import { emptySockets, isPlainJewel, jewelFit, sayJewel } from "./jewel-gains";
import { linesOf, untagged } from "./line-gains";
import { coinCall, isCoin } from "./prospero";
import { canAsk, comesInStacks } from "./askable";
import { itemOf, listedFor } from "./goals";
import { COIN, sayTrend, trendsOf } from "./trends";
import { useCoins } from "./use-coins";
import { useCombos } from "./use-combos";
import { useNeeds } from "./use-needs";
import { aOrAn } from "./words";

const LABEL = {
  BUY: "Buy",
  FLIP: "Flip",
  KEEP: "Keep",
  SELL: "List it",
  SKIP: "Skip",
  PASS: "Pass",
  CHECK: "",
};

/** a stack below this many exalted needs no advice */
const WORTH_SAYING = 3;
/** a second press on a piece you wear within this time looks it up after all */
const AGAIN_MS = 60_000;
/** and on something in your bag, to say that you wear it */
const ASK_MS = 20_000;

interface MineSaid {
  say: string;
  tone: "good" | "low" | "ask";
  /** the piece that made way */
  was?: string;
  note: string;
}

export const useLive = createGlobalState(() => {
  const saved = AppConfig().gloam;
  const fresh = withEnchants(saved.worn);
  if (fresh !== saved.worn) saved.worn = fresh;
  for (const j of [
    ...(saved.character?.jewels ?? []),
    ...(saved.readJewels ?? []),
  ])
    if (j.lines.some((l) => untagged(l) !== l)) j.lines = j.lines.map(untagged);
  const leagues = useLeagues();
  const { toEx, divToEx, fmtEx, fmtRange, listTag, rates } = useMoney();
  const {
    listExchange,
    findPriceByQuery,
    dbVersion,
    kept,
    updatedAt,
    uniquesAt,
    queuePricesFetch,
  } = usePoeninja();

  /** null before the first check and when the item can't be read */
  const item = shallowRef<ParsedItem | null>(null);
  const unreadable = shallowRef(false);
  /** the name of a well copied item that the lists lack, or "" */
  const unknown = shallowRef("");
  /** pasted on the browser page, most likely somebody else's */
  const pasted = shallowRef(false);
  const found = shallowRef<Found | null>(null);
  const busy = shallowRef(false);
  const failed = shallowRef("");
  /** the site or the app itself holds searches back until then */
  const pause = shallowRef<{ until: number; ours: boolean } | null>(null);
  const clock = shallowRef(Date.now());
  let ticking: ReturnType<typeof setInterval> | undefined;
  watch(pause, (p) => {
    clearInterval(ticking);
    if (!p) return;
    clock.value = Date.now();
    ticking = setInterval(() => (clock.value = Date.now()), 1000);
  });
  /** counts a break down, so you know when to press again */
  const error = computed({
    get: () => {
      const p = pause.value;
      if (!p) return failed.value;
      const left = p.until - clock.value;
      if (left <= 0) return "Searches are free again. Press for the price.";
      const why = p.ours
        ? `No search free for ${sayWait(left)}.`
        : `The trade site wants ${aOrAn(sayWait(left))} break.`;
      return why + failed.value;
    },
    set: (text: string) => {
      pause.value = null;
      failed.value = text;
    },
  });
  const checkMode = shallowRef(false);
  const panelOpen = shallowRef(false);
  /** prices go to the separate window alone */
  const panelOnly = computed(
    () => panelOpen.value && !AppConfig().gloam.overGame,
  );
  /** the small tag in the game, the rest on the browser page */
  const glance = computed(() => AppConfig().gloam.glance);
  const checkedAt = shallowRef(0);
  let turn = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const fit = computed(() =>
    item.value ? evaluateFit(item.value, AppConfig().gloam) : null,
  );
  const tag = computed(() => tagFromNote(item.value?.note, toEx));
  const mine = computed(
    () => tag.value != null && !pasted.value && AppConfig().gloam.tagsAreMine,
  );
  /** on your character, so there is nothing to sell or to look up */
  /** the piece of yours that is on show was crafted on since */
  const changed = shallowRef<{ slot: string; gain: Gain } | null>(null);
  const worn = computed(
    () =>
      item.value != null &&
      !mine.value &&
      isWorn(item.value, AppConfig().gloam.worn),
  );
  const known = computed(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    const query = item.value && getDetailsId(item.value);
    return query && findPriceByQuery(query);
  });
  const average = computed(() => {
    const div = known.value?.primaryValue;
    return div ? divToEx(div) : null;
  });
  const plan = computed(() =>
    item.value && fit.value
      ? planFor(
          item.value,
          fit.value,
          average.value != null,
          mine.value,
          dbVersion.value > 0,
        )
      : "none",
  );
  const others = computed(() =>
    rivals(found.value?.listings ?? [], mine.value ? tag.value : null).flatMap(
      (l) => {
        // hours since the listings were fetched
        const later = (Date.now() - found.value!.at) / 36e5;
        const all = toEx(l.priceAmount, l.priceCurrency);
        if (all == null) return [];
        // the tag is on the whole stack, and bought on the spot it goes whole
        const pile = item.value && comesInStacks(item.value) ? l.stackSize : 1;
        if ((pile ?? 1) > 1 && !l.isInstantBuyout) return [];
        const ex = all / (pile || 1);
        return [
          {
            ex,
            seller: l.accountName,
            age: l.age == null ? l.age : l.age + later,
            instant: l.isInstantBuyout,
            ...found.value?.likes?.get(l.id),
          },
        ];
      },
    ),
  );
  const sales = useSales();
  const looked = computed((): PriceInfo | null => {
    const plain =
      found.value &&
      priceFromListings(
        others.value,
        found.value.modsMatched,
        Boolean(found.value.wide),
      );
    const live = plain && withLesson(plain, sales.lesson(kindOf(item.value!)));
    const peers = found.value?.peers;
    if (live && peers) {
      live.notes.unshift(
        peers.count
          ? `${peers.count.toLocaleString("en-US")} put up in the past 24 hours ${peers.count === 1 ? "has" : "have"} its best mods as good or nearly: ${peers.of.join(", ")}.`
          : `Nobody put one up in the past 24 hours with its best mods as good or nearly: ${peers.of.join(", ")}.`,
      );
    }
    if (live && found.value?.cut) {
      live.notes.push(
        "The trade site was slow or few searches were free, so not every one went out. Refresh in a minute.",
      );
    }
    if (live && found.value?.wide) {
      live.trust = "thin";
      live.notes.unshift(
        "Nothing close was up in the past 24 hours, so this comes from a wider search.",
      );
    }
    // a market of its own: the average of everything sold is a second opinion
    if (
      live &&
      average.value != null &&
      item.value?.rarity === ItemRarity.Unique &&
      Math.abs(Math.log(live.mid / average.value)) > Math.log(3)
    ) {
      live.trust = live.trust === "good" ? "fair" : "thin";
      live.notes.push(
        `poe.ninja has it at about ${fmtEx(average.value)}, far from these listings, so look twice before you trade.`,
      );
    }
    if (live && found.value?.stale) {
      live.from = found.value.at;
      live.trust = live.trust === "good" ? "fair" : "thin";
      live.notes.push(
        `From your check ${ago(found.value.at)}, because the trade site can't be asked right now.`,
      );
    }
    if (live) return live;
    // the site can't be asked: your own last price beats none
    if (error.value && lastPrice.value) return lastPrice.value;
    // good enough until the listings are in, or when there are none
    return average.value != null &&
      (plan.value === "average" || item.value?.rarity === ItemRarity.Unique)
      ? priceFromAverage(
          average.value,
          kept.value
            ? updatedAt.value
            : item.value?.rarity === ItemRarity.Unique
              ? uniquesAt.value
              : undefined,
          known.value?.finished,
        )
      : null;
  });

  const ownPrices = useOwn();
  const own = computed(() =>
    item.value ? ownPrices.find(ownTarget(item.value, title.value)) : undefined,
  );
  /** yours wins, whatever the lookup says */
  const price = computed(
    (): PriceInfo | null =>
      (item.value && ownPrices.priceOf(ownTarget(item.value, title.value))) ||
      looked.value,
  );

  /** the price of an earlier check, if it is from the past day */
  const lastPrice = shallowRef<PriceInfo | null>(null);
  function priceFromPast(i: ParsedItem): PriceInfo | null {
    const hit = earlier(past, hash(itemKey(i)), leagues.selectedId.value);
    if (!hit || Date.now() - hit.at > FRESH * 36e5) return null;
    return {
      low: hit.ex,
      mid: hit.ex,
      list: hit.ex,
      quick: hit.ex * 0.8,
      count: 0,
      source: "listings",
      trust: "thin",
      skipped: 0,
      from: hit.at,
      notes: [
        `The price from your check ${ago(hit.at)}, because the trade site can't be asked right now.`,
      ],
    };
  }

  const title = computed(() => {
    const i = item.value;
    if (!i) return "";
    return i.info.unique || !i.info.name ? i.info.refName : i.info.name;
  });
  const count = computed(() => item.value?.stackSize?.value ?? 1);
  const big = computed(() => {
    const p = price.value;
    if (!p) return "";
    if (p.own && count.value === 1) {
      return `${num(own.value!.amount)} ${own.value!.coin}`;
    }
    if (p.source === "poe.ninja") return fmtEx(p.mid * count.value);
    const n = item.value && comesInStacks(item.value) ? count.value : 1;
    if (p.span) return fmtRange(p.span[0] * n, p.span[1] * n);
    return listTag(p.list * n);
  });
  const small = computed(() => {
    const p = price.value;
    if (p?.own) {
      const was = looked.value;
      return [
        count.value > 1 ? `Your price, ${fmtEx(p.mid)} each` : "Your price",
        was && `the app finds ${fmtEx(was.list)}`,
      ]
        .filter(Boolean)
        .join(", ");
    }
    if (p?.source === "poe.ninja") {
      return count.value > 1
        ? `${count.value} at ${fmtEx(p.mid)} each`
        : p.finished
          ? "Average of finished trades"
          : "poe.ninja average";
    }
    if (p?.span) return "Nothing as good is up, only weaker ones";
    if (p && count.value > 1 && comesInStacks(item.value!)) {
      return `${count.value} at ${fmtEx(p.list)} each, from ${p.count} seller${p.count === 1 ? "" : "s"}`;
    }
    if (p?.from) return `From your check ${ago(p.from)}`;
    if (p) {
      return p.count > 1
        ? `24 h average ${fmtEx(p.mid)}, from ${fmtEx(p.low)}, ${p.count} sellers`
        : `One seller asks ${fmtEx(p.low)}`;
    }
    if (found.value?.wide === "week") {
      return "Nobody put one like it up in the past 24 hours. Older ones are on the sheet";
    }
    if (found.value) return "Nobody put one like it up in the past 24 hours.";
    return "";
  });

  /** how far to trust the price, in a few words for the tag */
  const sure = computed(() => {
    const p = price.value;
    if (p?.own) return "your price";
    if (!p || p.source === "poe.ninja") return "";
    const word = found.value?.wide
      ? "rough, wider search"
      : { good: "sure", fair: "fairly sure", thin: "rough" }[p.trust];
    return p.count
      ? `${word}, ${p.count} seller${p.count === 1 ? "" : "s"}`
      : word;
  });

  const fullKey = computed(() => {
    const w = AppConfig<PriceCheckWidget>("price-check")!;
    if (glance.value) return w.hotkeyLocked;
    return w.hotkey ? `${w.hotkeyHold} + ${w.hotkey}` : w.hotkeyLocked;
  });

  const { craftFor } = useCraft();
  const advice = computed(() =>
    item.value && fit.value && (!tag.value || mine.value)
      ? craftFor(item.value, fit.value, price.value?.list ?? null)
      : null,
  );

  /** something you save up for is not for sale */
  const listed = computed(() => {
    const info = item.value?.info;
    return info && !worn.value && !mine.value
      ? listedFor(AppConfig().gloam.goals, [info.refName, info.name])
      : null;
  });
  const call = computed(
    (): null | {
      label: string;
      why: string;
      tone: string;
      /** for the tag, where every word counts */
      brief?: string;
    } => {
      const i = item.value;
      if (!i || !fit.value) return null;
      const style = styleOf(AppConfig().gloam);
      if (!style.ssf && mine.value && (price.value || found.value)) {
        return reprice(tag.value!, price.value, others.value, rates());
      }
      if (listed.value != null) {
        const why = listed.value || "You save up for it";
        return {
          label: "On your list",
          why: listed.value ? `${why}.` : "You save up for it.",
          brief: why,
          tone: "good",
        };
      }
      if (isWaystone(i)) {
        const w = waystoneFor(AppConfig().gloam, i);
        // one number for all its damage says more than two of the mods
        const worst = [
          ...(w.together && w.together >= 0.4
            ? [`hits ${Math.round(w.together * 100)}% harder`]
            : []),
          ...w.dangers.map((d) => d.text),
        ].slice(0, 2);
        const p = price.value;
        if (
          !style.ssf &&
          p &&
          w.tone === "low" &&
          p.list >= AppConfig().gloam.minSellEx
        ) {
          const why = `Too risky for you: ${worst.join(", ")}`;
          return {
            label: LABEL.SELL,
            why: `${why}.`,
            brief: why,
            tone: "good",
          };
        }
        return {
          label: w.title,
          why: worst.length ? `${worst.join(", ")}.` : w.why,
          tone: w.tone,
        };
      }
      // it is worth what it does for you, whatever buyers want on gear
      if (isCoin(i) && !tag.value) {
        const coin = coinCall(AppConfig().gloam, linesOf(i.rawText));
        // what you can't use or have better is for sale
        const spare = /^(No better|Not for you now)$/.test(coin.label);
        const brings = price.value?.list ?? 0;
        if (style.ssf || !spare || brings < AppConfig().gloam.minSellEx)
          return coin;
        return { ...coin, label: LABEL.SELL, tone: "good" };
      }
      if (isTablet(i) && !price.value) {
        const t = readTablet(i);
        if (style.ssf)
          return { label: "Use it yourself", why: "", tone: "good" };
        return { label: t.title, why: t.why, tone: t.tone };
      }
      // stacks and uniques with an average need no more than the number
      if (
        price.value?.source === "poe.ninja" &&
        (!glance.value || i.rarity !== ItemRarity.Unique)
      )
        return null;
      if (busy.value) return null;
      if (worn.value) {
        const why =
          price.value || found.value || style.ssf || !canSearch.value
            ? "You wear this"
            : "You wear this. Press again for a price";
        if (changed.value) {
          const { gain } = changed.value;
          const does = Math.abs(both(gain)) > 0.0005 ? sayGain(gain) : "";
          return {
            label: LABEL.KEEP,
            why: `You wear this, and it changed since the app last saw it${does ? `: about ${does}` : ""}. Everything goes by the new one now.`,
            brief: does ? `Yours, changed: ${does}` : "Yours, changed: noted",
            tone: "good",
          };
        }
        return { label: LABEL.KEEP, why: `${why}.`, brief: why, tone: "good" };
      }
      const alone = style.ssf ? selfFound(i, fit.value) : null;
      if (style.ssf && !alone) return null;
      if (alone && !craftFirst(alone.kind, advice.value)) {
        return {
          label: LABEL[alone.kind],
          why: alone.why,
          brief: alone.why,
          tone: { KEEP: "good", CHECK: "mid" }[alone.kind as string] ?? "low",
        };
      }
      // one that sells for more than you want to spend is better sold
      if (
        isPlainJewel(i) &&
        !tag.value &&
        (price.value?.list ?? 0) <= AppConfig().gloam.budgetEx
      ) {
        const sockets = useTree();
        if (!sockets.data.value) void sockets.open();
        const cfg = AppConfig().gloam;
        const jewel = jewelFit(cfg, i, emptySockets(cfg, sockets.data.value));
        if (jewel?.better || jewel?.first) {
          return {
            label: LABEL.KEEP,
            why: sayJewel(jewel),
            brief:
              jewel.guess && !jewel.better
                ? `As a jewel: about ${sayGain(jewel.gain)}`
                : jewel.first
                  ? "Helps in a free jewel socket"
                  : `Better than your ${jewel.weakest!.jewel.name}`,
            tone: "good",
          };
        }
      }
      const v = verdict(
        i,
        fit.value,
        price.value,
        tag.value?.ex ?? null,
        AppConfig().gloam.minSellEx,
        found.value != null,
      );
      const short = brief(v, fit.value, {
        thin: price.value?.trust === "thin",
        wide: Boolean(found.value?.wide),
        priced: price.value != null,
        searched: found.value != null,
        unidentified: Boolean(i.isUnidentified),
        white: whitePitch(i)?.brief,
      });
      const lack = () => {
        const short =
          fit.value!.slot && !worn.value
            ? shortLack(
                lacksWith(AppConfig().gloam, fit.value!.slot, i.rawText) ?? [],
              )
            : "";
        return short ? ` Mend this before you put it on: ${short}.` : "";
      };
      if (craftFirst(v.kind, advice.value)) {
        const why = craftWhy(advice.value);
        return {
          label: LABEL.KEEP,
          why: `${why}.${lack()}`,
          brief: why,
          tone: "good",
        };
      }
      if (v.kind === "CHECK") {
        return {
          label: "",
          why: v.why,
          brief: short,
          tone: "mid",
        };
      }
      return {
        label: LABEL[v.kind],
        why: v.kind === "KEEP" ? v.why + lack() : v.why,
        brief: short,
        tone: v.kind === "PASS" || v.kind === "SKIP" ? "low" : "good",
      };
    },
  );
  const tone = computed(() => call.value?.tone ?? "mid");

  // ---- a stack: which coin to ask for it
  const coins = useCoins();
  const { partOf } = useCombos();
  const { needOf } = useNeeds();
  /** on your What to fix list, so it is not for sale */
  const need = computed(() =>
    plan.value === "average" && item.value?.rarity !== ItemRarity.Unique
      ? needOf(item.value!.info.refName)
      : 0,
  );
  const inBulk = computed(
    () =>
      plan.value === "average" &&
      item.value?.rarity !== ItemRarity.Unique &&
      !playOf(AppConfig().gloam).ssf,
  );
  watch([item, inBulk], () => {
    if (inBulk.value) void coins.load();
  });
  const askTip = computed(() => {
    if (listed.value != null) return "";
    if (need.value)
      return count.value > need.value
        ? `Keep ${need.value}, What to fix needs ${need.value > 1 ? "them" : "it"}`
        : "Keep, What to fix needs it";
    const p = price.value;
    if (!inBulk.value || !p || p.mid * count.value < WORTH_SAYING) return "";
    const made = partOf(item.value!.info.refName);
    // worth more than the better coin, which it brings in one piece too
    if (made && made.gain >= 0.2)
      return `As ${made.to} ${Math.round(made.gain * 100)}% more`;
    const list = coinsOf(item.value!.info.refName, coins.hours.value);
    const ask = askFor(list, count.value);
    return ask?.more ? sayAsk(ask, count.value) : "";
  });

  /** what it does for you, beside the piece it would replace */
  const wear = computed(() => {
    const i = item.value;
    const f = fit.value;
    if (!i || !f?.usable || !f.wornName || !f.slot || worn.value || mine.value)
      return null;
    const cfg = AppConfig().gloam;
    const gain = gainOf(meOf(cfg), f.slot, scoreMods(i), f.damage, i.rawText);
    // the whole build is worked out a moment later: no guess that then jumps
    const soon = !gain.whole && working();
    const lack = shortLack(lacksWith(cfg, f.slot, i.rawText) ?? []);
    return wearLine(
      soon ? { damage: null, survival: null } : gain,
      f.slot,
      lack,
    );
  });

  // ---- earlier prices
  let past: Past[] = [];
  loadHistory().then((list) => {
    past = [...past, ...list.filter((l) => !past.some((p) => p.key === l.key))];
  });
  const before = shallowRef<Past["before"]>();
  watch([item, price], () => {
    const i = item.value;
    const p = price.value;
    before.value = undefined;
    if (!i || p?.source !== "listings" || p.from || p.own) return;
    const key = hash(itemKey(i));
    past = remember(past, key, p.list, Date.now(), leagues.selectedId.value);
    before.value = past[0].before;
    saveHistory(past);
    // the loot filter goes by it
    if (whiteBase(i)?.chance) {
      const { basePrices } = AppConfig().gloam;
      const had = basePrices[i.info.refName];
      basePrices[i.info.refName] = { ex: Math.round(p.list), at: Date.now() };
      if (had?.ex !== Math.round(p.list)) saveConfig();
    }
  });
  const trends = computed(() =>
    trendsOf(dbVersion.value ? listExchange() : []),
  );
  const trend = computed(() => {
    if (inBulk.value && item.value) {
      const { refName } = item.value.info;
      return COIN.has(refName) || need.value
        ? ""
        : sayTrend(trends.value.get(refName));
    }
    const b = before.value;
    const p = price.value;
    if (!b || !p) return "";
    const pct = Math.round(100 * (p.list / b.ex - 1));
    const when = new Date(b.at).toLocaleDateString([], {
      day: "numeric",
      month: "short",
    });
    return Math.abs(pct) < 5
      ? `About the same as on ${when}`
      : `${pct > 0 ? "Up" : "Down"} ${Math.abs(pct)}% since ${when}, was ${listTag(b.ex)}`;
  });

  // ---- the list of checked items
  const ledger = useLedger();
  /** where the cursor was, to tell two equal stacks apart */
  let spot: { x: number; y: number } | undefined;
  let counted = "";
  watch([item, price, call, busy], () => {
    const i = item.value;
    if (!i || busy.value || error.value) return;
    if (tag.value && !mine.value) return;
    note(
      i,
      call.value?.label || (price.value ? "Average price" : "Check"),
      call.value?.tone === "low" || worn.value ? null : price.value,
    );
    // a changed setting works the call out again; that is no new check
    const seen = `${checkedAt.value}|${price.value?.list}`;
    if (seen === counted) return;
    counted = seen;
    if (worn.value) return;
    // looking at your own listing is no find
    if (tag.value && AppConfig().gloam.ledger.countTo?.to === "loot") return;
    ledger.count(
      i,
      i.rarity === ItemRarity.Rare ? titleOf(i) : title.value,
      price.value,
      spot,
    );
  });

  // ---- your own listings
  let sawLast = "";
  watch([item, price, mine], () => {
    const i = item.value;
    const t = tag.value;
    if (!i || !t || !mine.value) return;
    const move =
      price.value?.source === "listings"
        ? reprice(t, price.value, others.value, rates())
        : null;
    // marking it down changes what your sales say, and that the price again
    const seen = `${checkedAt.value}|${price.value?.raw ?? price.value?.list}|${move?.label}`;
    if (seen === sawLast) return;
    sawLast = seen;
    sales.saw(
      {
        key: hash(itemKey(i)),
        name: count.value > 1 ? `${title.value} ×${count.value}` : titleOf(i),
        mods: mainMods(i),
        art: i.info.refName,
        amount: t.amount,
        currency: t.currency,
        ex: t.ex,
        league: leagues.selectedId.value,
        ...(price.value?.source === "listings" &&
          !price.value.from &&
          !price.value.own && {
            est: price.value.raw ?? price.value.list,
            thin: price.value.trust === "thin",
            kind: kindOf(i),
          }),
      },
      move ? { move: move.move, label: move.label } : undefined,
    );
  });

  // ---- reading and looking up
  function showText(text: string, from: "game" | "page") {
    const read = parseClipboard(withHeadings(text));
    show(read.isOk() ? read.value : null, from);
    if (read.isErr() && read.error === "item.unknown")
      unknown.value = nameIn(text);
  }
  function show(next: ParsedItem | null, from: "game" | "page" = "game") {
    unknown.value = "";
    changed.value = null;
    turn += 1;
    pasted.value = from === "page";
    checkedAt.value = Date.now();
    clearTimeout(timer);
    item.value = next;
    unreadable.value = !next;
    found.value = next && remembered(next);
    busy.value = false;
    error.value = "";
    lastPrice.value = next && priceFromPast(next);
  }

  /** `tries`: the same press goes on after the site's break, a few times */
  function search(wait = 0, tries = 0, maxAge?: number) {
    clearTimeout(timer);
    const now = item.value;
    const league = leagues.selectedId.value;
    if (!now || busy.value) return;
    if (!league) {
      error.value = leagues.isLoading.value
        ? "The league list is still loading. Press again in a moment."
        : "The trade site could not be reached for the league list. The app keeps trying.";
      return;
    }
    const at = turn;
    busy.value = true;
    error.value = "";
    timer = setTimeout(async () => {
      try {
        const result = await inTime(look(now, league, maxAge));
        if (at === turn) found.value = result;
      } catch (err) {
        if (at !== turn) return;
        const ms = err instanceof Pause ? err.ms : 0;
        const retry = ms > 0 && ms <= 120_000 && tries < 3;
        if (err instanceof Pause) {
          error.value = retry ? " Then it is looked up by itself." : "";
          pause.value = { until: Date.now() + ms, ours: err.ours };
        } else {
          error.value = whyFailed(err);
          console.warn("[Price]", err);
        }
        found.value ??= stale(now);
        if (retry) {
          setTimeout(() => {
            if (at === turn && !busy.value) search(0, tries + 1, maxAge);
          }, ms);
        }
      } finally {
        if (at === turn) busy.value = false;
      }
    }, wait);
  }

  // another league: nothing looked up before counts any more
  watch(leagues.selectedId, (id, before) => {
    if (!id || !before || id === before) return;
    forgetFound();
    checked.value = [];
    turn += 1;
    clearTimeout(timer);
    busy.value = false;
    found.value = null;
    error.value = "";
    lastPrice.value = item.value && priceFromPast(item.value);
    queuePricesFetch();
  });

  /** moved on before the search went out: don't send it */
  function cancel() {
    if (panelOpen.value) return;
    clearTimeout(timer);
    if (busy.value && !found.value) {
      turn += 1;
      busy.value = false;
    }
  }

  const canSearch = computed(() => item.value != null && canAsk(item.value));
  /** nothing was looked up for it, and the same key does that on a second press */
  const askAgain = computed(
    () =>
      canSearch.value &&
      !pasted.value &&
      !price.value &&
      !found.value &&
      !busy.value &&
      !error.value &&
      !worn.value &&
      plan.value === "none" &&
      !playOf(AppConfig().gloam).ssf,
  );

  /** plain junk doesn't use up the trade site's search limit */
  const worthALook = computed(
    () =>
      (item.value?.rarity === ItemRarity.Rare ||
        item.value?.rarity === ItemRarity.Magic) &&
      fit.value!.market >= JUNK,
  );

  /** the key for what is yours was pressed on it: what became of that */
  const gear = shallowRef<MineSaid | null>(null);
  /** a second press on the same thing says that it is yours */
  let asked = { key: "", at: 0 };
  function readMine(place: Place) {
    const cfg = AppConfig().gloam;
    const one = item.value;
    // unreadable: the tag says so itself
    const name = one?.info.refName ?? (unknown.value || "An item");
    if (one && mustAsk(one, place)) {
      const key = itemKey(one);
      if (asked.key !== key || Date.now() - asked.at > ASK_MS) {
        asked = { key, at: Date.now() };
        gear.value = {
          say: "Do you wear this one?",
          tone: "ask",
          note: `Then press ${cfg.sheetKey} on it once more. What you wear is read in at once, at the top of your inventory.`,
        };
        return;
      }
      asked.at = 0;
    }
    const took = one
      ? takeMine(one, cfg, place)
      : {
          kind: "pieces" as const,
          ok: false,
          say: "It can't be read",
          now: {},
        };
    Object.assign(cfg, took.now);
    if (took.now.readBelt && cfg.character)
      cfg.character.belt = took.now.readBelt;
    if ("skills" in took && took.skills) setSkills(cfg, took.skills);
    cfg.gearSeen = seen(
      cfg.gearSeen,
      took.kind,
      name,
      took,
      cfg.gearRead ?? startGear(cfg.charId, cfg.worn),
    );
    // you wear what you saved up for; the purse stays as you typed it
    const done = cfg.goals.filter(
      (g) => took.ok && one?.rarity === ItemRarity.Unique && itemOf(g) === name,
    );
    if (done.length) cfg.goals = cfg.goals.filter((g) => !done.includes(g));
    const left = stillToRead(cfg.worn);
    const next = left.length
      ? `Still to read: ${inText(left, 3)}`
      : (cfg.gearRead?.changed ?? 0) > (cfg.sheet?.at ?? Infinity)
        ? `Now ${cfg.sheetKey} on your character panel, for the new resistances.`
        : "Every slot is read in";
    gear.value = {
      say: took.say,
      tone: took.ok ? "good" : "low",
      was: "was" in took ? took.was : undefined,
      note: done.length ? `It is off your list now. ${next}` : next,
    };
    // the tag is on the screen, and the page shows it now
    saveConfig({ now: true });
  }

  /** crafted on a piece you wear: what the app knows of it goes along */
  function keepUp() {
    const cfg = AppConfig().gloam;
    const next = item.value && keptUp(item.value, cfg);
    if (!next) return;
    cfg.worn = next.worn;
    cfg.res = next.res;
    saveConfig();
    changed.value = next;
  }

  MainProcess.onEvent("MAIN->CLIENT::item-text", (e) => {
    if (e.target !== "gloam-quick" && e.target !== "price-check") return;
    spot = e.position;
    const last = item.value && itemKey(item.value);
    const lastAt = checkedAt.value;
    showText(e.clipboard, "game");
    queuePricesFetch();
    gear.value = null;
    if (e.mine) {
      readMine(e.mine);
      return;
    }
    keepUp();
    if (item.value && isWaystone(item.value)) sawWaystone(item.value);
    if (!item.value || found.value) return;
    // the full price check has its own search, unless only the window is in use
    // someone reads the listings on the other screen, so fetch them there too
    const reads = average.value == null && canSearch.value;
    // self-found: there is nothing to look up
    if (playOf(AppConfig().gloam).ssf) return;
    const again =
      last === itemKey(item.value) && Date.now() - lastAt < AGAIN_MS;
    if (worn.value) {
      if (again && canSearch.value) search(DWELL_MS);
      return;
    }
    const wanted =
      e.target === "gloam-quick"
        ? plan.value === "search" ||
          (again && askAgain.value) ||
          (glance.value && panelOpen.value && reads && worthALook.value)
        : panelOnly.value && !glance.value && !e.focusOverlay && reads;
    if (wanted) search(DWELL_MS);
  });

  /** listings the full price check fetched */
  function setListings(
    of: ParsedItem,
    listings: PricingResult[],
    modsMatched: number | null,
  ) {
    if (!item.value || !listings.length) return;
    if (itemKey(of) !== itemKey(item.value)) return;
    const league = leagues.selectedId.value ?? "";
    const preset = presetOf(of, league);
    const traits = traitsOf(of, preset.stats);
    const result = {
      listings,
      modsMatched,
      at: Date.now(),
      likes: asBin(compareAll(of, preset, traits, listings)),
    };
    keep(of, result);
    clearTimeout(timer);
    busy.value = false;
    found.value = result;
  }

  // ---- the separate window
  const tree = useTree();
  watch(
    () => panelOpen.value && tree.target.value != null,
    (wanted) => {
      if (wanted) tree.open();
    },
    { immediate: true },
  );
  const nextPoints = computed(() =>
    [false, true].flatMap((asc) =>
      inOrder(
        (tree.plan.value?.steps ?? []).filter(
          (s) => (s.lane === "asc") === asc,
        ),
      ).slice(0, asc ? 1 : 3),
    ),
  );
  MainProcess.onEvent("MAIN->CLIENT::check-mode", (e) => {
    checkMode.value = e.on;
  });
  MainProcess.onEvent("MAIN->CLIENT::panel-open", (e) => {
    panelOpen.value = e.open;
  });
  MainProcess.onEvent("MAIN->CLIENT::panel-act", (act) => {
    switch (act.do) {
      case "search":
        // you want it newer than what is on the sheet
        search(0, 0, found.value ? 120 : undefined);
        break;
      case "paste": {
        spot = undefined;
        showText(act.text, "page");
        queuePricesFetch();
        if (
          !found.value &&
          average.value == null &&
          canSearch.value &&
          // currency would only be waiting for the averages
          (dbVersion.value > 0 || Boolean(item.value?.rarity)) &&
          !worn.value &&
          !playOf(AppConfig().gloam).ssf
        )
          search();
        break;
      }
      case "pick": {
        const hit = checked.value.find((c) => c.key === act.key);
        if (hit) show(hit.item);
        break;
      }
      case "took": {
        const step = nextPoints.value.find((n) => String(n.goal) === act.key);
        if (step) tree.take(step);
        break;
      }
      case "sold":
        sales.markSold(act.key);
        break;
      case "forget":
        forget(act.key);
        break;
      case "clear":
        checked.value = [];
        break;
      case "mine":
        AppConfig().gloam.tagsAreMine = act.on;
        saveConfig();
        break;
      case "over-game":
        AppConfig().gloam.overGame = act.on;
        saveConfig();
    }
  });

  /** said on the tag before you run out, not after */
  const fewLeft = computed(() => {
    const now = searchesLeft(RATE_LIMIT_RULES.SEARCH);
    return now && now.left <= Math.min(5, now.of / 3) ? now.left : null;
  });

  const craft = computed(() =>
    advice.value ? craftLine(advice.value, fmtEx) : "",
  );

  /** yours beside the nearest listings, for the sheet */
  const compared = computed(() =>
    panelOpen.value && item.value && found.value
      ? versus(
          item.value,
          rivals(found.value.listings, mine.value ? tag.value : null),
          found.value.likes,
          found.value.wide,
          toEx,
          fmtEx,
        )
      : null,
  );

  const state = computed((): PanelState | null => {
    if (!panelOpen.value) return null;
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    const i = item.value;
    const p = price.value;
    const r = rates();
    const shown = found.value?.listings.filter((l) => !l.gone) ?? [];
    const theirs = new Set(rivals(shown, mine.value ? tag.value : null));
    return {
      item: i && {
        text: i.rawText,
        icon: AppConfig().gloam.art ? (i.info.icon ?? "") : "",
        rarity: i.rarity ?? "",
        category: i.category ?? "",
        name: title.value,
        base: i.info.refName === title.value ? "" : i.info.refName,
        stats: scoreMods(i).map((m) => ({
          text: m.text,
          tier: m.tier ?? null,
          strong: m.demand * m.quality >= 2.5,
        })),
        res: fit.value?.usable
          ? fit.value.res.map(({ el, gain, after }) => ({ el, gain, after }))
          : [],
      },
      theme: AppConfig().gloam.theme,
      unreadable: unreadable.value,
      unknown: unknown.value,
      pasted: pasted.value,
      at: checkedAt.value,
      readIn: gear.value != null,
      deal: p && {
        list: p.list,
        quick: p.quick,
        low: p.low,
        mid: p.mid,
        count: p.count,
        trust: p.trust,
        listed: p.source === "listings",
        notes: p.notes,
        own: p.own,
        span: p.span,
        slope: p.slope,
        raw: p.raw,
        lesson: p.lesson,
      },
      basis: found.value?.basis ?? [],
      total24: found.value?.total ?? null,
      versus: compared.value,
      tone: tone.value,
      label: call.value?.label ?? "",
      why: call.value?.why ?? "",
      price: big.value,
      range: small.value,
      quick:
        p?.source === "listings" && !p.own
          ? `Quick sale ${listTag(p.quick)}`
          : "",
      trend: trend.value,
      craft: craft.value,
      busy: busy.value,
      error: error.value,
      canSearch: canSearch.value,
      rows: shown
        .map((l) => ({ l, ex: toEx(l.priceAmount, l.priceCurrency) }))
        .sort((a, b) => (a.ex ?? Infinity) - (b.ex ?? Infinity))
        .slice(0, 20)
        .map(({ l, ex }) => {
          const own = `${num(l.priceAmount)} ${l.priceCurrency}`;
          const same = ex == null ? "" : fmtEx(ex);
          const said = own.replace("exalted", "ex").replace("divine", "div");
          return {
            price: own,
            same: same === said ? "" : same,
            age: l.relativeDate,
            seller: l.accountName,
            mine: !theirs.has(l),
            like: found.value?.likes?.get(l.id)?.like ?? null,
            better: Boolean(found.value?.likes?.get(l.id)?.asGood),
            old: (l.age ?? 0) > FRESH,
          };
        }),
      lookedUpAt: found.value?.at ?? null,
      checked: checked.value.slice(0, 60).map((c) => ({
        key: c.key,
        name: c.count > 1 ? `${c.name} ×${c.count}` : c.name,
        mods: c.mods.join(", "),
        call: c.call,
        price: c.ex == null ? "" : c.listed ? listTag(c.ex) : fmtEx(c.ex),
        current: i != null && c.key === itemKey(i),
      })),
      selling: sales.open.value.slice(0, 40).map((s) => ({
        key: s.key,
        name: s.name,
        mods: s.mods?.join(", ") ?? "",
        bare: Boolean(s.bare),
        since: whenOf(s.at),
        price: `${num(s.amount)} ${s.currency}`,
        age: howLong(sales.now.value - s.pricedAt),
        advice: s.nudge.text,
        act: s.nudge.act,
      })),
      total: worth.value.count
        ? `${worth.value.count} to sell, about ${fmtEx(worth.value.ex)} together`
        : "",
      rates:
        r.chaos && r.divine
          ? `1 div = ${num(r.divine / r.chaos)} chaos = ${num(r.divine)} ex`
          : "",
      next: nextPoints.value.map((n) => ({
        key: String(n.goal),
        name: tree.about(n.goal).name,
        points: [
          n.lane === "asc"
            ? "Ascendancy"
            : n.lane
              ? `Set ${"I".repeat(n.lane)}`
              : "",
          tree.pointsOf(n.cost),
        ]
          .filter(Boolean)
          .join(", "),
        about: tree.about(n.goal).stats,
      })),
      mine: AppConfig().gloam.tagsAreMine,
      overGame: AppConfig().gloam.overGame,
      checkMode: checkMode.value,
    };
  });
  watch(state, (s) => {
    if (s) {
      MainProcess.sendEvent({ name: "CLIENT->MAIN::panel-state", payload: s });
    }
  });

  return {
    item,
    unreadable,
    unknown,
    found,
    busy,
    error,
    fewLeft,
    fit,
    mine,
    call,
    tone,
    title,
    big,
    small,
    sure,
    trend,
    wear,
    gear,
    askTip,
    askAgain,
    fullKey,
    checkMode,
    glance,
    panelOpen,
    panelOnly,
    cancel,
    setListings,
  };
});

const ago = (at: number) => {
  const min = Math.round((Date.now() - at) / 6e4);
  return min < 1
    ? "a moment ago"
    : min < 90
      ? `${min} min ago`
      : `${Math.round(min / 60)} h ago`;
};

/** A request that hangs must not keep the tag waiting */
const inTime = <T>(work: Promise<T>) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("No answer")), 25_000);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });

export const openBrowser = async () =>
  await fetch("/status/browser", {
    method: "POST",
    headers: { "x-gloamscale": "1" },
  });
export const openPanel = () =>
  MainProcess.sendEvent({
    name: "CLIENT->MAIN::panel-open",
    payload: { open: true },
  });
