import { beforeAll, describe, expect, it, vi } from "vitest";
import { init } from "@/assets/data";
import { uniqueLink } from "@/web/gloam/trade-link";
import { setupTests } from "@specs/vitest.setup";

vi.mock("@/web/price-check/trade/common", () => ({
  getTradeEndpoint: () => "trade.example",
}));
vi.mock("@/web/gloam/shop", () => ({ listingTypeOf: () => "securable" }));

beforeAll(async () => {
  setupTests();
  await init("en");
});

describe("a unique on the trade site", () => {
  it("is looked for by its name and base, the cheapest first", () => {
    const link = uniqueLink("Goldrim", "Some League")!;
    expect(link).toMatch(
      /^https:\/\/[^/]+\/trade2\/search\/poe2\/Some%20League\?q=/,
    );
    const q = JSON.parse(new URL(link).searchParams.get("q")!);
    expect(q.query).toMatchObject({ name: "Goldrim", type: "Felt Cap" });
    expect(q.sort).toEqual({ price: "asc" });
  });
  it("is left out for anything else", () => {
    expect(uniqueLink("Greater Storm Rune", "Some League")).toBeUndefined();
    expect(uniqueLink("Goldrim")).toBeUndefined();
  });
});
