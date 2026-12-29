import { watch } from "vue";
import { AppConfig } from "../Config";
import { useClientLog } from "../client-log/client-log";

/** Your level, typed or read from the game's log, is one number in every window */
export function syncLevel() {
  const { playerLevel, setPlayerLevel } = useClientLog();
  watch(
    () => AppConfig().gloam.level,
    (level) => {
      if (level > 1 && level !== playerLevel.value) setPlayerLevel(level);
    },
    { immediate: true },
  );
  watch(playerLevel, (level) => {
    if (typeof level === "number" && level >= 1) {
      AppConfig().gloam.level = level;
    }
  });
}
