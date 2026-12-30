import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

  it("forgets prices older than a day", async () => {
    const at = Date.now() - 25 * 36e5;
    disk.set("/kept-prices/Test", JSON.stringify({ schema: "", blob: "", at }));
    expect(await keptPrices("Test")).toBeNull();
    await keepPrices("Other", { schema: "", blob: "", at: Date.now() });
    expect([...disk.keys()]).toEqual(["/kept-prices/Other"]);
  });
});
