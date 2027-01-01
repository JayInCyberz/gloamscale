<template>
  <section class="flex flex-col gap-3" data-test="play-box">
    <div>
      <h3 class="font-poe-sc text-lg text-gray-100">How you play</h3>
      <p class="text-gray-400">
        The advice on every page follows this. Now it goes by
        <span class="text-gray-100" data-test="play-style">{{
          sayStyle(style)
        }}</span>.
      </p>
    </div>
    <label v-if="choices.length" :class="$style.field"
      >The skill your damage comes from
      <select v-model="main" data-test="play-main">
        <option value="">Let the app pick: {{ guess ?? "none found" }}</option>
        <option v-for="name in choices" :key="name" :value="name">
          {{ name }}
        </option>
      </select>
    </label>
    <p v-else class="text-gray-400">
      Read in your character or name your skills, and it goes by them. Until
      then it goes by your class.
    </p>
    <skill-picker v-if="!cfg.character || cfg.character.made != null" />
    <p v-if="traits.length" class="text-gray-400">
      Seen on your character: {{ traits.join(", ") }}.
    </p>
    <div class="flex flex-wrap gap-x-6 gap-y-1">
      <ui-toggle v-model="ssf" data-test="play-ssf"
        >Self-found, I don't trade</ui-toggle
      >
      <ui-toggle v-model="hard" data-test="play-hard">Hardcore</ui-toggle>
    </div>
    <p v-if="ssf" class="text-gray-400">
      Items are judged for you alone. Nothing is looked up on the trade site by
      itself, and there is no advice to sell or buy.
    </p>
    <p v-if="hard" class="text-gray-400">
      Survival counts for more, and waystones are called risky sooner.
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import UiToggle from "@/web/ui/UiToggle.vue";
import SkillPicker from "./SkillPicker.vue";
import { AppConfig, saveConfig } from "../Config";
import type { PlayConfig } from "./config";
import {
  deals,
  factsOf,
  freshWeights,
  mainSkill,
  mySkills,
  playOf,
  sayStyle,
  styleOf,
} from "./style";
import { untouched } from "./kit";
import { classNow } from "./profiles";

const cfg = computed(() => AppConfig().gloam);
const style = computed(() => styleOf(cfg.value));

/** priorities nobody moved follow along */
function set(part: Partial<PlayConfig>) {
  const c = cfg.value;
  const was = untouched(c, classNow(c));
  c.play = { ...playOf(c), ...part };
  freshWeights(c, was);
  saveConfig();
}
const main = computed({
  get: () => playOf(cfg.value).main ?? "",
  set: (name) => set({ main: name || null }),
});
const ssf = computed({
  get: () => playOf(cfg.value).ssf,
  set: (on) => set({ ssf: on }),
});
const hard = computed({
  get: () => playOf(cfg.value).hard,
  set: (on) => set({ hard: on }),
});
const choices = computed(() => [
  ...new Set(
    mySkills(cfg.value)
      .map((s) => s.name)
      .filter((n) => {
        const f = factsOf(n);
        return f && deals(f);
      }),
  ),
]);
/** what it would pick if you said nothing */
const guess = computed(() =>
  mainSkill({ ...cfg.value, play: { ...playOf(cfg.value), main: null } }),
);
const list = (a: string[]) => a.join(", ").replace(/, ([^,]*)$/, " and $1");
const traits = computed(() => {
  const s = style.value;
  if (!cfg.value.character) return [];
  return [
    s.ci
      ? "Chaos Inoculation"
      : s.shield && "energy shield as a big part of your life",
    s.crit && s.way !== "minion" && cfg.value.character.stats.CritChance != null
      ? "enough crit to build on"
      : "",
    s.hits.length ? `${list(s.hits).toLowerCase()} damage` : "",
  ].filter((t): t is string => Boolean(t));
});
</script>

<style lang="postcss" module>
.field {
  @apply flex max-w-sm flex-col gap-1 text-gray-400;
  select {
    @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
  }
}
</style>
