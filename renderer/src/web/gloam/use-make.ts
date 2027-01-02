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
      // then twice more, to bring it to the numbers on your panel
      const bare = await tryOn(c, info);
      if (bare) {
        const first = tune(c, tuneStats(bare));
        info = await makeCharacter(c, data, needs, first.lines);
        const now = first.lines.length ? await tryOn(c, info) : null;
        if (now)
          info = await makeCharacter(
            c,
            data,
            needs,
            tune(c, tuneStats(bare), {
              add: first.add,
              gave: tuneStats(now),
            }).lines,
          );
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
