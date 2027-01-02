// The character made of what you read in: making it, and keeping it up to date.
// The browser page runs this whatever page is open.
import { createGlobalState, useDebounceFn } from "@vueuse/core";
import { computed, shallowRef, watch } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { tryOn } from "./full-damage";
import {
  inputsOf,
  lacksFor,
  makeCharacter,
  staleSince,
  tune,
  tuneStats,
  type Try,
} from "./make-char";
import { PobError } from "./pob";
import { needRes, styleOf } from "./style";
import { GUIDE, useTree } from "./use-tree";

export const useMake = createGlobalState(() => {
  const tree = useTree();
  const cfg = computed(() => AppConfig().gloam);
  const lacks = computed(() => lacksFor(cfg.value));
  const busy = shallowRef(false);
  const error = shallowRef("");

  async function make() {
    const c = cfg.value;
    const who = c.charId;
    const began = Date.now();
    const from = inputsOf(c);
    busy.value = true;
    error.value = "";
    try {
      await tree.open();
      const data = tree.data.value;
      if (!data) throw new Error("no tree");
      const needs = {
        weights: c.weights,
        res: { ...needRes(c) },
        style: styleOf(c),
      };
      let info = await makeCharacter(c, data, needs);
      // then a few times more, to bring it to the numbers on your panel: one
      // thing added often raises another, such as Intelligence your mana
      const bare = await tryOn(c, info);
      const tries: Try[] = [];
      let said = "";
      for (let n = 0; n < 4; n++) {
        if (!bare) break;
        const { add, lines } = tune(c, tuneStats(bare), tries);
        if (lines.join() === said) break;
        said = lines.join();
        info = await makeCharacter(c, data, needs, lines);
        const now = n < 3 ? await tryOn(c, info) : null;
        if (!now) break;
        tries.push({ add, gave: tuneStats(now) });
      }
      // you may have turned to another character meanwhile
      if (cfg.value.charId !== who) return;
      c.character = { ...info, madeOf: from };
      // a piece read in meanwhile isn't in it yet
      if (c.gearRead && c.gearRead.at <= began) c.gearRead.inMade = true;
      saveConfig();
    } catch (e) {
      console.error(e);
      error.value = "That didn't work. Nothing was changed.";
    } finally {
      busy.value = false;
      // what changed meanwhile isn't in it
      if (!error.value && stale.value) again();
    }
  }
  // a little after something you read in changed, or a level up, it is made again
  const stale = computed(() => staleSince(cfg.value));
  const again = useDebounceFn(() => {
    if (stale.value && !lacks.value.length && !busy.value) make();
  }, 6000);
  watch(stale, (since) => since && again(), { immediate: true });
  function undo() {
    cfg.value.character = null;
    saveConfig();
  }
  async function withSiahZ() {
    const who = cfg.value.charId;
    busy.value = true;
    error.value = "";
    try {
      await tree.read(GUIDE.link, "guide", GUIDE.name);
    } catch (e) {
      console.error(e);
      error.value =
        e instanceof PobError ? e.message : "The build could not be fetched.";
      busy.value = false;
      return;
    }
    if (cfg.value.charId === who) await make();
    else busy.value = false;
  }

  return { busy, error, lacks, make, withSiahZ, undo };
});
