import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";

const data = resolve(__dirname, "../../public/data");
const unique = (kind: string, name: string, base: string, line: string) =>
  parseClipboard(
    `Item Class: ${kind}\nRarity: Unique\n${name}\n${base}\n--------\nItem Level: 80\n--------\n{ Unique Modifier }\n${line}\n`,
  );

beforeAll(async () => {
  setupTests();
  await init("en");
});

describe("unique items", () => {
  it("all have a name, in every language, and none is a placeholder", () => {
    for (const lang of readdirSync(data)) {
      let text: string;
      try {
        text = readFileSync(resolve(data, lang, "items.ndjson"), "utf-8");
      } catch {
        continue;
      }
      const rows = text
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l));
      const wrong = rows.filter(
        (r) => !r.name || !r.refName || r.refName === "INCOMPLETE",
      );
      expect(wrong, lang).toEqual([]);
    }
  });
  it("are read by the name they have in the game", () => {
    for (const [kind, name, base] of [
      ["Belts", "Molten Tenet", "Plate Belt"],
      ["Rings", "Eshtera's Path", "Ring"],
      ["Body Armours", "Vow of Naoma", "Runemastered Wayfarer Jacket"],
      // the trade site knows these by the name they have now
      ["Belts", "Byrnabas", "Wide Belt"],
      ["Spears", "Splinter of Lorrata", "Hardwood Spear"],
      ["Body Armours", "The Road Warrior", "Raider Plate"],
    ]) {
      const item = unique(kind, name, base, "+20 to Strength");
      expect(item.isOk(), name).toBe(true);
      expect(item._unsafeUnwrap().info.refName).toBe(name);
    }
  });
  it("have lines that are written otherwise than in the list", () => {
    for (const line of [
      "+1 to Armour per Strength",
      "-1.5 seconds to Minion Revival timer when you cast Bunkerbuster",
      "Take Physical Damage equal to 8% of your maximum Life when you use an Attack \n Physical damage taken this way causes Blood Loss",
    ]) {
      const item = unique("Belts", "Molten Tenet", "Plate Belt", line);
      expect(item._unsafeUnwrap().unknownModifiers, line).toEqual([]);
    }
  });
});
