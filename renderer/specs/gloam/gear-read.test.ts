import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import {
  gearOn,
  inText,
  keptUp,
  GEAR_MS,
  moveTo,
  mustAsk,
  startGear,
  takeMine,
  stillToRead,
  takeIn,
  takeJewel,
} from "@/web/gloam/gear-read";
import { placeAt, type Place, setShown } from "@ipc/doll";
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

  const at = (w: WornItem[], s: string) => w.find((x) => x.slot === s)?.name;

  it("puts each piece in the next free slot when the place says nothing", () => {
    const r = all([
      ring("Grim Loop", 20),
      ring("Grim Loop", 20),
      ring("Dire Turn", 30),
      dagger("Foe Bite", 10),
      dagger("Foe Thorn", 11),
      dagger("Foe Edge", 12),
    ]);
    expect(r.said).toEqual([
      "Read in: Left ring",
      "Read already: Left ring",
      "Read in: Right ring",
      "Read in: Set I main hand",
      "Read in: Set I off hand",
      "Read in: Set II main hand",
    ]);
    expect(stillToRead(r.worn)).toEqual([
      "Helmet",
      "Body armour",
      "Gloves",
      "Boots",
      "Amulet",
      "Belt",
    ]);
    expect(inText(stillToRead(r.worn), 3)).toBe(
      "Helmet, body armour, gloves and 3 more",
    );
  });

  it("goes by the slot the cursor was on", () => {
    const start = startGear("main", [], 0);
    const put = (
      item: ReturnType<typeof read>,
      place: Omit<Place, "where">,
      worn: WornItem[],
    ) => takeIn(item, worn, start, 1, { where: "worn", ...place });
    let worn = put(ring("Grim Loop", 20), { ring: "Right ring" }, []).worn!;
    worn = put(ring("Dire Turn", 20), { ring: "Left ring" }, worn).worn!;
    worn = put(dagger("Foe Bite", 1), { hand: "off", set: 1 }, worn).worn!;
    worn = put(dagger("Foe Edge", 1), { hand: "main", set: 2 }, worn).worn!;
    expect(at(worn, "Right ring")).toBe("Grim Loop");
    expect(at(worn, "Left ring")).toBe("Dire Turn");
    expect(at(worn, "Set I off hand")).toBe("Foe Bite");
    expect(at(worn, "Set II main hand")).toBe("Foe Edge");
    // the same one in another hand: it was wrong before, not there twice
    const moved = put(dagger("Foe Bite", 1), { hand: "main", set: 1 }, worn);
    expect(at(moved.worn!, "Set I main hand")).toBe("Foe Bite");
    expect(at(moved.worn!, "Set I off hand")).toBeUndefined();
    // also when this round had put it there: a rare one is one of a kind
    const again = takeIn(dagger("Foe Bite", 1), moved.worn!, moved.read!, 2, {
      where: "worn",
      hand: "off",
      set: 1,
    });
    expect(again.worn!.filter((w) => w.name === "Foe Bite")).toHaveLength(1);
    // the tabs couldn't be read: set I, unless it is known from set II
    expect(put(dagger("New One", 1), { hand: "main" }, worn).slot).toBe(
      "Set I main hand",
    );
    expect(put(dagger("Foe Edge", 1), { hand: "main" }, worn).slot).toBe(
      "Set II main hand",
    );
  });

  it("replaces what was there before, and keeps it to put back", () => {
    const before = all([ring("Old Loop", 5), ring("Other Loop", 5)]).worn;
    const t = takeIn(
      ring("New Loop", 25),
      before,
      startGear("main", before, 0),
      7,
      { where: "worn", ring: "Left ring" },
    );
    expect(t).toMatchObject({ slot: "Left ring", was: "Old Loop" });
    expect(t.worn!.map((w) => w.name).sort()).toEqual([
      "New Loop",
      "Other Loop",
    ]);
    expect(t.read!.before[0].name).toBe("Old Loop");
    expect(t.read!.changed).toBe(7);
  });

  it("knows a bow needs the main hand, whatever the class", () => {
    const bow = read(
      text("Bows", "Doom Song", "Crude Bow", "+12 to Dexterity"),
    );
    expect(all([bow]).said).toEqual(["Read in: Set I main hand"]);
  });

  it("moves a piece to the hand it is really in", () => {
    const r = all([dagger("Foe Bite", 10), dagger("Foe Thorn", 11)]);
    const swap = moveTo(r.worn, "Set I off hand", "Set I main hand");
    expect(at(swap, "Set I main hand")).toBe("Foe Thorn");
    expect(at(swap, "Set I off hand")).toBe("Foe Bite");
    const away = moveTo(r.worn, "Set I off hand", "Set II main hand");
    expect(at(away, "Set II main hand")).toBe("Foe Thorn");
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

  it("joins those you have and takes none twice", () => {
    const r = readIn(good(), good(), blind());
    expect(r.said).toEqual([
      "Read in: jewel 2",
      "Read already: this jewel",
      "Read in: jewel 3",
    ]);
    expect(r.jewels.map((j) => j.name)).toEqual([
      "Old",
      "Bright Eye",
      "Odd Eye",
    ]);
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
    expect(fit).toMatchObject({ better: true, first: false, blind: 2 });
    expect(jewelFit(cfg, flat)).toMatchObject({ own: true, better: false });
    cfg.readJewels = readIn(good()).jewels;
    expect(jewelFit(cfg, flat)).toMatchObject({ better: false, first: false });
  });
});

