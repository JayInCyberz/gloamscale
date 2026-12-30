import { describe, expect, it } from "vitest";
import { lessonsOf } from "@/web/gloam/learn";
import {
  asTable,
  drop,
  edit,
  erase,
  findSold,
  guessKind,
  howLong,
  nudge,
  restore,
  Sale,
  see,
  sell,
  sayNameless,
  soldSince,
  takings,
  tidy,
  type,
  Typed,
  unsell,
} from "@/web/gloam/sales";

const H = 36e5;
const rates = { chaos: 14.5, divine: 268 };
const ring = (amount: number, currency = "exalted", key = "ring") => ({
  key,
  name: "Gloom Loop",
  amount,
  currency,
  ex: amount * (currency === "chaos" ? 14.5 : 1),
});

describe("listings that lost their name", () => {
  const old = (name: string) => see([], { ...ring(1), name }, 0);
  it("show the base once and say so", () => {
    expect(tidy(old("Bladed Shoes, Bladed Shoes"))[0]).toMatchObject({
      name: "Bladed Shoes",
      bare: true,
    });
    for (const name of ["Gale Fang, Cinquedea", "Charmed Shoes"]) {
      const [s] = tidy(old(name));
      expect(s.name).toBe(name);
      expect(s.bare).toBeUndefined();
    }
    expect(sayNameless(31)).toMatch(/^31 of these were/);
  });
  it("get it back with the next check, and keep their day", () => {
    const list = tidy(old("Bladed Shoes, Bladed Shoes"));
    const seen = {
      ...ring(1),
      name: "Storm Stride, Bladed Shoes",
      mods: ["25% increased Movement Speed"],
    };
    const [s] = see(list, seen, 9 * H);
    expect(s).toMatchObject({ name: seen.name, mods: seen.mods, at: 0 });
    expect(s.bare).toBeUndefined();
  });
  it("take a name you type", () => {
    const list = tidy(old("Bladed Shoes, Bladed Shoes"));
    const t = { ...ring(1), kind: "armour" as const };
    expect(
      edit(list, "ring", undefined, { ...t, name: "Storm Stride" }, H)[0].bare,
    ).toBeUndefined();
    expect(
      edit(list, "ring", undefined, { ...t, name: "Bladed Shoes" }, H)[0].bare,
    ).toBe(true);
  });
});

describe("what you have on sale", () => {
  it("keeps the first day, and starts the clock again on a new price", () => {
    let l = see([], ring(20), 0);
    l = see(l, ring(20), 5 * H);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ at: 0, pricedAt: 0 });
    l = see(l, ring(17), 30 * H);
    expect(l[0]).toMatchObject({ at: 0, pricedAt: 30 * H, amount: 17 });
  });
  it("forgets old advice once the price changes", () => {
    const low = { move: "lower" as const, label: "Lower to 15 exalted" };
    let l = see([], ring(20), 0, low);
    expect(see(l, ring(20), H)[0].advice).toEqual(low);
    l = see(l, ring(15), H);
    expect(l[0].advice).toBeUndefined();
  });
  it("marks sold, adds it up, and takes it back", () => {
    let l = see(see([], ring(20), 0), ring(2, "chaos", "belt"), 0);
    l = sell(l, "ring", 10 * H);
    expect(l.filter((s) => !s.soldAt).map((s) => s.key)).toEqual(["belt"]);
    expect(soldSince(l, 0)).toEqual({ count: 1, ex: 20 });
    expect(soldSince(l, 11 * H).count).toBe(0);
    // listed and sold once more: both sales stay
    l = sell(see(l, ring(9), 20 * H), "ring", 30 * H);
    expect(soldSince(l, 0)).toEqual({ count: 2, ex: 29 });
    l = unsell(l, "ring", 30 * H);
    expect(l.find((s) => s.key === "ring" && !s.soldAt)?.amount).toBe(9);
    expect(soldSince(l, 0).count).toBe(1);
    expect(soldSince(drop(l, "ring"), 0).count).toBe(1);
    expect(sell(l, "nothing", 1)).toBe(l);
  });
});

describe("when to reprice", () => {
  const at = (hours: number, s = see([], ring(20), 0)[0]) =>
    nudge(s, hours * H, rates);
  it("leaves a new listing alone, then asks for a look, then for a lower price", () => {
    expect(at(3).act).toBe(false);
    expect(at(25).text).toBe("Check the price again");
    expect(at(73).text).toBe("Unsold 3 days. Try 17 exalted");
  });
  it("passes on what the last comparison said, for a day", () => {
    const s = see([], ring(20), 0, {
      move: "lower",
      label: "Lower to 15 exalted",
    })[0];
    expect(at(2, s).text).toBe("Lower to 15 exalted");
    expect(at(30, s).text).toBe("Check the price again");
    const ok = see([], ring(20), 0, { move: "leave", label: "Leave" })[0];
    expect(at(2, ok)).toEqual({ text: "Price is fine", act: false });
  });
  it("gives up on what can't go lower", () => {
    expect(at(80, see([], ring(1), 0)[0]).text).toContain("Take it down");
  });
  it("tells time the way people do", () => {
    expect([0.5, 1, 30, 50].map((h) => howLong(h * H))).toEqual([
      "under an hour",
      "1 hour",
      "30 hours",
      "2 days",
    ]);
  });
});

