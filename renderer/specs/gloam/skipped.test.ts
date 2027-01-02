import { describe, expect, it } from "vitest";
import { defaultGloam, type WornItem } from "@/web/gloam/config";
import { skippedIn } from "@/web/gloam/skipped";
import { suggest } from "@/web/gloam/suggest";

const mod = (text: string, els: string[] = [], value = 0) => ({
  text,
  els,
  value,
});
const you = (over: object, mods: object[]) => ({
  ...defaultGloam(),
  level: 85,
  worn: [
    { slot: "Body armour", name: "Dire Shell", mods } as unknown as WornItem,
  ],
  ...over,
});
const ids = (cfg: ReturnType<typeof you>) =>
  skippedIn(cfg).flatMap((s) => s.of.map((c) => c.gives));

describe("campaign bonuses you walked past", () => {
  const gear = [
    mod("+52 to Spirit"),
    mod("+40% to Cold Resistance", ["cold"], 40),
  ];
  const res = { cold: -12, chaos: null, lightning: null, fire: null };

  it("are told from a panel under what the campaign gives", () => {
    expect(ids(you({ panelStats: { Spirit: 112 }, res }, gear))).toEqual([
      "+30 Spirit",
      "+30 Spirit",
      "+40 Spirit",
      "+10% cold resistance",
    ]);
    const step = suggest(you({ panelStats: { Spirit: 112 }, res }, gear)).find(
      (s) => s.id === "campaign-skipped",
    )!;
    expect(step.title).toBe(
      "Look for the Spirit and cold resistance you may have skipped in the campaign",
    );
    expect(step.why).toContain("so 40 is missing");
    expect(step.why).toContain("at least -10%");
  });
  it("aren't told from a panel that is older than the build code", () => {
    const character = {
      ...{ name: "", level: 85, className: "", ascendancy: "", skills: [] },
      importedAt: 1000,
      stats: { Spirit: 112 },
    } as never;
    const sheet = (at: number) => ({ at, char: "main" }) as never;
    const cfg = (at: number) =>
      you(
        { panelStats: { Spirit: 90 }, res, character, sheet: sheet(at) },
        gear,
      );
    expect(cfg(0).charId).toBe("main");
    expect(ids(cfg(500))).toEqual([]);
    expect(ids(cfg(2000))).toContain("+30 Spirit");
    // the numbers of the new panel stand with the character
    expect(skippedIn(cfg(2000))[0].why).toContain("shows 112 Spirit");
  });
  it("aren't named when your numbers can be had with them", () => {
    expect(
      ids(
        you({ panelStats: { Spirit: 152 }, res: { ...res, cold: -8 } }, gear),
      ),
    ).toEqual([]);
  });
  it("are left out before the campaign is over, when ticked and at the cap", () => {
    expect(
      ids(you({ panelStats: { Spirit: 112 }, res, level: 50 }, gear)),
    ).toEqual([]);
    expect(
      ids(
        you(
          {
            panelStats: { Spirit: 152 },
            res,
            campaignDone: ["beira"],
          },
          gear,
        ),
      ),
    ).toEqual([]);
    const many = [mod("+130% to Cold Resistance", ["cold"], 130)];
    expect(ids(you({ res: { ...res, cold: 75 } }, many))).toEqual([]);
  });
});