describe("one press on what is yours", () => {
  const worn: Place = { where: "worn" };
  it("starts a round by itself and keeps it while you go on", () => {
    const cfg = defaultGloam();
    const one = takeMine(dagger("Foe Bite", 1), cfg, worn, 1000);
    expect(one).toMatchObject({ kind: "pieces", ok: true });
    Object.assign(cfg, one.now);
    Object.assign(cfg, takeMine(ring("Grim Loop", 2), cfg, worn, 2000).now);
    expect(cfg.worn).toHaveLength(2);
    expect(cfg.gearRead).toMatchObject({ from: 1000, before: [] });
    const later = 2000 + GEAR_MS;
    Object.assign(cfg, takeMine(ring("Dire Turn", 2), cfg, worn, later).now);
    expect(cfg.gearRead!.before).toHaveLength(2);
    expect(cfg.gearRead!.took).toEqual(["Right ring"]);
  });
  it("moves your panel's numbers with a piece you crafted on", () => {
    const loop = (mods: string) =>
      read(
        text(
          "Rings",
          "Grim Loop",
          "Ruby Ring",
          `{ Suffix Modifier "X" (Tier: 3) }\n${mods}`,
        ),
      );
    const cfg = defaultGloam();
    cfg.res = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
    Object.assign(cfg, takeMine(loop("+40 to maximum Life"), cfg, worn).now);
    expect(cfg.res.lightning).toBe(2);
    const t = takeMine(loop("+30% to Lightning Resistance"), cfg, worn);
    expect(t.now.res?.lightning).toBe(32);
    expect(t.was).toBeUndefined();
  });
  it("asks about what lies in your bag or stash", () => {
    const jewel = read(text("Jewels", "Odd Eye", "Ruby", "x"));
    const asks = (i: ReturnType<typeof read>) =>
      (["worn", "bag", "else"] as const).map((where) => mustAsk(i, { where }));
    expect(asks(ring("Grim Loop", 1))).toEqual([false, true, true]);
    expect(asks(jewel)).toEqual([false, true, false]);
  });
  it("leaves jewels to a build code that has them", () => {
    const cfg = defaultGloam();
    cfg.character = { jewels: [] } as never;
    const t = takeMine(read(text("Jewels", "A B", "Ruby", "x")), cfg, worn);
    expect(t).toMatchObject({ ok: false, now: {} });
  });
});

describe("where the cursor is in the inventory", () => {
  // pixels on a 3840 x 2160 screen, read off Jay's screenshots
  const on = (x: number, y: number) =>
    placeAt({ x: x / 3840, y: y / 2160 }, 16 / 9);
  it("knows each slot", () => {
    expect(on(2755, 455)).toMatchObject({ hand: "main", other: false });
    expect(on(3580, 455)).toMatchObject({ hand: "off", other: false });
    expect(on(2585, 345)).toMatchObject({ hand: "main", other: true });
    expect(on(3750, 345)).toMatchObject({ hand: "off", other: true });
    expect(on(2960, 610)).toEqual({ where: "worn", ring: "Left ring" });
    expect(on(3375, 610)).toEqual({ where: "worn", ring: "Right ring" });
    for (const [x, y] of [
      [3165, 320],
      [3165, 610],
      [3375, 480],
      [2910, 795],
      [3165, 848],
      [3425, 795],
      [2905, 1030],
      [3425, 1030],
    ])
      expect(on(x, y)).toEqual({ where: "worn" });
  });
  it("tells them from the bag and the rest of the screen", () => {
    expect(on(2590, 1230).where).toBe("bag");
    expect(on(3750, 1680).where).toBe("bag");
    expect(on(600, 900).where).toBe("else");
    expect(placeAt(null, 16 / 9).where).toBe("else");
    // the same spot on a wider and on a smaller screen
    expect(
      placeAt({ x: 1 - 465 / 2160 / (21 / 9), y: 610 / 2160 }, 21 / 9).ring,
    ).toBe("Right ring");
  });
  it("sees which weapon set is open by its lit tab", () => {
    const [width, height] = [1920, 1080];
    const shot = (lit: number, dim: number) => {
      const data = new Uint8Array(width * height * 4);
      for (const [from, v] of [
        [562, lit],
        [530, dim],
      ])
        for (let y = 102; y < 120; y++) {
          const o = ((y + 1) * width - from) * 4;
          data.fill(v, o, o + 25 * 4);
        }
      return { width, height, data };
    };
    expect(setShown(shot(64, 43), "main")).toBe(1);
    expect(setShown(shot(43, 64), "main")).toBe(2);
    expect(setShown(shot(50, 48), "main")).toBeUndefined();
    expect(setShown(shot(64, 43), "off")).toBeUndefined();
  });
});
