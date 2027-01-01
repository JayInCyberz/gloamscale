import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import {
  gearOn,
  keptUp,
  GEAR_MS,
  moveTo,
  startGear,
  stillToRead,
  takeIn,
  takeJewel,
} from "@/web/gloam/gear-read";
import { wornFrom } from "@/web/gloam/build";
import { jewelFit } from "@/web/gloam/jewel-gains";
import { defaultGloam, type WornItem } from "@/web/gloam/config";

const text = (kind: string, name: string, base: string, mods: string) =>
  `Item Class: ${kind}
Rarity: Rare
${name}
${base}
--------
Item Level: 70
--------
${mods}`;
const read = (t: string) => parseClipboard(t)._unsafeUnwrap();
const ring = (name: string, n: number) =>
  read(text("Rings", name, "Ruby Ring", `+${n} to maximum Life`));
const dagger = (name: string, n: number) =>
  read(text("Daggers", name, "Glass Shank", `+${n} to Dexterity`));

beforeAll(async () => {
  setupTests();
  await init("en");
});

describe("reading your gear in", () => {
  const all = (items: ReturnType<typeof read>[], worn: WornItem[] = []) => {
    let state = { worn, read: startGear("main", worn, 0) };
    const said = items.map((i) => {
      const t = takeIn(i, state.worn, state.read, 1000);
      if (t.worn && t.read) state = { worn: t.worn, read: t.read };
      return t.say;
    });
    return { ...state, said };
  };

  it("puts each piece in the next free slot of its kind", () => {
    const r = all([
      ring("Grim Loop", 20),
      ring("Grim Loop", 20),
      ring("Dire Turn", 30),
      ring("Rune Knot", 40),
      dagger("Foe Bite", 10),
      dagger("Foe Thorn", 11),
      dagger("Foe Edge", 12),
    ]);
    expect(r.said).toEqual([
      "Read in: Left ring",
      "Read already: Left ring",
      "Read in: Right ring",
      "These slots are read in already",
      "Read in: Set I main hand",
      "Read in: Set I off hand",
      "Read in: Set II main hand",
    ]);
    expect(r.worn.map((w) => w.name)).toContain("Foe Edge");
    expect(stillToRead(r.read)).toHaveLength(6);
  });

  it("replaces what was there before, and keeps it to put back", () => {
    const before = all([ring("Old Loop", 5)]).worn;
    const r = all([ring("New Loop", 25)], before);
    expect(r.worn.map((w) => w.name)).toEqual(["New Loop"]);
    expect(r.read.before[0].name).toBe("Old Loop");
  });

  it("knows a bow needs the main hand, whatever the class", () => {
    const bow = read(
      text("Bows", "Doom Song", "Crude Bow", "+12 to Dexterity"),
    );
    expect(all([bow]).said).toEqual(["Read in: Set I main hand"]);
  });

  it("moves a piece to the hand it is really in", () => {
    const r = all([dagger("Foe Bite", 10), dagger("Foe Thorn", 11)]);
    const swap = moveTo(r.worn, r.read, "Set I off hand", "Set I main hand");
    const at = (w: WornItem[], s: string) => w.find((x) => x.slot === s)?.name;
    expect(at(swap.worn, "Set I main hand")).toBe("Foe Thorn");
    expect(at(swap.worn, "Set I off hand")).toBe("Foe Bite");
    const away = moveTo(r.worn, r.read, "Set I off hand", "Set II main hand");
    expect(at(away.worn, "Set II main hand")).toBe("Foe Thorn");
    expect(away.read.took).toEqual(["Set I main hand", "Set II main hand"]);
  });

  it("ends by itself, and is for one character", () => {
    const r = startGear("main", [], 0);
    expect(gearOn(r, "main", GEAR_MS - 1)).toBe(true);
    expect(gearOn(r, "main", GEAR_MS)).toBe(false);
    expect(gearOn(r, "other", 1)).toBe(false);
  });
});

describe("a piece you wear that you crafted on", () => {
  const loop = (mods: string, name = "Grim Loop") =>
    read(
      text(
        "Rings",
        name,
        "Ruby Ring",
        mods.replace(/^/gm, '{ Suffix Modifier "X" (Tier: 3) }\n'),
      ),
    );
  const cfg = () => ({
    ...defaultGloam(),
    res: { fire: 38, cold: 41, lightning: 2, chaos: 16 },
    worn: takeIn(
      loop("+40 to maximum Life"),
      [],
      startGear("main", [], 0),
      1000,
    ).worn!,
  });
  it("is taken over with what it brought", () => {
    const next = keptUp(
      loop("+40 to maximum Life\n+30% to Lightning Resistance"),
      cfg(),
    )!;
    expect(next.slot).toBe("Left ring");
    expect(next.worn).toHaveLength(1);
    expect(next.worn[0].mods).toHaveLength(2);
    expect(next.gain.survival).toBeGreaterThan(0.03);
    expect(next.res.lightning).toBe(32);
    expect(next.res.fire).toBe(38);
  });
  it("is left alone when nothing changed or it isn't yours", () => {
    expect(keptUp(loop("+40 to maximum Life"), cfg())).toBeNull();
    expect(keptUp(loop("+80 to maximum Life", "Dire Turn"), cfg())).toBeNull();
  });
});

describe("reading your jewels in", () => {
  const jewel = (name: string, ...mods: string[]) =>
    read(
      text(
        "Jewels",
        name,
        "Ruby",
        mods.map((m) => `{ Prefix Modifier "X" (Tier: 1) }\n${m}`).join("\n"),
      ),
    );
  const good = () => jewel("Bright Eye", "12% increased Attack Damage");
  const blind = () => jewel("Odd Eye", "15% increased Warcry Speed");
  const me = () => {
    const cfg = defaultGloam();
    cfg.worn = [wornFrom(dagger("Foe Bite", 10), "Set I main hand")];
    return cfg;
  };
  const readIn = (...items: ReturnType<typeof read>[]) => {
    const old = [
      { node: 0, name: "Old", base: "Ruby", rarity: "Rare", lines: ["x"] },
    ];
    let jewels = old;
    let state = startGear("main", [], 0, old);
    const said = items.map((i) => {
      const t = takeJewel(i, jewels, state, 1000);
      if (t.jewels && t.read) [jewels, state] = [t.jewels, t.read];
      return t.say;
    });
    return { jewels, state, said };
  };

  it("clears the old ones with the first and takes none twice", () => {
    const r = readIn(good(), good(), blind());
    expect(r.said).toEqual([
      "Read in: jewel 1",
      "Read already: this jewel",
      "Read in: jewel 2",
    ]);
    expect(r.jewels.map((j) => j.name)).toEqual(["Bright Eye", "Odd Eye"]);
    expect(r.state.jewelsBefore?.[0].name).toBe("Old");
    expect(r.state.at).toBe(1000);
  });
  it("holds a new one against the weakest it can judge", () => {
    const cfg = me();
    const flat = jewel("Small Eye", "3% increased Attack Damage");
    expect(jewelFit(cfg, good())).toMatchObject({ weakest: null, first: true });
    cfg.readJewels = readIn(flat, blind()).jewels;
    const fit = jewelFit(cfg, good())!;
    expect(fit.weakest?.jewel.name).toBe("Small Eye");
    expect(fit).toMatchObject({ better: true, first: false, blind: 1 });
    expect(jewelFit(cfg, flat)).toMatchObject({ own: true, better: false });
    cfg.readJewels = readIn(good()).jewels;
    expect(jewelFit(cfg, flat)).toMatchObject({ better: false, first: false });
  });
});
