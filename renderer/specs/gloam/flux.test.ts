import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam, wornFrom } from "@/web/gloam/build";
import { becomes, fluxOf, fluxOn } from "@/web/gloam/flux";
import { withHeadings } from "@/web/gloam/pob";
import { suggest } from "@/web/gloam/suggest";
import { setupTests } from "../vitest.setup";

beforeAll(async () => {
  setupTests();
  await init("en");
});

const gloves = (lines: string[], more = "") =>
  wornFrom(
    parseClipboard(
      withHeadings(
        `Item Class: Gloves
Rarity: Rare
Grim Grip
Suede Bracers
--------
Item Level: 75
--------
${lines.join("\n")}${more}`,
      ),
    )._unsafeUnwrap(),
    "Gloves",
  );
const build = () => {
  const cfg = defaultGloam();
  cfg.res = { fire: 109, cold: 75, lightning: 75, chaos: 20 };
  return cfg;
};

describe("fluxes", () => {
  it("matches the tiers", () => {
    expect(fluxOf("Chilling Flux")).toBe("cold");
    expect(fluxOf("Exalted Orb")).toBeNull();
    expect(becomes(35, "cold")).toBe(35);
    expect(becomes(35, "chaos")).toBe(22);
    expect(becomes(8, "chaos")).toBe(6);
    expect(becomes(60, "chaos")).toBeNull();
  });
  it("says what it makes of a piece", () => {
    const cfg = build();
    const on = (lines: string[], more = "") =>
      fluxOn(gloves(lines, more), cfg, "chaos");
    const one = on(["+34% to Fire Resistance", "+60 to maximum Life"])!;
    expect(one.turns).toHaveLength(1);
    expect(one.turns[0]).toMatchObject({ was: [109, 20], now: [75, 42] });
    // the fire past the cap did nothing
    expect(one.survival).toBeGreaterThan(0.02);
    const two = on(["+34% to Fire Resistance", "+34% to Cold Resistance"])!;
    expect(two.turns).toHaveLength(2);
    expect(two.worst).toBeLessThan(one.survival!);
    expect(
      on(["+34% to Fire Resistance", "+10% to Chaos Resistance"]),
    ).toBeNull();
    expect(on(["+60 to maximum Life"])).toBeNull();
    expect(on(["+34% to Fire Resistance"], "\n--------\nCorrupted")).toBeNull();
  });
  it("is a step where resistance goes to waste and the price fits", () => {
    const cfg = build();
    cfg.worn = [gloves(["+34% to Fire Resistance", "+60 to maximum Life"])];
    const step = (ex: number) =>
      suggest(cfg, (n) => (n === "Void Flux" ? ex : null)).find(
        (s) => s.id === "flux",
      );
    expect(step(10)).toMatchObject({
      title: "Turn the fire resistance on your gloves into chaos",
      buy: "Void Flux",
      // after the soul core in the step above it
      gains: [{ el: "chaos", from: 33, to: 55 }],
    });
    expect(step(500)).toBeUndefined();
    cfg.res.fire = 75;
    expect(step(10)).toBeUndefined();
  });
});
