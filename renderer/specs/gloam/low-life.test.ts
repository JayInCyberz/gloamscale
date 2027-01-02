import { expect, it } from "vitest";
import { defaultGloam, type GloamConfig } from "@/web/gloam/config";
import { lowLife } from "@/web/gloam/low-life";

it("says when a support waits for Low Life, and how the build gets there", () => {
  const cfg = defaultGloam();
  expect(lowLife(cfg, "Execute II")).toBe("");
  expect(lowLife(cfg, "Direstrike II")).toMatch(/^It only works .* or less\.$/);
  const belt = { slot: "Belt", name: "Coward's Legacy", base: "Mail Belt" };
  cfg.guide = {
    gearSets: [{ title: "", gear: [belt], unread: [] }],
    gearPick: 0,
  } as unknown as GloamConfig["guide"];
  expect(lowLife(cfg, "Execute III")).toMatch(
    /^Half .* Coward's Legacy, which/,
  );
  // with the piece on it always works
  const text = "You count as on Low Life\n";
  cfg.worn = [{ slot: "Belt", name: "Some Belt", mods: [], text }];
  expect(lowLife(cfg, "Direstrike II")).toBe("");
  cfg.worn[0].text = "You count as on Low Life while at 35% of maximum Mana";
  expect(lowLife(cfg, "Direstrike II")).not.toBe("");
});
