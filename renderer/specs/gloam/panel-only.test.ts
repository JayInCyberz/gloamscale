import { expect, it } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import { resNeeds, ringFor, suggest } from "@/web/gloam/suggest";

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
it("puts the resistance you need most first, and starts a ring from it", () => {
  expect(resNeeds(panel([38, 41, 2, 16]))[0]).toBe("lightning");
  expect(ringFor(panel([38, 41, 2, 16]))).toBe("Topaz Ring");
  expect(ringFor(panel([20, 75, 75, 40]))).toBe("Ruby Ring");
  // one or two short is on target
  expect(resNeeds(panel([74, 75, 73, 40]))).toEqual([]);
  expect(ringFor(defaultGloam())).toBe("Sapphire Ring");
});
it("keeps its advice for the slots that aren't saved yet", () => {
  const cfg = panel([38, 41, 2, 16]);
  const wear = (slot: string) =>
    ({ slot, name: slot, base: "", mods: [], rarity: "Unique" }) as never;
  cfg.worn = ["Left ring", "Boots", "Gloves", "Helmet"].map(wear);
  const price = (n: string) => (/^Greater .* Rune$/.test(n) ? 0.5 : null);
  const steps = suggest(cfg, price);
  const rune = steps.find((s) => s.id.startsWith("rune-Armour"))!;
  // only the body armour is unseen, and it has two sockets
  expect(rune.title).toBe("Put 2 Greater Storm Runes in your body armour");
  expect(rune.why).toContain("your body armour. In a full one");
  const wants = steps.flatMap((s) => (s.want ? [s.want.slot] : []));
  expect(wants).toContain("Right ring");
  expect(wants).toContain("Belt");
  // read in by a code, a slot that isn't there is empty and not unseen
  cfg.character = { level: 84, skills: [], unread: [], stats: {} } as never;
  expect(suggest(cfg, price).some((s) => s.id.startsWith("rune-Armour"))).toBe(
    false,
  );
});
