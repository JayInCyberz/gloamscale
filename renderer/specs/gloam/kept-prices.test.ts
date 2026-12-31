import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NAMES from "../../public/data/gloam/exchange-names.json";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { Host } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
import { keepPrices, keptPrices } from "@/web/background/kept-prices";
import { useLeagues } from "@/web/background/Leagues";

const LEAGUES = { result: [{ id: "Test", text: "Test" }] };
const row = (name: string | undefined, v: number) => ({
  name,
  primaryValue: v,
  volumePrimaryValue: 9,
  sparkline: { totalChange: 1, data: [] },
});
const BLOB =
  '{"core":{"rates":{"exalted":300,"chaos":16},"primary":"divine"},' +
  `"all":[{"type":"Currency","lines":${JSON.stringify([
    row("Chaos Orb", 0.06),
    row(undefined, 3),
  ])}}]}`;

vi.mock("@/web/Config", () => {
  const now = {
    leagueId: "Test",
    realm: "pc-ggg",
    language: "en",
    coreCurrency: "exalted",
    gloam: {},
  };
  return { AppConfig: () => now, poeWebApi: () => "www.pathofexile.com" };
});

const SCHEMA = JSON.stringify({
  schemaVersion: 1,
  map: [{ ns: "ITEM", cx: true, url: "currency", type: "Currency" }],
});
const disk = new Map<string, string>();
vi.stubGlobal("caches", {
  open: async () => ({
    keys: async () => [...disk.keys()],
    match: async (k: string) =>
      disk.has(k) ? new Response(disk.get(k)) : undefined,
    put: async (k: string, r: Response) => void disk.set(k, await r.text()),
    delete: async (k: string) => disk.delete(k),
  }),
});

let answer: (url: string) => Promise<Response>;
const asked: string[] = [];

