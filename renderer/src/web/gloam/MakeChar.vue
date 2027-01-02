<template>
  <section
    v-if="
      made != null ||
      // with a code of your own there is nothing to make
      (!cfg.character?.code && cfg.worn.some((w) => w.text))
    "
    :class="$style.box"
    data-test="make-char"
  >
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span class="text-gray-100">Your whole character</span>
      <span class="flex-1 text-gray-400">
        <template v-if="made != null">
          Made from your gear, jewels and skills, with
          <template v-if="made"
            >the passive tree and supports of {{ made }}</template
          ><template v-else>your tree and the supports of your guide</template>.
          What a change adds comes out close to the truth; the damage in all can
          be a few times too high or low. Your own code is still better.
        </template>
        <template v-else-if="lacks.includes('class')">
          The build you follow is for another class, so its tree doesn't fit.
          Pick one for yours under
          <button class="text-ember-400 hover:underline" @click="toGuide">
            Build checklist</button
          >.
        </template>
        <template v-else-if="oneLeft">
          The app can make one without Path of Building, so the damage pages
          work too. Only a build to follow is missing, for the passive tree and
          supports: take SiahZ's Eclipse build, or
          <button class="text-ember-400 hover:underline" @click="toGuide">
            pick another</button
          >.
        </template>
        <template v-else-if="lacks.length">
          The app can make one without Path of Building, so the damage pages
          work too. Still missing: {{ lackText }}.
          <button
            v-if="lacks.includes('guide')"
            class="text-ember-400 hover:underline"
            @click="toGuide"
          >
            Pick a build to follow
          </button>
        </template>
        <template v-else>
          Everything needed is read in. Your passive tree and supports can't be
          copied from the game, so those are taken from {{ from }}.
        </template>
      </span>
      <template v-if="made != null">
        <button class="btn" data-test="make-undo" @click="undo">Undo</button>
        <button
          class="btn"
          :disabled="busy || lacks.length > 0"
          data-test="make-again"
          @click="make"
        >
          {{ busy ? "Working…" : "Bring it up to date" }}
        </button>
      </template>
      <button
        v-else-if="oneLeft"
        class="btn"
        :disabled="busy"
        data-test="make-siahz"
        @click="withSiahZ"
      >
        {{ busy ? "Working…" : "Make it with SiahZ's" }}
      </button>
      <button
        v-else
        class="btn"
        :disabled="busy || lacks.length > 0"
        data-test="make"
        @click="make"
      >
        {{ busy ? "Working…" : "Make it" }}
      </button>
    </div>
    <p v-if="error" class="text-red-400">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { useDebounceFn } from "@vueuse/core";
import { computed, shallowRef, watch } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { type Lack, lacksFor, makeCharacter, tune } from "./make-char";
import { tryOn } from "./full-damage";
import { needRes, styleOf } from "./style";
import { go } from "./nav";
import { ownTree } from "./own-tree";
import { PobError } from "./pob";
import { classNow } from "./profiles";
import { GUIDE, useTree } from "./use-tree";

const cfg = computed(() => AppConfig().gloam);
const made = computed(() => cfg.value.character?.made);
const lacks = computed(() => lacksFor(cfg.value));
const from = computed(() =>
  ownTree(cfg.value)
    ? "the tree you marked and the build you follow"
    : (cfg.value.targetTree?.name ?? "the build you follow"),
);
/** one press away: nothing but a build to follow is missing */
const oneLeft = computed(
  () =>
    lacks.value.join() === "guide" &&
    ["", "Shadow"].includes(classNow(cfg.value)),
);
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
const SAY: Record<Lack, string> = {
  weapon: "a weapon, read in above",
  skill: "a skill that does damage, read in above or named under Build",
  guide: "a build to follow",
  class: "",
};
const lackText = computed(() => lacks.value.map((l) => SAY[l]).join("; "));
const busy = shallowRef(false);
const error = shallowRef("");
const tree = useTree();

async function make() {
  const c = cfg.value;
  const who = c.charId;
  const began = Date.now();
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
      const first = tune(c, bare.stats);
      info = await makeCharacter(c, data, needs, first.lines);
      const now = first.lines.length ? await tryOn(c, info) : null;
      if (now)
        info = await makeCharacter(
          c,
          data,
          needs,
          tune(c, bare.stats, { add: first.add, gave: now.stats }).lines,
        );
    }
    // you may have turned to another character meanwhile
    if (cfg.value.charId !== who) return;
    c.character = info;
    // a piece read in meanwhile isn't in it yet
    if (c.gearRead && c.gearRead.at <= began) c.gearRead.inMade = true;
    else if (c.gearRead) void again();
    saveConfig();
  } catch (e) {
    console.error(e);
    error.value = "That didn't work. Nothing was changed.";
  } finally {
    busy.value = false;
  }
}
// a little after the last piece you read in, the character is made again
const stale = computed(() => {
  const read = cfg.value.gearRead;
  return read && !read.inMade && read.char === cfg.value.charId ? read.at : 0;
});
const again = useDebounceFn(() => {
  if (stale.value && made.value != null && !lacks.value.length && !busy.value)
    void make();
}, 6000);
watch(stale, (at) => at && again(), { immediate: true });
function undo() {
  cfg.value.character = null;
  saveConfig();
}
const toGuide = () => go({ tab: "character", view: "build" });
</script>

<style lang="postcss" module>
.box {
  @apply rounded border border-gray-700 bg-gray-900 px-3 py-2 leading-snug;
}
</style>
