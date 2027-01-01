<template>
  <section class="flex flex-col gap-2" data-test="skill-picker">
    <form class="flex items-end gap-2" @submit.prevent="add">
      <label class="flex flex-col gap-1 text-gray-400">
        A skill you use
        <input
          v-model="name"
          list="skill-names"
          :class="$style.input"
          placeholder="Name"
          data-test="skill-name"
        />
      </label>
      <datalist id="skill-names">
        <option v-for="n in NAMES" :key="n" :value="n" />
      </datalist>
      <button class="btn" :disabled="!found">Add</button>
    </form>
    <p v-if="name && !found && !near" class="text-red-400">
      No skill has that name.
    </p>
    <ul v-if="skills.length" class="flex flex-wrap gap-x-5 gap-y-1">
      <li v-for="s in skills" :key="s.name" class="flex gap-2">
        <span class="text-gray-100">{{ s.name }}</span>
        <span v-if="s.level" class="tnum text-gray-400">{{ s.level }}</span>
        <button
          class="text-gray-400 hover:text-gray-100"
          :aria-label="`Leave out ${s.name}`"
          @click="save(skills.filter((x) => x !== s))"
        >
          Leave out
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import type { SkillInfo } from "./config";
import { SKILL_ROWS } from "./skill-data";
import { setSkills } from "./style";

const NAMES = Object.keys(SKILL_ROWS).filter((n) => !n.includes("{"));
const cfg = computed(() => AppConfig().gloam);
const skills = computed(() => cfg.value.readSkills ?? []);
const name = shallowRef("");
const typed = computed(() => name.value.trim().toLowerCase());
const found = computed(() =>
  NAMES.find(
    (n) =>
      n.toLowerCase() === typed.value &&
      !skills.value.some((s) => s.name === n),
  ),
);
/** still typing */
const near = computed(() =>
  NAMES.some((n) => n.toLowerCase().includes(typed.value)),
);
function save(next: SkillInfo[]) {
  setSkills(cfg.value, next);
  saveConfig();
}
function add() {
  if (!found.value) return;
  save([
    ...skills.value,
    { name: found.value, level: 0, quality: 0, supports: [], sets: [] },
  ]);
  name.value = "";
}
</script>

<style lang="postcss" module>
.input {
  @apply w-64 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
</style>
