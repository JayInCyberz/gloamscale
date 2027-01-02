// A waystone judged for you: the tag, the full card and the Item page agree.
import type { ParsedItem } from "@/parser";
import { needsThawing } from "./charms";
import type { GloamConfig, MapRule } from "./config";
import { readWaystone } from "./maps";
import { styleOf } from "./style";

export const waystoneFor = (cfg: GloamConfig, item: ParsedItem) =>
  readWaystone(
    item,
    cfg.res,
    styleOf(cfg),
    needsThawing(cfg) === false,
    cfg.mapRules,
  );

/** Marks a mod as yours to decide; the same mark again, or none, takes it off */
export function markMod(cfg: GloamConfig, ref: string, mark: MapRule | null) {
  const { [ref]: old, ...rest } = cfg.mapRules;
  cfg.mapRules = mark && mark !== old ? { ...rest, [ref]: mark } : rest;
}
