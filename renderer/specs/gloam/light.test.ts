import { describe, expect, it } from "vitest";
import { shortAgo } from "@/web/price-check/trade/ago";

describe("how long ago", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");
  it("counts in the biggest unit that fits", () => {
    const at = (iso: string) => shortAgo(iso, now);
    expect(at("2026-12-30T11:59:20Z")).toBe("40 sec. ago");
    expect(at("2026-12-30T11:01:00Z")).toBe("59 min. ago");
    expect(at("2026-12-30T09:30:00Z")).toBe("2 hr. ago");
    expect(at("2026-12-28T11:00:00Z")).toBe("2 days ago");
    expect(at("nonsense")).toBe("");
  });
});
