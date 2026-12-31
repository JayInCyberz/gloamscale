import { describe, expect, it } from "vitest";
import type { PriceInfo } from "@/web/gloam/build";
import {
  byCall,
  judge,
  KINDS,
  kindsFor,
  leastProfit,
  promise,
  sayKind,
  wantOf,
} from "@/web/gloam/bargains";
import { buildRequest } from "@/web/gloam/shop";
import { WEAPON_KINDS } from "@/web/gloam/weapons";
import { setupTests } from "@specs/vitest.setup";
import { loadForLang } from "@/assets/data";
import { beforeEach } from "vitest";

const info = (more: Partial<PriceInfo>): PriceInfo => ({
  low: 5,
  mid: 11,
  count: 8,
  source: "listings",
  list: 10,
  quick: 7,
  trust: "good",
  skipped: 0,
  notes: [],
  ...more,
});

describe("when something is underpriced", () => {
  it("needs a real margin at the list price and a quick sale above cost", () => {
    expect(judge(3, info({}))).toMatchObject({
      call: "bargain",
      profit: 7,
      least: 4,
    });
    expect(judge(8, info({})).call).toBe("fair");
    // a quick sale would lose money
    expect(judge(7.5, info({})).call).toBe("fair");
    expect(judge(20, info({})).call).toBe("dear");
  });
  it("doesn't call it with little to go by", () => {
    expect(judge(1, null).call).toBe("unsure");
    expect(judge(1, info({ count: 2 })).call).toBe("unsure");
    expect(judge(1, info({ trust: "thin" })).call).toBe("unsure");
  });
  it("wants more profit on dearer items", () => {
    expect(leastProfit(1)).toBe(2);
    expect(leastProfit(100)).toBe(25);
  });
  it("puts bargains first, the best margin on top", () => {
    const all = [judge(20, info({})), judge(5, info({})), judge(3, info({}))];
    const sorted = all.map((judged) => ({ judged })).sort(byCall);
    expect(sorted.map((x) => x.judged.profit)).toEqual([7, 5, -10]);
  });
  it("looks closer at more of what buyers want for less", () => {
    const m = (demand: number, quality: number) => ({
      text: "",
      els: [],
      value: 1,
      key: null,
      quality,
      demand,
    });
    expect(promise([m(9, 1), m(7, 1)], 5)).toBeGreaterThan(
      promise([m(3, 1)], 5),
    );
    expect(promise([m(9, 1)], 1)).toBeGreaterThan(promise([m(9, 1)], 9));
  });
});

describe("the searches", () => {
  beforeEach(async () => {
    setupTests();
    await loadForLang("en");
  });
  it.each(kindsFor(Object.keys(WEAPON_KINDS)))(
    "$name can be asked for",
    (k) => {
      const body = buildRequest(wantOf(k), 20, null, "securable");
      const ids = body.query.stats.flatMap((s) => s.filters.map((f) => f.id));
      expect(new Set(ids).size).toBe(k.any.length + (k.must?.length ?? 0));
      expect(ids.every((id) => /^(pseudo|explicit)\./.test(id))).toBe(true);
      expect(sayKind(k)).toContain(`at least ${k.of} of`);
    },
  );
});
