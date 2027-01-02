import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { defaultGloam } from "@/web/gloam/config";
import { quietRunes } from "@/web/gloam/quiet-runes";

beforeAll(async () => {
  setupTests();
  await init("en");
});
const me = (...names: string[]) => {
  const cfg = defaultGloam();
  cfg.level = 85;
  cfg.readSkills = names.map(
    (name) => ({ name, level: 15, supports: [] }) as never,
  );
  return cfg;
};

describe("runes that no number shows", () => {
  it("puts those made for the build first, with what they do", () => {
    const list = quietRunes(
      me("Eclipse", "Shroud", "Assassin's Mark", "Blade of Night"),
      (n) => (n === "Rune of Renown" ? 80 : 5),
    );
    const names = list.map((r) => r.rune);
    expect(names).toContain("Quipolatl's Thesis");
    expect(names.indexOf("Rune of Renown")).toBeLessThan(
      names.indexOf("Farrul's Rune of the Chase"),
    );
    expect(list.find((r) => r.rune === "Rune of Renown")).toMatchObject({
      does: "50% increased Glory generation",
      ex: 80,
      why: "Glory fills 50% faster, so Eclipse is back sooner.",
    });
  });
  it("leaves out what the build has no use for or has in already", () => {
    const plain = quietRunes(me("Ice Nova"), () => null).map((r) => r.rune);
    expect(plain).not.toContain("Rune of Renown");
    expect(plain).toContain("Rune of Liberation");
    const cfg = me("Eclipse");
    cfg.worn = [
      {
        slot: "Gloves",
        name: "X",
        mods: [],
        category: "Gloves",
        text: "50% increased Glory generation (rune)",
      } as never,
    ];
    expect(quietRunes(cfg, () => null).map((r) => r.rune)).not.toContain(
      "Rune of Renown",
    );
  });
});
