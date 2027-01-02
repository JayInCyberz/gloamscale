import { shallowRef, watch, readonly, computed } from "vue";
import { createGlobalState } from "@vueuse/core";
import { Host } from "@/web/background/IPC";
import { useLeagues } from "./Leagues";
import { AppConfig } from "../Config";
import { PriceCheckWidget } from "../overlay/widgets";
import { currencyArt } from "../ui/art";
import {
  exchangePrices,
  ExchangePrice,
  HOUR_OLD_MS,
  sayLines,
} from "./exchange-prices";
import { exchangeNames } from "../gloam/flips";
import { keepPrices, keptPrices } from "./kept-prices";
import { DropEntry, ITEM_BY_REF } from "@/assets/data";

export type NinjaSchema = NinjaSchemaV1;
type NinjaSchemaV1 = {
  schemaVersion: 1;
  map: Array<{
    ns: "ITEM" | "GEM" | "UNIQUE";
    cx: boolean;
    url: string;
    type: string;
  }>;
};

interface NinjaDenseExchangeInfo {
  name: string;
  variant?: string;
  primaryValue: number;
  detailsId: string;
  id: string;
  volumePrimaryValue: number;
  maxVolumeCurrency: string;
  maxVolumeRate: number;
  sparkline: {
    totalChange: number;
    data: Array<number | null>;
  };
}

interface NinjaDenseStashInfo {
  name: string;
  variant?: string;
  primaryValue: number;
  detailsId: string;
  sparkline: {
    totalChange: number;
    data: Array<number | null>;
  };
}

interface NinjaXchgRates {
  rates: Record<string, number>;
  primary: string;
  secondary: string;
}

type PriceDatabase = Array<{
  // My namespace for searching
  ns: string;
  // If db is from the currency exchange (cx)
  cx: boolean;
  // base url on ninja
  url: string;
  // json blob data
  lines: string;
}>;
const RETRY_INTERVAL_MS = 4 * 60 * 1000;
const UPDATE_INTERVAL_MS = 31 * 60 * 1000;
const INTEREST_SPAN_MS = 20 * 60 * 1000;
/** after a failed download, before a price check asks for another */
const FAILED_WAIT_MS = 20 * 1000;
/** prices this old give way to those of the exchange's own record */
const STALE_MS = 3 * 60 * 60 * 1000;

interface DbQuery {
  ns: string;
  name: string;
  variant?: string;
}

export interface CurrencyValue {
  min: number;
  max: number;
  currency: "chaos" | "exalted" | "div";
}

export interface CoreCurrency {
  id: "exalted" | "chaos" | "div";
  abbrev: string;
  ref: string;
  text: string;
  icon: string;
}

function getAvailableCoreCurrencies(): CoreCurrency[] {
  return [
    {
      id: "exalted",
      abbrev: "ex",
      ref: "Exalted Orb",
      text: "Exalted Orb",
      icon: currencyArt("Exalted Orb"),
    },
    {
      id: "chaos",
      abbrev: "c",
      ref: "Chaos Orb",
      text: "Chaos Orb",
      icon: currencyArt("Chaos Orb"),
    },
  ];
}
export const DivCurrency: CoreCurrency = {
  id: "div",
  abbrev: "div",
  ref: "Divine Orb",
  text: "Divine Orb",
  // filled in late, the item list is not loaded yet
  get icon() {
    return currencyArt("Divine Orb");
  },
};

export interface ExchangeRow {
  name: string;
  value: number;
  volume: number;
  change: number;
  points: Array<number | null>;
  /** the value is what it brings in chaos, more than its average */
  inChaos?: boolean;
}

export interface PricedRow {
  ns: "ITEM" | "UNIQUE";
  name: string;
  variant?: string;
  value: number;
}

