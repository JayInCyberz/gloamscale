import { describe, expect, it } from "vitest";
import { savings, trendOf } from "@/web/gloam/trends";

describe("sell or hold", () => {
  it("sells what keeps falling", () => {
    const t = trendOf([0, -5, -9, -14, -18, -22, -27]);
    expect(t.call).toBe("sell");
    expect(t.why).toBe(
      "Down 15% in three days and not turning. Each day you wait costs about 5%.",
    );
  });
  it("holds what is still rising", () => {
    expect(trendOf([0, 2, 5, 8, 12, 16, 20]).call).toBe("hold");
  });
  it("sells at the top once it stops", () => {
    const t = trendOf([0, 10, 25, 34, 35, 36, 36]);
    expect(t.call).toBe("sell");
    expect(t.why).toMatch(/has stopped rising/);
  });
  it("shrugs when little happens", () => {
    expect(trendOf([0, 1, 0, 1, 1, 0, 1]).call).toBe("either");
  });
  it("won't call a price that jumps, is hardly traded or half known", () => {
    expect(trendOf([0, 30, -5, 25, -8, 28, 20]).call).toBe("unsure");
    expect(trendOf([0, -5, -9, -14, -18, -22, -27], 0.1).call).toBe("unsure");
    expect(trendOf([null, null, null, null, 0, 1, 2]).call).toBe("unsure");
    expect(trendOf([0, 1, 2, 3, 4, 5, null]).call).toBe("unsure");
    expect(trendOf([]).call).toBe("unsure");
  });
  it("skips a day without a price", () => {
    expect(trendOf([0, -5, -9, null, -18, -22, -27]).call).toBe("sell");
  });
});
it("warns when exalted loses its worth", () => {
  expect(savings(trendOf([0, -1, -2, -4, -5, -7, -8.5]))).toMatch(
    /lost 5% against the divine/,
  );
  expect(savings(trendOf([0, 0, 0, 0, 0, 0, 0]))).toBeNull();
});
