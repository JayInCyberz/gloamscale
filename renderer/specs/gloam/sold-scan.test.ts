import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { openTess } from "../../../main/src/vision/tess";
import { readScreen } from "../../../main/src/vision/read-screen";
import { picture } from "./png";
import {
  confirm,
  deny,
  Sale,
  see,
  sell,
  sellAll,
  suspect,
  unsell,
} from "@/web/gloam/sales";
import {
  entriesFrom,
  entriesOf,
  namesIn,
  sayScan,
  scan,
} from "@/web/gloam/sold-scan";

const NOW = 1000 * 36e5;
const listing = (name: string, amount: number, more: Partial<Sale> = {}) => ({
  key: `${name}-${amount}`,
  name,
  amount,
  currency: "exalted",
  ex: amount,
  at: 0,
  pricedAt: 0,
  ...more,
});
const mine: Sale[] = [
  listing("Gloom Loop, Sapphire Ring", 3),
  listing("Rage Grip, Linen Wraps", 12),
  listing("Dusk Clasp, Heavy Belt", 4),
  // others carry these names too
  listing("Mageblood", 40),
  listing("Honed Cinquedea of Skill", 1),
  // saved without their names
  listing("Bladed Shoes", 5, { key: "shoes-a", bare: true }),
  listing("Bladed Shoes", 5, { key: "shoes-b", bare: true }),
  listing("Bladed Shoes", 9, { key: "shoes-c", bare: true }),
  // not sold
  listing("Gale Fang, Cinquedea", 25),
  listing("Woe Loop, Sapphire Ring", 3),
];
const soldNames = (l: Sale[]) => l.filter((s) => s.soldAt).map((s) => s.name);
const waiting = (l: Sale[]) => l.filter((s) => s.maybe).map((s) => s.key);

describe("reading the Sales History window", () => {
  let tess: Awaited<ReturnType<typeof openTess>>;
  beforeAll(async () => {
    tess = await openTess(path.join(__dirname, "../../../main/ocr"));
  }, 30_000);
  // drawn by hand with names on one line and on two, not real screenshots
  it.each(["1080", "1440-line", "2160", "2160-line"])(
    "marks what is certain and asks about the rest, %s",
    (size) => {
      const read = readScreen(picture(`sales-${size}.png`), tess.line, {
        page: tess.page,
        at: { x: 0.9, y: 0.4 },
      });
      expect(read.kind).toBe("sales");
      const got = scan(mine, entriesFrom(read.labels), NOW, true);
      expect(soldNames(got.list).sort()).toEqual([
        "Dusk Clasp, Heavy Belt",
        "Gloom Loop, Sapphire Ring",
        "Rage Grip, Linen Wraps",
      ]);
      expect(waiting(got.list).sort()).toEqual(
        expect.arrayContaining([
          "Honed Cinquedea of Skill-1",
          "Mageblood-40",
          "shoes-a",
          "shoes-b",
        ]),
      );
      // small numbers misread too often to go by
      expect(got.list.every((s) => s.maybe?.amount == null)).toBe(true);
      // the same page once more changes nothing
      const again = scan(got.list, entriesFrom(read.labels), NOW + 1, true);
      expect(again.sold).toBe(0);
    },
    40_000,
  );
});

const PAGE = `Trade
Search Listed Items
History
Gloom Loop
Sapphire Ring
Item Level: 80
+34% to Cold Resistance
3x Exalted Orb
2 hours ago
Dusk Clasp
Heavy Belt
+90 to maximum Life
2 divine
Storm Stride
Bladed Shoes
25% increased Movement Speed
5 exalted`;
const BASES = ["Sapphire Ring", "Heavy Belt", "Bladed Shoes"];
const entries = () => entriesOf(PAGE, (l) => BASES.includes(l));

describe("the pasted page", () => {
  it("finds names with their prices, and only asks", () => {
    const got = scan(mine, entries(), NOW, false);
    expect(got.sold).toBe(0);
    const by = (key: string) => got.list.find((s) => s.key === key)!.maybe;
    expect(by("Gloom Loop, Sapphire Ring-3")).toMatchObject({
      amount: 3,
      currency: "exalted",
    });
    expect(by("Dusk Clasp, Heavy Belt-4")).toMatchObject({
      amount: 2,
      currency: "divine",
    });
    expect(by("shoes-a")!.said).toBe("Storm Stride, Bladed Shoes");
    expect(by("shoes-a")!.id).toBe(by("shoes-b")!.id);
    expect(by("shoes-c")).toBeUndefined();
    expect(by("Woe Loop, Sapphire Ring-3")).toBeUndefined();
    expect(sayScan(got)).toBe(
      "Sales History: 4 to confirm on the page Market, Selling.",
    );
  });
  it("one yes settles that sale, with the name it had", () => {
    const { list } = scan(mine, entries(), NOW, false);
    const next = confirm(list, ["shoes-a"], NOW);
    expect(next.find((s) => s.key === "shoes-a")).toMatchObject({
      name: "Storm Stride, Bladed Shoes",
      soldAt: NOW,
    });
    expect(waiting(next)).not.toContain("shoes-b");
    // and it isn't taken for the other pair the next time
    const later = scan(next, entries(), NOW + 1, false);
    expect(waiting(later.list)).not.toContain("shoes-b");
  });
  it("a no is remembered for that sale", () => {
    const { list } = scan(mine, entries(), NOW, false);
    const key = "Dusk Clasp, Heavy Belt-4";
    const next = scan(deny(list, key), entries(), NOW + 1, false);
    expect(waiting(next.list)).not.toContain(key);
  });
  it("counts what is already marked, once for each time it sold", () => {
    const two = [listing("Mageblood", 40), listing("Mageblood", 41)];
    const list = sell(two, "Mageblood-40", 5);
    const line = { text: "Mageblood", below: "Heavy Belt", amount: 41 };
    expect(scan(list, [line], NOW, false)).toMatchObject({ ask: 0, known: 1 });
    expect(scan(list, [{ ...line }, { ...line }], NOW, false)).toMatchObject({
      ask: 1,
      known: 1,
    });
  });
  it("never marks a name that two of yours share", () => {
    const twins = [
      listing("Gloom Loop, Sapphire Ring", 3),
      listing("Gloom Loop, Sapphire Ring", 3, { key: "twin" }),
    ];
    const got = scan(twins, entries(), NOW, true);
    expect(got).toMatchObject({ sold: 0, ask: 2 });
  });
  it("needs names of yours to take a page without a title for it", () => {
    expect(namesIn(mine, entries())).toBe(2);
    expect(namesIn(mine, [{ text: "Trade: WTB belt", below: "" }])).toBe(0);
  });
});

describe("marking several", () => {
  it("goes in one step and back", () => {
    const keys = [mine[0].key, mine[1].key];
    const list = sellAll(mine, keys, NOW);
    expect(list.filter((s) => s.soldAt === NOW)).toHaveLength(2);
    const back = keys.reduce((l, k) => unsell(l, k, NOW), list);
    expect(back.filter((s) => s.soldAt)).toHaveLength(0);
  });
  it("a listing you check again is still there", () => {
    const list = suspect(mine, mine[0].key, {
      id: "t",
      at: 1,
      from: "trade",
      said: "BuyerX",
    });
    const { key, name, amount, currency, ex } = mine[0];
    const next = see(list, { key, name, amount, currency, ex }, NOW);
    expect(next.find((s) => s.key === key)!.maybe).toBeUndefined();
  });
});
