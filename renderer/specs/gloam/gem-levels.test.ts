import fs from "fs";
import path from "path";
import { beforeAll, expect, it } from "vitest";
import {
  eclipseGains,
  eclipseLasts,
  levelData,
  levelSays,
  sayLevels,
} from "@/web/gloam/gem-levels";
import { defaultGloam } from "@/web/gloam/config";

beforeAll(() => {
  levelData.value = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "../../public/data/gloam/gem-levels.json"),
      "utf8",
    ),
  );
});

it("says what a level changes in the game's own words", () => {
  expect(levelSays("Ghost Dance", 13, 19)).toEqual([
    "Gain a Ghost Shroud every 10.2 seconds (now 10.8)",
  ]);
  expect(levelSays("Ghost Dance", 13, 13)).toEqual([]);
  expect(levelSays("No such gem", 1, 20)).toEqual([]);
  // no numbers past the last level it knows
  expect(levelSays("Ghost Dance", 13, 60)).toEqual([]);
});

it("knows how long Eclipse lasts", () => {
  // free for 3 seconds, then 8 a second, 16, 24 ...: 30 are gone in about 2
  expect(eclipseLasts(30, 13)).toBeCloseTo(4.92, 2);
  expect(eclipseLasts(60, 13)! - eclipseLasts(30, 13)!).toBeCloseTo(1.08, 2);
  const cfg = defaultGloam();
  expect(eclipseGains(cfg, 13, 19)).toBeCloseTo(0.1, 2);
  expect(sayLevels(cfg, "Eclipse", 13, 19)).toBe(
    "At level 19: After the first 3 seconds, drains 7.4 Darkness per second, increasing by 100% each second (now 8). Costs 107 Mana (now 65). So it lasts about 0.1 seconds longer with your 30 maximum Darkness.",
  );
});
