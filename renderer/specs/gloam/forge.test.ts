import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { slotsFor } from "@/web/gloam/build";
import { defaultGloam } from "@/web/gloam/config";
import {
  baseIn,
  costOf,
  forgedText,
  forgedUnique,
  forgeOf,
  sayCosts,
  sayForm,
  sayTrade,
  uniqueForges,
} from "@/web/gloam/forge";
import { setPieceData, uniqueNamed } from "@/web/gloam/pieces";
import { pobItem } from "@/web/gloam/pob-write";
import { textsFor } from "@/web/gloam/unique-fit";

beforeAll(async () => {
  setupTests();
  await init("en");
  setPieceData(
    JSON.parse(
      readFileSync(
        resolve(__dirname, "../../public/data/gloam/pieces.json"),
        "utf-8",
      ),
    ),
  );
});

it("knows what the Verisium Anvil gives and takes", () => {
  const low = forgeOf("Spiral Wraps")!;
  expect(low).toMatchObject({ metal: "Verisium", amount: 60, free: true });
  expect(low.then[3]).toBe(24);
  const high = forgeOf("Abyssal Cuirass")!;
  expect(high.free).toBe(false);
  expect(sayTrade(high)).toBe("armour 570 to 248");
  expect(high.then[3]).toBe(301);
  expect(forgeOf("Sacrificial Regalia")!.metal).toBe("Exceptional Verisium");
  // weapons and jewellery can't be forged, nor what is forged already
  expect(forgeOf("Crescent Dagger")).toBeNull();
  expect(forgeOf("Ruby Ring")).toBeNull();
  expect(forgeOf("Runeforged Spiral Wraps")).toBeNull();
});
it("puts the piece on its new base and drops the old sums", () => {
  const text =
    "Rarity: Rare\nDusk Grip\nSpiral Wraps\n--------\nEvasion Rating: 120\nEnergy Shield: 60 (augmented)\n--------\n+10 to maximum Life";
  expect(forgedText(text, "Spiral Wraps")).toBe(
    "Rarity: Rare\nDusk Grip\nRuneforged Spiral Wraps\n--------\n--------\n+10 to maximum Life",
  );
});
it("remakes a unique with its Crest, one way or several", () => {
  const [bite, ...more] = uniqueForges("Winter's Bite", "Glass Shank");
  expect(more).toEqual([]);
  expect(sayForm(bite)).toBe(
    "physical damage 4-7 to none, cold damage none to 30-56",
  );
  expect(sayCosts(bite)).toBe("Olroth's Crest of the Sun, 3,000 Verisium");
  const price = (n: string) => (n === "Verisium" ? 0.01 : 20);
  expect(costOf(bite, price)).toBe(50);
  expect(costOf(bite, () => null)).toBeNull();
  expect(uniqueForges("Agnar", "Vampiric Longsword")).toHaveLength(4);
  // forged once, and again
  expect(
    uniqueForges("Brynhand's Mark", "Runeforged Wooden Club")[0].base,
  ).toBe("Runemastered Wooden Club");
  expect(uniqueForges("Headhunter", "Heavy Belt")).toEqual([]);
});
it("writes the remade unique for the engine", () => {
  const text =
    "Item Class: Shields\nRarity: Unique\nSvalinn\nCrucible Tower Shield\n--------\nArmour: 145\n--------\nItem Level: 80\n--------\n+30% to Fire Resistance";
  expect(baseIn(text)).toBe("Crucible Tower Shield");
  const form = uniqueForges("Svalinn", baseIn(text)).find((f) =>
    f.adds.some((l) => l.includes("taken from Mana")),
  )!;
  const made = forgedUnique(text, baseIn(text), form);
  expect(made).toContain("\nRunemastered Crucible Tower Shield\n");
  expect(made).toContain(
    "20% of Damage is taken from Mana before Life (implicit)",
  );
  expect(made).not.toContain("Armour: 145");
  expect(pobItem(made)).toContain("Base Type Id: Metadata/Items/Armours/");
});
it("reads a remade unique as a piece of its own", () => {
  const u = uniqueNamed("Goldrim")!;
  const [form] = uniqueForges(u.name, u.base);
  const text = forgedUnique(textsFor(u)!, u.base, form);
  const item = parseClipboard(text)._unsafeUnwrap();
  expect(item.info.refName).toBe("Goldrim");
  expect(slotsFor(item, defaultGloam())).toContain("Helmet");
});
