import { AppConfig, saveConfig } from "../Config";
import { Craft, KEEP } from "./craft-log";
import { views } from "./nav";

export function startCraft(
  c: Pick<Craft, "name" | "start"> & { planned?: number },
) {
  const cfg = AppConfig().gloam;
  const at = Date.now();
  cfg.crafts = [
    {
      id: at.toString(36),
      at,
      league: AppConfig().leagueId ?? "",
      used: [],
      end: null,
      ...c,
    },
    ...cfg.crafts,
  ].slice(0, KEEP);
  saveConfig();
  views.character = "log";
}
