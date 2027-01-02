import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FARMS,
  goodsMoved,
  rankFarms,
  sellsNow,
  SOURCES,
} from "@/web/gloam/farms";

const farm = FARMS.find((f) => f.id === "essence")!;
const logged = Date.parse(SOURCES[farm.sources[0]].date);
const after = (days: number) => logged + days * 86400e3 + 3600e3;
const row = (name: string, points: Array<number | null>, volume = 1) => ({
  name,
  points,
  volume,
});

afterEach(() => vi.useRealTimers());

describe("what a farm sells, since its income was logged", () => {
  const rows = [
    row("Greater Essence of the Body", [0, 10, 20, 30, 0, -10, -20], 3),
    row("Lesser Essence of Haste", [0, 0, 0, 0, 0, 0, null], 9),
    row("Divine Orb", [0, 0, 0, 0, 0, 0, 0], 99),
  ];
  it("compares today with the day it was written", () => {
    // two days ago it stood at 0, now at -20
    expect(goodsMoved(farm, rows, after(2))).toBeCloseTo(-0.2);
    expect(goodsMoved(farm, rows, after(3))).toBeCloseTo(80 / 130 - 1);
    // older than the history: its first day
    expect(goodsMoved(farm, rows, after(40))).toBeCloseTo(-0.2);
  });
  it("lets what is traded more count for more", () => {
    const two = [
      row("Essence of Ice", [0, 0, 0, 0, 0, 0, -50], 9),
      row("Essence of Ruin", [0, 0, 0, 0, 0, 0, 100], 1),
    ];
    expect(goodsMoved(farm, two, after(1))!).toBeLessThan(-0.4);
  });
  it("keeps quiet about small moves, and about the day itself", () => {
    const calm = [row("Essence of Ice", [0, 0, 0, 0, 0, 0, 8])];
    expect(goodsMoved(farm, calm, after(1))).toBeNull();
    expect(goodsMoved(farm, rows, after(0))).toBeNull();
    expect(goodsMoved(farm, [], after(2))).toBeNull();
  });
  it("puts the farms in order by what they bring now", () => {
    vi.useFakeTimers({ now: after(2) });
    const order = (rows: Parameters<typeof goodsMoved>[1]) =>
      rankFarms({
        tier: 15,
        res: { fire: 75, cold: 75, lightning: 75, chaos: 60 },
        budgetEx: 1e6,
        toEx: (n) => n,
        rows,
      });
    const was = order([]);
    const place = (l: typeof was, id: string) =>
      l.findIndex((p) => p.farm.id === id);
    expect(was[place(was, "breach")].rate).toBe(27.8);
    // catalysts fell to a fifth: the Depths and Ritual pay more now
    const now = order([row("Flesh Catalyst", [0, 0, 0, 0, 0, 0, -80])]);
    const breach = now[place(now, "breach")];
    // half of its income is catalysts
    expect(breach.rate).toBe(16.7);
    expect(place(now, "breach")).toBeGreaterThan(place(now, "ritual"));
  });
});

describe("what pays of a farm's goods now", () => {
  const good = (name: string, value: number, volume = 50) => ({
    name,
    value,
    volume,
  });
  it("names the dearest first and counts what isn't worth a listing", () => {
    const got = sellsNow(
      farm,
      [
        good("Essence of Ruin", 0.004),
        good("Essence of Horror", 1.2),
        good("Greater Essence of Opulence", 0.07),
        // one odd sale
        good("Essence of Command", 30, 0.1),
        good("Divine Orb", 1),
      ],
      340,
    );
    expect(got.best.map((g) => g.name)).toEqual([
      "Essence of Horror",
      "Greater Essence of Opulence",
    ]);
    expect(got.scraps).toBe(1);
  });
  it("leaves the Abyss's omens out of Ritual", () => {
    const ritual = FARMS.find((f) => f.id === "ritual")!;
    const names = ["Omen of Light", "Omen of Whittling", "Omen of the Liege"];
    expect(
      sellsNow(
        ritual,
        names.map((n) => good(n, 5)),
        340,
      ).best.map((g) => g.name),
    ).toEqual(["Omen of Whittling"]);
  });
});
