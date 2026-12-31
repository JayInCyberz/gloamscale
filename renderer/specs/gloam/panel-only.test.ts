import { expect, it } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import { suggest } from "@/web/gloam/suggest";

/** read from the character panel, with no gear known */
const panel = (res: [number, number, number, number], level = 84) => {
  const cfg = defaultGloam();
  const [fire, cold, lightning, chaos] = res;
  Object.assign(cfg, { level, budgetEx: 20 });
  cfg.res = { fire, cold, lightning, chaos };
  return cfg;
};
it("has advice for a character known only by its panel", () => {
  const steps = suggest(panel([38, 41, 2, 16]), (n) =>
    /^Greater .* Rune$/.test(n) ? 0.5 : null,
  );
  expect(steps[0]).toMatchObject({
    title: "Put 3 Greater Storm Runes in your armour",
    count: 3,
    gains: [{ el: "lightning", from: 2, to: 56 }],
  });
  expect(steps[0].because).toContain("From 2% to 56%");
  const gear = steps.filter((s) => s.want);
  expect(gear[0].title).toMatch(/^Look for a ring with /);
  expect(gear.map((s) => s.want!.slot)).toEqual(["Left ring", "Belt"]);
});
it("says nothing when all is on target, or nothing is known", () => {
  expect(suggest(panel([75, 75, 75, 40]))).toEqual([]);
  expect(suggest(defaultGloam())).toEqual([]);
});
