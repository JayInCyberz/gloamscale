import { watch } from "vue";
import { AppConfig } from "../Config";
import { Host } from "../background/IPC";
import { useClientLog } from "../client-log/client-log";
import { useProfiles } from "./use-profiles";

/** Your level, typed or read from the game's log, is one number in every window */
export function syncLevel() {
  const { playerLevel, setPlayerLevel } = useClientLog();
  useProfiles();
  watch(
    () => AppConfig().gloam.level,
    (level, before) => {
      // at the start, level 1 may only mean "not known"
      if (before === undefined && level <= 1) return;
      if (level !== playerLevel.value) setPlayerLevel(level);
    },
    { immediate: true, flush: "sync" },
  );
  watch(
    playerLevel,
    (level) => {
      if (typeof level === "number" && level >= 1) {
        // the page reads the whole day's log again when it opens, and what an
        // earlier line says must not undo what the overlay knows by now
        if (Host.isBrowserTab && level < AppConfig().gloam.level) return;
        AppConfig().gloam.level = level;
      }
    },
    { flush: "sync" },
  );
}
