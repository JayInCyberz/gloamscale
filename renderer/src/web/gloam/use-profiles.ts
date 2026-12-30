// The characters, for every window: who is in use, who the game's log names,
// and turning from one to another.
import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { logRules } from "../client-log/client-log";
import {
  active,
  addChar,
  charRows,
  editChar,
  fitsMe,
  removeChar,
  Seen,
  takeBonus,
  switchTo,
  titleOf,
  whoIs,
} from "./profiles";
import { baseClass } from "./kit";
import { say } from "./use-loot";

export const useProfiles = createGlobalState(() => {
  const cfg = computed(() => AppConfig().gloam);
  const rows = computed(() => charRows(cfg.value));
  const me = computed(() => rows.value.find((r) => r.now) ?? rows.value[0]);
  /** a name in the log that no character has yet */
  const seen = shallowRef<Seen | null>(null);
  const asked = computed(() => {
    const s = seen.value;
    return s && whoIs(cfg.value, s.name) === "new" ? s : null;
  });

  function turnTo(id: string) {
    if (!switchTo(cfg.value, id)) return;
    saveConfig();
  }
  function add(who: Seen) {
    addChar(cfg.value, who);
    saveConfig();
  }
  /** the name seen is the character in use */
  function thatsMe(who: Seen) {
    const c = active(cfg.value);
    editChar(cfg.value, c.id, {
      name: who.name,
      className: c.className || baseClass(who.className),
    });
    if (who.level > cfg.value.level) cfg.value.level = who.level;
    saveConfig();
  }
  function notMine(name: string) {
    // a long evening in parties should not grow the settings for ever
    cfg.value.notMine = [...cfg.value.notMine, name].slice(-200);
    saveConfig();
  }
  function edit(id: string, change: { name?: string; className?: string }) {
    editChar(cfg.value, id, change);
    saveConfig();
  }
  function remove(id: string) {
    removeChar(cfg.value, id);
    saveConfig();
  }

  logRules.named = (name, event) => {
    const c = cfg.value;
    const who = whoIs(c, name);
    if (who === "mine" && !Host.isBrowserTab) {
      // one window switches, the others follow its settings
      const id = c.chars.find((x) => x.name === name)!.id;
      turnTo(id);
      const now = me.value;
      say(
        `Now playing ${titleOf(now)}`,
        `${now.className || "Class not set"}, level ${now.level}. Gear, build and priorities are theirs.`,
      );
    }
    if (event.type === "permanent-bonus" && !Host.isBrowserTab) {
      if (who === "me" || who === "mine") takeBonus(c, event.permanentBonus);
      return;
    }
    if (who === "new" && event.type === "level-up") {
      seen.value = {
        name,
        className: event.charClass,
        level: event.level,
      };
    }
  };
  logRules.mine = (e) =>
    fitsMe(cfg.value, {
      name: e.charName,
      className: e.charClass,
      level: e.level,
    });
  // the first zone is a new character's, not a step back for this one
  logRules.isNew = () => cfg.value.level <= 2;

  return {
    cfg,
    rows,
    me,
    asked,
    turnTo,
    add,
    thatsMe,
    notMine,
    edit,
    remove,
  };
});
