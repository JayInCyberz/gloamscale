import { describe, expect, it } from "vitest";
import {
  mapPower,
  nextBattles,
  trip,
  warlordPays,
  winsToFloor,
} from "@/web/gloam/war";

describe("the castle war in numbers", () => {
  it("works out the next enemy as in PoExile's example", () => {
    const five = Array(5).fill(30000);
    expect(nextBattles(five)[0]).toMatchObject({ enemy: 15000, least: 10000 });
    const two = [...five, 10000];
    expect(nextBattles(two)[0]).toMatchObject({ enemy: 13000, least: 8667 });
    expect(nextBattles([...two, 8666])[0].enemy).toBe(10867);
    expect(nextBattles([])).toEqual([]);
  });
  it("knows when enemies get no weaker", () => {
    const [plain, flames] = nextBattles([1200]);
    expect([plain.enemy, plain.least]).toEqual([1800, 1200]);
    expect([flames.enemy, flames.least]).toEqual([2700, 1800]);
    expect(winsToFloor([1200])).toBe(0);
    const wins = winsToFloor(Array(5).fill(30000));
    expect(wins).toBeGreaterThan(5);
    expect(wins).toBeLessThan(20);
  });
  it("gives a commander the Power players counted", () => {
    expect(mapPower(15, 0, 0)).toBe(1219);
    expect(mapPower(16, 0, 0)).toBe(1256);
    expect(mapPower(15, 90, 0)).toBe(2316);
    expect(mapPower(15, 80, 5)).toBe(2804);
    const t = trip({ tier: 15, drop: 80, mods: 5, maps: 10 });
    expect(t).toMatchObject({ power: 28040, gold: 280400, hours: 6 });
  });
  it("puts the Warlord that pays most first", () => {
    const ex: Record<string, number> = {
      "Sevira's First Signet": 300,
      "Sevira's Third Signet": 900,
      "Bloodvial of Komaki": 180,
    };
    const pays = warlordPays((n) => ex[n]);
    expect(pays.map((w) => [w.name, w.ex])).toEqual([
      ["Laukoto", 1080],
      ["Eldra", 300],
      ["Rithva", null],
    ]);
  });
});