describe("typed in by hand", () => {
  const D = 24 * H;
  const now = 100 * D;
  const typed = (more: Partial<Typed> = {}): Typed => ({
    name: "Sapphire Ring",
    kind: "jewellery",
    amount: 5,
    currency: "exalted",
    ex: 5,
    ...more,
  });
  it("a sale goes where its day is, and teaches nothing", () => {
    let l = sell(see([], ring(20), now - 3 * D), "ring", now - 2 * D);
    l = type(l, typed({ soldAt: now - 5 * D }), now, { est: 50, thin: false });
    l = type(l, typed({ soldAt: now - D }), now + 1);
    expect(l.map((s) => s.soldAt)).toEqual([now - D, now - 2 * D, now - 5 * D]);
    expect(l[0].key).not.toBe(l[2].key);
    expect(lessonsOf(l)).toEqual([]);
  });
  it("a listing the app priced teaches once it sold, another doesn't", () => {
    const plain = type([], typed({ at: now - D }), now);
    expect(lessonsOf(sell(plain, plain[0].key, now))).toEqual([]);
    const known = type([], typed({ at: now - D }), now, { key: "k", est: 6 });
    expect(known[0]).toMatchObject({ key: "k", at: now - D });
    expect(lessonsOf(sell(known, "k", now))).toHaveLength(1);
  });
  it("a new price starts the clock again, a new name doesn't", () => {
    let l = type([], typed({ at: now - 2 * D }), now, { key: "k", est: 6 });
    l = edit(
      l,
      "k",
      undefined,
      typed({ name: "Blue Ring", at: now - 2 * D }),
      now,
    );
    expect(l[0]).toMatchObject({ name: "Blue Ring", pricedAt: now - 2 * D });
    l = edit(
      l,
      "k",
      undefined,
      typed({ amount: 4, ex: 4, at: now - 2 * D }),
      now,
    );
    expect(l[0]).toMatchObject({ amount: 4, pricedAt: now, at: now - 2 * D });
    expect(l[0].tried).toHaveLength(1);
  });
  it("puts a sale right, and never sells before it was listed", () => {
    let l = sell(see([], ring(20), now - 3 * D), "ring", now, true);
    l = edit(l, "ring", now, typed({ soldAt: now - 5 * D }), now);
    expect(l[0].at).toBeLessThanOrEqual(l[0].soldAt!);
    expect(l[0].exact).toBeUndefined();
    expect(l[0].amount).toBe(5);
  });
  it("removes and brings back", () => {
    const l = type([], typed({ soldAt: now }), now);
    const none = erase(l, l[0].key, now);
    expect(none).toEqual([]);
    expect(restore(none, l[0])).toEqual(l);
    expect(restore(l, l[0])).toEqual(l);
  });
  it("finds sales by name, type, day and price", () => {
    let l: Sale[] = [];
    const add = (name: string, ex: number, days: number, league?: string) =>
      (l = type(
        l,
        typed({ name, kind: guessKind(name), ex, soldAt: now - days * D }),
        now + l.length,
        { league },
      ));
    add("Doom Loop, Sapphire Ring", 20, 1, "A");
    add("Ventor's Gamble", 90, 3, "A");
    add("Heavy Belt", 21, 10, "B");
    add("Obsidian Dagger", 5, 40);
    const all = {
      text: "",
      kind: "" as const,
      since: 0,
      league: "",
      by: "newest" as const,
    };
    const names = (f: object) =>
      findSold(l, { ...all, ...f }).map((s) => s.name);
    expect(names({ text: "sapph loop" })).toEqual(["Doom Loop, Sapphire Ring"]);
    expect(names({ text: "ventors" })).toEqual(["Ventor's Gamble"]);
    expect(names({ kind: "jewellery" })).toHaveLength(2);
    expect(names({ since: now - 7 * D })).toHaveLength(2);
    expect(names({ league: "A" })).toHaveLength(3);
    expect(names({ by: "dearest" })[0]).toBe("Ventor's Gamble");
    expect(names({ by: "cheapest" })[0]).toBe("Obsidian Dagger");
    const sum = takings(findSold(l, all));
    expect(sum).toMatchObject({ count: 4, ex: 136 });
    expect(sum.kinds.reduce((a, k) => a + k.count, 0)).toBe(4);
  });
  it("copies a table that a spreadsheet can't run", () => {
    const l = type([], typed({ name: "=1+1\tx", soldAt: now }), now);
    const [head, row] = asTable(l).split("\n");
    expect(row.split("\t")).toHaveLength(head.split("\t").length);
    expect(row).toContain("'=1+1 x");
  });
  it("guesses the type from the name", () => {
    expect(guessKind("Quill Rain Shortbow Quiver")).toBe("weapon");
    expect(guessKind("Time-Lost Sapphire")).toBe("jewel");
    expect(guessKind("Sapphire Ring")).toBe("jewellery");
    expect(guessKind("Waystone (Tier 15)")).toBe("map");
    expect(guessKind("Divine Orb")).toBe("other");
  });
});
