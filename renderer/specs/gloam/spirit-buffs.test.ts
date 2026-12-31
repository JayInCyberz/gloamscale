import { expect, it } from "vitest";
import { lacksFor } from "@/web/gloam/spirit-buffs";
import { SKILL_ROWS } from "@/web/gloam/skill-data";

const skill = (name: string) => ({
  name,
  level: 1,
  quality: 0,
  supports: [],
  sets: [1],
});
const text = (name: string) => SKILL_ROWS[name][3];
it("says what a buff lives off when no skill of yours makes it", () => {
  const mine = [skill("Falling Thunder")];
  expect(lacksFor(text("Scrap Collector"), mine)).toBe("traps or grenades");
  expect(lacksFor(text("Ghost Dance"), mine)).toBe("");
  expect(lacksFor(text("Herald of Ice"), [skill("Ice Nova")])).toBe("");
});
