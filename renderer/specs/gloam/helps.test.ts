import { beforeAll, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam, evaluateFit } from "@/web/gloam/build";
import { modRows } from "@/web/gloam/sheet";
import { setTiers } from "@/web/gloam/tiers";

beforeAll(async () => {
  setupTests();
  await init("en");
  setTiers(JSON.parse(readFileSync("public/data/gloam/tiers.json", "utf8")));
});
const gloves = () =>
  parseClipboard(
    `Item Class: Gloves\nRarity: Rare\nDusk Grip\nSpiral Wraps\n--------\nItem Level: 82\n--------\n{ Prefix Modifier "Prime" (Tier: 3) }\n+95(85-99) to maximum Life\n{ Desecrated Suffix Modifier "of Amanamu" (Tier: 1) }\n18(10-20)% increased Glory generation`,
  )._unsafeUnwrap();

it("says what a mod does for a skill of yours when no number shows it", () => {
  const cfg = defaultGloam();
  const rows = (...names: string[]) => {
    cfg.readSkills = names.map(
      (name) => ({ name, level: 15, supports: [] }) as never,
    );
    return modRows(gloves(), cfg, evaluateFit(gloves(), cfg));
  };
  expect(rows("Eclipse").map((r) => r.helps)).toEqual([
    "",
    "fills Eclipse sooner",
  ]);
  expect(rows("Ice Nova")[1].helps).toBe("");
});
