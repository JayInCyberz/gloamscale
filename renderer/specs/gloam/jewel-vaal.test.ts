import { expect, it, vi } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import { rankJewelVaal, tryYugul } from "@/web/gloam/jewel-vaal";

// 1% for each point of cold resistance, 3% for the crit mod, nothing else
vi.mock("@/web/gloam/line-gains", async (real) => ({
  ...(await real<object>()),
  linesWorth: (_: unknown, [line]: string[]) => ({
    damage: line.includes("Critical") ? 0.03 : 0,
    survival: /Cold Res/.test(line) ? Number(/\d+/.exec(line)![0]) / 100 : 0,
  }),
}));

const jewel = (enchant: string) => ({
  rawText: `Item Class: Jewels\nRarity: Rare\nGale Shine\nEmerald\n--------\nItem Level: 80\n--------\n${enchant} (enchant)\n--------\n{ Prefix Modifier "X" (Tier: 1) }\n12(8-15)% increased Evasion Rating\n{ Suffix Modifier "Z" (Tier: 1) }\n15(10-20)% increased Critical Damage Bonus\n--------\nCorrupted`,
});

it("ranks what a Vaal Orb can put on a jewel", () => {
  const { rows, left } = rankJewelVaal(defaultGloam());
  expect(left).toBe(0);
  expect(rows.map((r) => r.line)).toEqual(["+(5-10)% to Cold Resistance"]);
  expect(rows[0].to).toBe("+(15-20)% to Cold Resistance");
});
it("weighs a raised enchantment against the mod that goes", () => {
  const { rows } = tryYugul(
    defaultGloam(),
    jewel("+8(5-10)% to Cold Resistance"),
  );
  expect(rows).toHaveLength(1);
  // 8 becomes 17 or 18, and the crit mod goes half of the time
  expect(rows[0].of).toBe(2);
  expect(rows[0].better).toBe(1);
  expect(rows[0].worst.mod).toContain("Critical Damage Bonus");
  expect(rows[0].mean).toBeGreaterThan(0.07);
});
it("finds nothing to raise in an immunity", () => {
  expect(tryYugul(defaultGloam(), jewel("Cannot be Blinded")).rows).toEqual([]);
});
