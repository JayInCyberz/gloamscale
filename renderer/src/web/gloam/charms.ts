// The flasks and charms you use, as far as they are known.
import type { GloamConfig } from "./config";

export const beltOf = (cfg: GloamConfig) =>
  cfg.character?.belt ?? cfg.readBelt ?? [];
/** The charms you wear, and whether those are all: a code has them all, read in one by one some can be missing */
export function charmsOf(cfg: GloamConfig) {
  const list = beltOf(cfg).filter((b) => b.base.endsWith(" Charm"));
  const text = cfg.worn.find((w) => w.slot === "Belt")?.text ?? "";
  const m = /(\d) Charm Slots?|Charm Slots: (\d)/.exec(text);
  const slots = Number(m?.[1] ?? m?.[2] ?? 3);
  const code = !!cfg.character?.belt && !cfg.gearRead?.belt;
  return {
    list,
    slots,
    all: list.length > 0 && (code || list.length >= slots),
  };
}
/** null where your charms aren't known */
export function needsThawing(cfg: GloamConfig): boolean | null {
  const { list, all } = charmsOf(cfg);
  if (
    list.some((c) => c.base === "Thawing Charm") ||
    cfg.worn.some((w) =>
      /^(You )?(cannot be|Immune to) (Frozen|Freeze)/im.test(w.text ?? ""),
    )
  )
    return false;
  return all || null;
}