export const usePoeninja = createGlobalState(() => {
  const leagues = useLeagues();

  // TODO: move out of here
  const ITEM_DROP = shallowRef<DropEntry[]>([]);

  const availableCoreCurrencies = shallowRef<CoreCurrency[]>([]);
  const selectedCoreCurrencyId = computed<"exalted" | "chaos">({
    get() {
      return availableCoreCurrencies.value.length
        ? AppConfig<PriceCheckWidget>("price-check")!.coreCurrency
        : "exalted";
    },
    set(id) {
      AppConfig<PriceCheckWidget>("price-check")!.coreCurrency = id;
    },
  });

  const selectedCoreCurrency = computed(() => {
    const { coreCurrency } = AppConfig<PriceCheckWidget>("price-check")!;
    if (!availableCoreCurrencies.value || !coreCurrency) return undefined;
    const listed = availableCoreCurrencies.value.find(
      (currency) => currency.id === coreCurrency,
    );
    return listed;
  });

  /**
   * core/div
   */
  const xchgRate = shallowRef<number | undefined>(undefined);
  /** chaos in one divine */
  const chaosRate = shallowRef<number | undefined>(undefined);
  /**
   * Current core currency
   */
  const xchgRateCurrency = shallowRef<"chaos" | "exalted" | undefined>(
    undefined,
  );

  const isLoading = shallowRef(false);
  let PRICES_DB: PriceDatabase = [];
  /** goes up whenever new prices are in */
  const dbVersion = shallowRef(0);
  let lastUpdateTime = 0;
  /** when the prices in use were fetched, 0 before the first */
  const updatedAt = shallowRef(0);
  /** the prices in use are from an earlier time and nothing newer came yet */
  const kept = shallowRef(false);
  /** the server is down, so currency goes by the exchange's own record */
  const fromExchange = shallowRef(false);
  /** when the prices of uniques were fetched, if that is another time */
  const uniquesAt = shallowRef<number>();
  let loadedFor = "";
  let downloadController: AbortController | undefined;
  let lastInterestTime = 0;
  let failedAt = 0;

  let priceCache = new Map<string, CurrencyValue>();

  /** Puts a set of prices to use; throws when it holds none */
  function take(schemaText: string, jsonBlob: string, at: number) {
    const ninjaSchema: NinjaSchema = JSON.parse(schemaText);

    const ninjaXchg = parseXchg(jsonBlob);

    const tables = splitJsonBlob(jsonBlob, ninjaSchema);
    if (!tables.length) throw new Error("The price feed came back empty");
    use([...tables, ...missing(tables)], ninjaXchg.rates, at);
    fromExchange.value = false;
    uniquesAt.value = undefined;
  }

  function use(
    tables: PriceDatabase,
    divineRates: Record<string, number>,
    at: number,
  ) {
    PRICES_DB = tables;

    // TODO: update to search for requested currency instead of divine
    const preferred = selectedCoreCurrency.value;
    chaosRate.value = divineRates?.chaos;

    if (divineRates && Object.values(divineRates).some((v) => v >= 10)) {
      if (
        preferred &&
        preferred.id !== "div" &&
        divineRates[preferred.id] >= 5
      ) {
        xchgRate.value = divineRates[preferred.id];
        xchgRateCurrency.value = preferred.id;
      } else {
        xchgRate.value = divineRates.exalted;
        xchgRateCurrency.value = "exalted";
      }
    }

    dbVersion.value += 1;
    // Clear cache
    priceCache = new Map<string, CurrencyValue>();
    updatedAt.value = at;
  }

  /** Support gems trade on the exchange too and are looked up as gems */
  function tablesOf(rows: ExchangePrice[]): PriceDatabase {
    const isGem = (r: ExchangePrice) => !!ITEM_BY_REF("GEM", r.name)?.length;
    return [
      { ns: "ITEM", lines: sayLines(rows.filter((r) => !isGem(r))) },
      { ns: "GEM", lines: sayLines(rows.filter(isGem)) },
    ].map((t) => ({ ...t, cx: true, url: "currency" }));
  }

  /** what the server's list lacks but the exchange trades */
  let gaps: ExchangePrice[] = [];
  let gapsFor = 0;
  const filled = new WeakSet<object>();
  function missing(tables: PriceDatabase): PriceDatabase {
    const rows = gaps.filter(
      ({ name }) =>
        !tables.some((t) => t.lines.includes(`"name":${JSON.stringify(name)}`)),
    );
    const more = rows.length ? tablesOf(rows) : [];
    more.forEach((t) => filled.add(t));
    return more;
  }
  /** Something had no price: the exchange's record may know it */
  async function fillGaps({ name, variant }: DbQuery) {
    const at = updatedAt.value;
    const league = loadedFor;
    if (variant || !at || fromExchange.value || gapsFor === at) return;
    try {
      if (!Object.values(await exchangeNames()).includes(name)) return;
      if (gapsFor === at) return;
      gapsFor = at;
      const got = await exchangePrices(league);
      if (!got || loadedFor !== league || fromExchange.value) return;
      // a sale or two can be anyone's slip
      gaps = got.rows.filter((r) => r.units >= 5);
      const own = PRICES_DB.filter((t) => !filled.has(t));
      const more = missing(own);
      if (!more.length) return;
      PRICES_DB = [...own, ...more];
      priceCache = new Map<string, CurrencyValue>();
      dbVersion.value += 1;
    } catch (e) {
      console.warn("No prices for what the list lacks", e);
    }
  }

  let triedExchange = 0;
  /** After a download that failed: no prices, or old ones, become newer ones */
  async function takeExchange(league: string, signal: AbortSignal) {
    const age = Date.now() - updatedAt.value;
    if (PRICES_DB.length) {
      if (age < (fromExchange.value ? HOUR_OLD_MS : STALE_MS)) return;
      if (Date.now() - triedExchange < RETRY_INTERVAL_MS) return;
    }
    triedExchange = Date.now();
    try {
      const got = await exchangePrices(league);
      if (!got || signal.aborted) return;
      if (PRICES_DB.length && got.at <= updatedAt.value) return;
      const rest = PRICES_DB.filter((t) => !t.cx);
      const restAt = uniquesAt.value ?? updatedAt.value;
      use(
        [...tablesOf(got.rows), ...rest],
        got.rates as Record<string, number>,
        got.at,
      );
      uniquesAt.value = rest.length ? restAt : undefined;
      fromExchange.value = true;
      kept.value = false;
    } catch (e) {
      console.warn("No prices from the exchange's record either", e);
    }
  }

  async function load(force: boolean = false) {
    const league = leagues.selected.value;
    if (!league || !league.isPopular || league.realm !== "pc-ggg") return;
    if (loadedFor !== league.id) {
      // another league's prices are worse than none
      if (loadedFor) {
        PRICES_DB = [];
        gaps = [];
        gapsFor = 0;
        priceCache = new Map<string, CurrencyValue>();
        dbVersion.value += 1;
      }
      loadedFor = league.id;
      force = true;
    }
    if (
      !force &&
      (Date.now() - lastUpdateTime < UPDATE_INTERVAL_MS ||
        Date.now() - lastInterestTime > INTEREST_SPAN_MS ||
        // starting over on every check would never get one finished
        downloadController != null ||
        Date.now() - failedAt < FAILED_WAIT_MS)
    )
      return;
    downloadController?.abort();
    const mine = new AbortController();
    downloadController = mine;
    const ask = async (what: string) => {
      const res = await Host.proxy(`api.exiledexchange2.dev/proxy/${what}`, {
        signal: mine.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${what}`);
      return await res.text();
    };
    let old: Promise<void> | undefined;
    try {
      isLoading.value = true;

      // only says what drops together, prices don't wait for it
      ask("data/item-drop.json")
        .then((text) => {
          ITEM_DROP.value = JSON.parse(text);
        })
        .catch((e) => {
          if (!mine.signal.aborted) console.warn("No drop list", e);
        });

      availableCoreCurrencies.value = getAvailableCoreCurrencies().map(
        (currency) => ({
          ...currency,
          text: ITEM_BY_REF("ITEM", currency.ref)![0].name,
        }),
      );
      const haveCurrency = availableCoreCurrencies.value.some(
        (currency) => currency.id === selectedCoreCurrencyId.value,
      );
      if (!haveCurrency) {
        selectedCoreCurrencyId.value = "exalted";
      }

      if (!PRICES_DB.length) {
        old = keptPrices(league.id).then((was) => {
          if (!was || mine.signal.aborted || PRICES_DB.length) return;
          try {
            take(was.schema, was.blob, was.at);
            kept.value = true;
          } catch (e) {
            console.warn("The kept prices are of no use", e);
          }
        });
      }

      const [schemaText, jsonBlob] = await Promise.all([
        ask("data/namespaceMap.json"),
        ask(`${selectedLeagueToUrl(true)}/overviewData.json`),
      ]);
      if (mine.signal.aborted) return;
      const at = Date.now();
      take(schemaText, jsonBlob, at);
      kept.value = false;
      lastUpdateTime = at;
      void keepPrices(league.id, { schema: schemaText, blob: jsonBlob, at });
      failedAt = 0;
    } catch (e) {
      if (mine.signal.aborted) return;
      failedAt = Date.now();
      console.warn("No new prices", e);
      await old;
      if (!mine.signal.aborted) await takeExchange(league.id, mine.signal);
    } finally {
      // a newer download took over otherwise
      if (downloadController === mine) {
        downloadController = undefined;
        isLoading.value = false;
      }
    }
  }

  function queuePricesFetch() {
    lastInterestTime = Date.now();
    load();
  }

  /** On a press: a try that failed doesn't hold the next one back. What to say
   * when no newer prices came, "" when they did. */
  async function askForPrices(): Promise<string> {
    const had = lastUpdateTime;
    lastInterestTime = Date.now();
    failedAt = 0;
    await load();
    if (lastUpdateTime !== had || isLoading.value) return "";
    return failedAt ? "No answer, try later" : "Nothing newer yet";
  }

  function selectedLeagueToUrl(proxy: boolean): string {
    const league = leagues.selectedId.value!;
    switch (league) {
      case "Standard":
        return "standard";
      case "Hardcore":
        return "hardcore";
    }
    if (proxy) {
      return league;
    }

    const ninjaLeague = league.toLowerCase().replaceAll(" ", "");
    if (ninjaLeague.startsWith("hc")) {
      return ninjaLeague.slice(2) + "hc";
    }
    return ninjaLeague;
  }

  // Pages ask for the same few hundred prices over and over, and each one is a
  // search through megabytes of text. A new PRICES_DB starts this afresh.
  let foundIn = PRICES_DB;
  let found = new Map<string, ReturnType<typeof searchPrice>>();
  function findPriceByQuery(query: DbQuery) {
    if (foundIn !== PRICES_DB) {
      foundIn = PRICES_DB;
      found = new Map();
    }
    const key = `${query.ns}|${query.name}|${query.variant ?? ""}`;
    let hit = found.get(key);
    if (hit === undefined) {
      hit = searchPrice(query);
      if (!hit && query.ns === "UNIQUE") hit = searchUnique(query.name);
      found.set(key, hit);
      if (!hit) void fillGaps(query);
    }
    // each asker gets one of its own, so that none can change another's
    return hit && { ...hit };
  }

  function searchPrice(query: DbQuery) {
    // NOTE: order of keys is important
    const searchString = JSON.stringify({
      name: query.name,
      variant: query.variant,
      primaryValue: 0,
    }).replace(":0}", ":");
    const endSearchString = "}}";

    for (const table of PRICES_DB) {
      const { ns, cx, url, lines } = table;
      if (ns !== query.ns) continue;

      const startPos = lines.indexOf(searchString);
      if (startPos === -1) continue;
      const endPos = lines.indexOf(endSearchString, startPos);

      const info: NinjaDenseExchangeInfo | NinjaDenseStashInfo = JSON.parse(
        lines.slice(startPos, endPos + endSearchString.length),
      );

      return {
        ...info,
        cx,
        /** worked out from the exchange's own record */
        finished: cx && (fromExchange.value || filled.has(table)),
        url: `https://poe.ninja/poe2/economy/${selectedLeagueToUrl(false)}/${url}/${info.detailsId}`,
      };
    }
    return null;
  }

  /** A unique is asked for with its base, and the list may have it without one or
   * with another word. Of several kinds none is taken, since it could be any. */
  function searchUnique(name: string) {
    const plain = searchPrice({ ns: "UNIQUE", name });
    if (plain) return plain;
    const start = JSON.stringify({ name, variant: "" }).slice(0, -2);
    const kinds = PRICES_DB.filter((t) => t.ns === "UNIQUE").flatMap((t) =>
      t.lines
        .split(start)
        .slice(1)
        .map((rest) => rest.slice(0, rest.indexOf('"'))),
    );
    return kinds.length === 1
      ? searchPrice({ ns: "UNIQUE", name, variant: kinds[0] })
      : null;
  }

  /** Every currency item and unique with a price, values in divines */
  function listPriced(): PricedRow[] {
    return pricedRows(PRICES_DB);
  }

  /** Everything traded on the Currency Exchange, values in divines */
  function listExchange(): ExchangeRow[] {
    const out = new Map<string, ExchangeRow>();
    for (const { cx, lines } of PRICES_DB) {
      if (!cx) continue;
      const start = lines.indexOf('"lines":[');
      const end = lines.indexOf("}}]", start);
      if (start === -1 || end === -1) continue;
      try {
        for (const e of JSON.parse(
          lines.slice(start + '"lines":'.length, end + 3),
        ) as NinjaDenseExchangeInfo[]) {
          if (!e.name) continue;
          out.set(e.name, {
            name: e.name,
            value: e.primaryValue,
            volume: e.volumePrimaryValue,
            change: e.sparkline?.totalChange ?? 0,
            points: e.sparkline?.data ?? [],
          });
        }
      } catch (e) {
        console.warn("Skipped a price table", e);
      }
    }
    return [...out.values()];
  }

  /**
   * Converts item value from divines to current core currency
   * @param value item value in divines
   * @returns Value in core currency or div
   */
  function autoCurrency(
    value: number | [number, number],
    coreOnly: boolean = false,
  ): CurrencyValue {
    if (Array.isArray(value)) {
      const coreValue = value.map(divineToCore);
      if (coreValue[0] > (xchgRate.value || 9999) && !coreOnly) {
        return {
          min: value[0],
          max: value[1],
          currency: "div",
        };
      }
      if (selectedCoreCurrency.value?.id) {
        return {
          min: coreValue[0],
          max: coreValue[1],
          currency: selectedCoreCurrency.value.id,
        };
      }
      // this should never run, assuming we have loaded a currency
      return { min: value[0], max: value[1], currency: "div" };
    }
    const coreValue = divineToCore(value);
    if (coreValue > (xchgRate.value || 9999) * 0.94 && !coreOnly) {
      if (coreValue < (xchgRate.value || 9999) * 1.06) {
        return { min: 1, max: 1, currency: "div" };
      } else {
        return {
          min: value,
          max: value,
          currency: "div",
        };
      }
    }
    // a pile of exalted is easier to read, and to pay, in chaos
    if (
      !coreOnly &&
      xchgRateCurrency.value === "exalted" &&
      chaosRate.value &&
      chaosRate.value < (xchgRate.value || 9999) / 1.5 &&
      value * chaosRate.value >= 5
    ) {
      const chaos = value * chaosRate.value;
      return { min: chaos, max: chaos, currency: "chaos" };
    }
    if (selectedCoreCurrency.value?.id) {
      return {
        min: coreValue,
        max: coreValue,
        currency: selectedCoreCurrency.value.id,
      };
    }
    // this should never run, assuming we have loaded a currency
    return { min: value, max: value, currency: "div" };
  }

  function divineToCore(count: number) {
    return count * (xchgRate.value || 9999);
  }

  function cachedCurrencyByQuery(query: DbQuery, count: number) {
    // variant should always be undefined for currencies
    const key = `${query.ns}:${query.name}:${query.variant ?? ""}:${count}`;
    if (priceCache.has(key)) {
      return priceCache.get(key)!;
    }

    const price = findPriceByQuery(query);
    if (!price) {
      return;
    }
    const currency = autoCurrency(price.primaryValue * count);
    priceCache.set(key, currency);
    return currency;
  }

  function toDivine(value: CurrencyValue): CurrencyValue {
    if (value.currency === "div") return value;
    if (value.currency === "chaos" && chaosRate.value) {
      return {
        min: value.min / chaosRate.value,
        max: value.max / chaosRate.value,
        currency: "div",
      };
    }
    if (xchgRate.value) {
      if (xchgRateCurrency.value !== value.currency) {
        throw new Error(
          `Cannot convert ${value.currency} to div, current core currency is ${xchgRateCurrency.value}`,
        );
      }

      return {
        min: value.min / xchgRate.value,
        max: value.max / xchgRate.value,
        currency: "div",
      };
    }
    return value;
  }

  function addPrice(
    addend1: CurrencyValue,
    addend2: CurrencyValue,
  ): CurrencyValue {
    const addend1Div = toDivine(addend1);
    const addend2Div = toDivine(addend2);

    return autoCurrency([
      addend1Div.min + addend2Div.min,
      addend1Div.max + addend2Div.max,
    ]);
  }

  function subtractPrice(
    minuend: CurrencyValue,
    subtrahend: CurrencyValue,
  ): CurrencyValue {
    const minuendDiv = toDivine(minuend);
    const subtrahendDiv = toDivine(subtrahend);

    return autoCurrency([
      minuendDiv.min - subtrahendDiv.max,
      minuendDiv.max - subtrahendDiv.min,
    ]);
  }

  function comparePrice(
    left: CurrencyValue,
    op: ">" | ">=" | "==" | "===" | "<=" | "<",
    right: CurrencyValue,
  ): boolean {
    const leftDiv = toDivine(left);
    const rightDiv = toDivine(right);

    switch (op) {
      case ">":
        return leftDiv.min > rightDiv.max;
      case ">=":
        return leftDiv.min >= rightDiv.max;
      case "==":
        return leftDiv.min === rightDiv.max && leftDiv.max === rightDiv.min;
      case "===":
        return (
          left.currency === right.currency &&
          leftDiv.min === rightDiv.max &&
          leftDiv.max === rightDiv.min
        );
      case "<=":
        return leftDiv.max <= rightDiv.min;
      case "<":
        return leftDiv.max < rightDiv.min;
    }
  }

  setInterval(() => {
    load();
  }, RETRY_INTERVAL_MS);

  watch(leagues.selectedId, () => {
    xchgRate.value = undefined;
    PRICES_DB = [];
    load(true);
  });

  watch(selectedCoreCurrencyId, (curr, prev) => {
    if (curr === prev) return;
    xchgRateCurrency.value = curr ?? "exalted";
    xchgRate.value = undefined;
    PRICES_DB = [];
    load(true);
  });

  return {
    xchgRate: readonly(xchgRate),
    xchgRateCurrency: readonly(selectedCoreCurrency),
    findPriceByQuery,
    autoCurrency,
    queuePricesFetch,
    askForPrices,
    cachedCurrencyByQuery,
    initialLoading: () => isLoading.value && !PRICES_DB.length,
    availableCoreCurrencies: readonly(availableCoreCurrencies),
    isLoading: readonly(isLoading),
    dbVersion: readonly(dbVersion),
    updatedAt: readonly(updatedAt),
    kept: readonly(kept),
    fromExchange: readonly(fromExchange),
    uniquesAt: readonly(uniquesAt),
    listExchange,
    listPriced,
    ITEM_DROP,
    // math
    addPrice,
    subtractPrice,
    comparePrice,
  };
});

function pricedRows(db: PriceDatabase): PricedRow[] {
  const out = new Map<string, PricedRow>();
  for (const { ns, lines } of db) {
    if (ns !== "ITEM" && ns !== "UNIQUE") continue;
    const start = lines.indexOf('"lines":[');
    const end = lines.indexOf("}}]", start);
    if (start === -1 || end === -1) continue;
    try {
      for (const e of JSON.parse(
        lines.slice(start + '"lines":'.length, end + 3),
      ) as NinjaDenseStashInfo[]) {
        if (!e.name || !(e.primaryValue > 0)) continue;
        const row = {
          ns,
          name: e.name,
          variant: e.variant,
          value: e.primaryValue,
        } as const;
        out.set(`${ns}|${e.name}|${e.variant ?? ""}`, row);
      }
    } catch (e) {
      console.warn("Skipped a price table", e);
    }
  }
  return [...out.values()];
}

function parseXchg(jsonBlob: string): NinjaXchgRates {
  const RATES = '{"rates":';
  const END_RATES = '"}';
  const startPos = jsonBlob.indexOf(RATES);
  const endPos = jsonBlob.indexOf(END_RATES, startPos) + END_RATES.length;
  return JSON.parse(jsonBlob.slice(startPos, endPos));
}

function splitJsonBlob(jsonBlob: string, schema: NinjaSchema): PriceDatabase {
  const NINJA_OVERVIEW = '{"type":"';
  if (schema.schemaVersion !== 1) {
    console.warn("Unsupported ninja schema version", schema.schemaVersion);
    return [];
  }
  const NAMESPACE_MAP: Array<{
    ns: string;
    cx: boolean;
    url: string;
    type: string;
  }> = schema.map;

  const database: PriceDatabase = [];
  let startPos = jsonBlob.indexOf(NINJA_OVERVIEW);
  if (startPos === -1) return [];

  while (true) {
    const endPos = jsonBlob.indexOf(NINJA_OVERVIEW, startPos + 1);

    const type = jsonBlob.slice(
      startPos + NINJA_OVERVIEW.length,
      jsonBlob.indexOf('"', startPos + NINJA_OVERVIEW.length),
    );
    const lines = jsonBlob.slice(
      startPos,
      endPos === -1 ? jsonBlob.length : endPos,
    );

    const isSupported = NAMESPACE_MAP.find((entry) => entry.type === type);
    if (isSupported) {
      database.push({
        ns: isSupported.ns,
        cx: isSupported.cx,
        url: isSupported.url,
        lines,
      });
    }

    if (endPos === -1) break;
    startPos = endPos;
  }
  return database;
}

export function displayRounding(
  value: number,
  fraction: boolean = false,
  truncateLargeNumbers: boolean = false,
): string {
  if (fraction && Math.abs(value) < 1) {
    if (value === 0) return "0";
    const r = `1\u200A/\u200A${displayRounding(1 / value)}`;
    return r === "1\u200A/\u200A1" ? "1" : r;
  }
  if (Math.abs(value) < 10) {
    return Number(value.toFixed(1)).toString().replace(".", "\u200A.\u200A");
  }
  if (truncateLargeNumbers && Math.abs(value) > 2250) {
    if (Math.abs(value) < 1_050_000) {
      // keep 1 decimal 12324 -> 12.3k
      return (
        Number((value / 1000).toFixed(1))
          .toString()
          .replace(".", "\u200A.\u200A") + "k"
      );
    }
    if (Math.abs(value) < 1_050_000_000) {
      return (
        Number((value / 1_000_000).toFixed(1))
          .toString()
          .replace(".", "\u200A.\u200A") + "m"
      );
    }
    if (Math.abs(value) < 1_050_000_000_000) {
      return (
        Number((value / 1_000_000_000).toFixed(1))
          .toString()
          .replace(".", "\u200A.\u200A") + "b"
      );
    }
    return (
      Number((value / 1_000_000_000_000).toFixed(1))
        .toString()
        .replace(".", "\u200A.\u200A") + "t"
    );
  }
  return Math.round(value).toString();
}

// Disable since this is export for tests
// eslint-disable-next-line @typescript-eslint/naming-convention
export const __testExports = {
  parseXchg,
  pricedRows,
  splitJsonBlob,
};
