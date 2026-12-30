import { describe, expect, it } from "vitest";
import {
  drop,
  howLong,
  nudge,
  see,
  sell,
  soldSince,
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