describe("prices kept on disk", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
    asked.length = 0;
    disk.clear();
    vi.spyOn(Host, "proxy").mockImplementation((what) => {
      const url = String(what);
      asked.push(url);
      return answer(url);
    });
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("starts with the last good prices while the server is down", async () => {
    const good = Date.now();
    const db = JSON.stringify({ schema: SCHEMA, blob: BLOB, at: good });
    disk.set("/kept-prices/Test", db);
    let up = false;
    answer = async (url) => {
      if (url.includes("leagues")) return new Response(JSON.stringify(LEAGUES));
      if (!up) return new Response(null, { status: 504 });
      return new Response(url.includes("namespaceMap") ? SCHEMA : BLOB);
    };
    await useLeagues().load();
    const prices = usePoeninja();
    vi.setSystemTime(good + 5 * 36e5);
    prices.queuePricesFetch();
    await vi.waitFor(() => expect(prices.listExchange()).toHaveLength(1));
    expect([prices.kept.value, prices.updatedAt.value]).toEqual([true, good]);
    // back up: the new ones take over and are the ones on disk
    up = true;
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    await vi.waitFor(() => expect(prices.kept.value).toBe(false));
    expect(JSON.parse(disk.get("/kept-prices/Test")!).at).toBeGreaterThan(good);
  });

  it("goes by the exchange's own record while the server stays down", async () => {
    const hour = Math.floor(Date.now() / 36e5) * 36e5 + 48 * 36e5;
    vi.setSystemTime(hour + 10 * 60_000);
    const M = "Metadata/Items/Currency/";
    const pair = (a: string, va: number, b: string, vb: number) => ({
      league: "Test",
      market_pair: [M + a, M + b],
      volume_traded: { [M + a]: va, [M + b]: vb },
    });
    const [EX, DIV] = ["CurrencyAddModToRare", "CurrencyModValues"];
    const CHAOS = "CurrencyRerollRare";
    const RIB = "AbyssalBenchTicketArmour";
    let up = false;
    answer = async (url) => {
      if (url.includes("leagues")) return new Response(JSON.stringify(LEAGUES));
      if (url.includes("currency-exchange"))
        return url.endsWith(`${hour / 1000 - 3600}`)
          ? new Response(
              JSON.stringify({
                markets: [
                  pair(DIV, 10, EX, 3000),
                  pair(DIV, 10, CHAOS, 200),
                  // three for 100 exalted each, one for 10 chaos = 150
                  pair(RIB, 3, EX, 300),
                  pair(RIB, 1, CHAOS, 10),
                ],
              }),
            )
          : new Response(null, { status: 404 });
      if (!up) return new Response(null, { status: 504 });
      return new Response(url.includes("namespaceMap") ? SCHEMA : BLOB);
    };
    await useLeagues().load();
    const prices = usePoeninja();
    prices.queuePricesFetch();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    await vi.waitFor(() => expect(prices.fromExchange.value).toBe(true));
    const rib = prices.findPriceByQuery({ ns: "ITEM", name: "Preserved Rib" });
    expect(rib!.primaryValue * 300).toBeCloseTo(112.5, 2);
    expect(prices.xchgRate.value).toBe(300);
    expect(prices.listExchange().map((r) => r.name)).toContain("Chaos Orb");
    expect(prices.kept.value).toBe(false);
    expect(prices.updatedAt.value).toBe(hour);
    up = true;
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    prices.queuePricesFetch();
    await vi.waitFor(() => expect(prices.fromExchange.value).toBe(false));
    expect(prices.uniquesAt.value).toBeUndefined();
  });

  it("takes what the list lacks from the exchange's record", async () => {
    const hour = Math.floor(Date.now() / 36e5) * 36e5 + 96 * 36e5;
    vi.setSystemTime(hour + 10 * 60_000);
    const M = "Metadata/Items/Currency/";
    const pair = (a: string, va: number, vb: number, b = "ModValues") => ({
      league: "Test",
      market_pair: [a, `${M}Currency${b}`],
      volume_traded: { [a]: va, [`${M}Currency${b}`]: vb },
    });
    const LOG = "Metadata/Items/Expedition/Expedition2Logbook";
    const gem = Object.entries(NAMES).find(([, n]) => n === "Her Declaration");
    const markets = [
      pair(`${M}CurrencyModValues`, 10, 3000, "AddModToRare"),
      pair(LOG, 40, 10),
      pair(LOG + "Olroth", 2, 90),
      pair(gem![0], 10, 20),
      pair(`${M}CurrencyRerollRare`, 10, 90),
    ];
    answer = async (url) => {
      if (url.includes("leagues")) return new Response(JSON.stringify(LEAGUES));
      if (url.includes("currency-exchange"))
        return url.endsWith(`${hour / 1000 - 3600}`)
          ? new Response(JSON.stringify({ markets }))
          : new Response(null, { status: 404 });
      return new Response(url.includes("namespaceMap") ? SCHEMA : BLOB);
    };
    await useLeagues().load();
    const prices = usePoeninja();
    prices.queuePricesFetch();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    const one = (ns: string, name: string) =>
      prices.findPriceByQuery({ ns, name, variant: undefined })?.primaryValue;
    expect(one("ITEM", "Expedition Logbook")).toBeUndefined();
    await vi.waitFor(() =>
      expect(one("ITEM", "Expedition Logbook")).toBe(0.25),
    );
    expect(one("GEM", "Her Declaration")).toBe(2);
    // two sales are too few, and what the list has stays as it is
    expect(one("ITEM", "Olroth's Saga")).toBeUndefined();
    expect(one("ITEM", "Chaos Orb")).toBe(0.06);
    expect(prices.fromExchange.value).toBe(false);
  });

  it("forgets prices older than a day", async () => {
    const at = Date.now() - 25 * 36e5;
    disk.set("/kept-prices/Test", JSON.stringify({ schema: "", blob: "", at }));
    expect(await keptPrices("Test")).toBeNull();
    await keepPrices("Other", { schema: "", blob: "", at: Date.now() });
    expect([...disk.keys()]).toEqual(["/kept-prices/Other"]);
  });
});
