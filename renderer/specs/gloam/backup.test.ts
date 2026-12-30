import { describe, expect, it } from "vitest";
import { inside, makeBackup, onThisPc, readBackup } from "@/web/gloam/backup";
import { defaultGloam } from "@/web/gloam/config";
import type { Config } from "@/web/Config";

const now = 1_800_000_000_000;
const sale = {
  key: "a",
  name: "Heavy Belt",
  amount: 20,
  currency: "exalted",
  ex: 20,
  at: now,
  pricedAt: now,
  soldAt: now,
};
const config = (more: object = {}) =>
  ({
    configVersion: 39,
    clientLog: "D:\\logs\\Client.txt",
    widgets: [{ wmId: 1, wmType: "price-check", wmWants: "show" }],
    gloam: { ...defaultGloam(), level: 81, ...more },
  }) as unknown as Config;
const file = (more: object = {}) =>
  makeBackup({
    app: "1.54.0",
    at: now,
    config: config(),
    sales: [sale],
    history: [{ key: "x", ex: 3, at: now }],
    ...more,
  });
const good = (text: string) => {
  const r = readBackup(text, 39);
  if ("error" in r) throw new Error(r.error);
  return r.backup;
};

describe("the backup", () => {
  it("comes back as it was", () => {
    const b = good(file());
    expect(b.config).toEqual(config());
    expect(b.sales).toEqual([sale]);
    expect(b.history).toHaveLength(1);
    expect(inside(b)).toBe("1 character, 0 listings, 1 sale, 0 stash tabs");
  });
  it("says no to anything else", () => {
    for (const text of ["", "[]", "{}", "null", '{"kind":"x"}', "hello"])
      expect(readBackup(text, 39)).toHaveProperty("error");
    expect(readBackup(file({ config: { configVersion: 39 } }), 39)).toEqual({
      error: "The file is damaged. Nothing was changed.",
    });
    expect(readBackup(file(), 38)).toHaveProperty(
      "error",
      expect.stringContaining("newer version"),
    );
  });
  it("leaves out broken sales and anything that could run", () => {
    const b = good(
      file({
        sales: [sale, { key: 1 }, null, { ...sale, ex: "x" }],
        config: config({
          goals: [{ id: "g", name: "x", link: " JavaScript:alert(1)" }],
        }),
      }),
    );
    expect(b.sales).toEqual([sale]);
    expect(b.config.gloam.goals[0].link).toBe("");
  });
  it("keeps what belongs to this PC", () => {
    const here = config({
      tab: "health",
      loot: { strict: null, gear: true, folder: "C:\\here", saved: null },
    });
    here.clientLog = "C:\\Client.txt";
    here.widgets[0].wmWants = "hide";
    const next = onThisPc(config(), here);
    expect(next.clientLog).toBe("C:\\Client.txt");
    expect(next.gloam.loot.folder).toBe("C:\\here");
    expect(next.gloam.tab).toBe("health");
    expect(next.gloam.level).toBe(81);
    expect(next.widgets[0].wmWants).toBe("hide");
  });
});
