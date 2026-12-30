import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { Host } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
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
let answer: (url: string) => Promise<Response>;
const asked: string[] = [];

describe("the feeds", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
    asked.length = 0;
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

  it("asks for the leagues again by itself, then for prices once", async () => {
    let up = false;
    answer = async () =>
      up
        ? new Response(JSON.stringify(LEAGUES))
        : new Response("no", { status: 503 });
    const leagues = useLeagues();
    await leagues.load();
    expect(leagues.error.value).toBe("HTTP 503");
    up = true;
    await vi.advanceTimersByTimeAsync(5100);
    expect(leagues.list.value).toHaveLength(1);
    expect(leagues.error.value).toBeNull();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(asked.filter((u) => u.includes("leagues"))).toHaveLength(2);

    // a slow feed: a check in the meantime must not start it over
    asked.length = 0;
    answer = (url) =>
      url.includes("item-drop")
        ? new Promise(() => {})
        : new Promise((done) =>
            setTimeout(
              () =>
                done(
                  new Response(
                    url.includes("namespaceMap")
                      ? JSON.stringify({
                          schemaVersion: 1,
                          map: [
                            {
                              ns: "ITEM",
                              cx: true,
                              url: "currency",
                              type: "Currency",
                            },
                          ],
                        })
                      : BLOB,
                  ),
                ),
              3000,
            ),
          );
    const prices = usePoeninja();
    await vi.advanceTimersByTimeAsync(1000);
    prices.queuePricesFetch();
    prices.queuePricesFetch();
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked.filter((u) => u.includes("overviewData"))).toHaveLength(1);
    // the drop list never came, and the row without a name is left out
    expect(prices.listExchange().map((r) => r.name)).toEqual(["Chaos Orb"]);
    expect(prices.kept.value).toBe(false);
  });
});
