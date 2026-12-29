import { describe, expect, it } from "vitest";
import { check, fullName, reached } from "@/web/gloam/alerts";
import type { PriceAlert } from "@/web/gloam/config";
import { __testExports } from "@/web/background/Prices";

const rates = { chaos: 12.5, divine: 300 };
const alert = (more: Partial<PriceAlert> = {}): PriceAlert => ({
  ns: "ITEM",
  name: "Vaal Orb",
  when: "falls",
  amount: 5,
  currency: "exalted",
  hit: null,
  ...more,
});

describe("price alerts", () => {
  it("knows falling from rising, in any currency", () => {
    expect(reached(alert(), 5.1, rates)).toBe(false);
    expect(reached(alert(), 5, rates)).toBe(true);
    expect(reached(alert({ when: "rises" }), 4.9, rates)).toBe(false);
    expect(reached(alert({ when: "rises" }), 6, rates)).toBe(true);
    const inDiv = alert({ amount: 2, currency: "divine" });
    expect(reached(inDiv, 601, rates)).toBe(false);
    expect(reached(inDiv, 599, rates)).toBe(true);
  });
  it("stays quiet without rates or a price", () => {
    const inDiv = alert({ amount: 2, currency: "divine" });
    expect(reached(inDiv, 1, { chaos: null, divine: null })).toBe(false);
    const list = [alert()];
    expect(check(list, () => null, rates, 1)).toBe(list);
  });
  it("tells you once", () => {
    const first = check([alert(), alert({ amount: 1 })], () => 3, rates, 77);
    expect(first.map((a) => a.hit)).toEqual([{ at: 77, ex: 3 }, null]);
    expect(check(first, () => 3, rates, 99)).toBe(first);
  });
  it("lists currency and uniques with their variants", () => {
    const line = (name: string, more = "") =>
      `{"name":"${name}",${more}"primaryValue":0.5,"detailsId":"x","sparkline":{"totalChange":1,"data":[0,1]}}`;
    const db = [
      {
        ns: "ITEM",
        cx: true,
        url: "",
        lines: `{"type":"Currency","lines":[${line("Vaal Orb")}]},`,
      },
      {
        ns: "UNIQUE",
        cx: false,
        url: "",
        lines: `{"type":"UniqueArmours","lines":[${line("Mask", '"variant":"Fire",')},${line("Mask", '"variant":"Cold",')}]}]}`,
      },
      {
        ns: "GEM",
        cx: false,
        url: "",
        lines: `{"type":"Gems","lines":[${line("Spark")}]},`,
      },
    ];
    expect(__testExports.pricedRows(db).map(fullName)).toEqual([
      "Vaal Orb",
      "Mask (Fire)",
      "Mask (Cold)",
    ]);
  });
});
