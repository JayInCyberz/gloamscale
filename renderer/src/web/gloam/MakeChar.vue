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
            >the passive tree{{ unsaid ? " and supports" : "" }} of
            {{ made }}</template
          ><template v-else
            >your tree{{
              unsaid ? " and the supports of your guide" : ""
            }}</template
          >.
          <template v-if="unsaid">
            Name the supports you have under
            <button
              class="text-ember-400 hover:underline"
              @click="go({ tab: 'character', view: 'gems' })"
            >
              Gems and jewels</button
            >, and it takes yours.
          </template>
          <details>
            <summary class="cursor-pointer">How sure are the numbers?</summary>
            What a change adds comes out close to the truth; the damage in all
            can be a few times too high or low. Your own code is still better.
          </details>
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
import { computed } from "vue";
import { AppConfig } from "../Config";
import type { Lack } from "./make-char";
import { go } from "./nav";
import { bareSkills } from "./my-supports";
import { ownTree } from "./own-tree";
import { classNow } from "./profiles";
import { useMake } from "./use-make";

const cfg = computed(() => AppConfig().gloam);
const made = computed(() => cfg.value.character?.made);
const { busy, error, lacks, make, withSiahZ, undo } = useMake();
const from = computed(() =>
  ownTree(cfg.value)
    ? "the tree you marked and the build you follow"
    : (cfg.value.targetTree?.name ?? "the build you follow"),
);
/** one press away: nothing but a build to follow is missing */
/** some of its supports are the guide's */
const unsaid = computed(() => bareSkills(cfg.value).length > 0);
const oneLeft = computed(
  () =>
    lacks.value.join() === "guide" &&
    ["", "Shadow"].includes(classNow(cfg.value)),
);
const SAY: Record<Lack, string> = {
  weapon: "a weapon, read in above",
  skill: "a skill that does damage, read in above or named under Build",
  guide: "a build to follow",
  class: "",
};
const lackText = computed(() => lacks.value.map((l) => SAY[l]).join("; "));
const toGuide = () => go({ tab: "character", view: "build" });
</script>

<style lang="postcss" module>
.box {
  @apply rounded border border-gray-700 bg-gray-900 px-3 py-2 leading-snug;
}
</style>
