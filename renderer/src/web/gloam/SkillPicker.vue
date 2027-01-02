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
      <button
        v-if="theirs.length"
        type="button"
        class="btn"
        :title="theirs.map((s) => s.name).join(', ')"
        data-test="skills-same"
        @click="save([...skills, ...theirs])"
      >
        Add the {{ theirs.length === 1 ? "one" : theirs.length }} my guide
        {{ skills.length ? "also " : "" }}has
      </button>
    </form>
    <p v-if="name && !found && !near" class="text-red-400">
      No skill has that name.
    </p>
    <datalist id="support-names">
      <option v-for="n in SUPPORT_NAMES" :key="n" :value="n" />
    </datalist>
    <ul v-if="skills.length">
      <li
        v-for="s in skills"
        :key="s.name"
        class="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-gray-700 py-1.5"
        data-test="named-skill"
      >
        <span class="w-40 shrink-0 text-gray-100"
          >{{ s.name
          }}<span v-if="s.level" class="tnum ml-2 text-gray-400">{{
            s.level
          }}</span></span
        >
        <span
          v-for="n in s.supports"
          :key="n"
          class="flex items-center gap-1 rounded border border-gray-700 pl-2 text-gray-300"
          data-test="named-support"
          >{{ n
          }}<button
            class="px-1.5 text-gray-400 hover:text-gray-100"
            :aria-label="`Take ${n} off ${s.name}`"
            @click="drop(s, n)"
          >
            ×
          </button></span
        >
        <input
          v-if="s.supports.length < MOST_SUPPORTS"
          list="support-names"
          :class="$style.input"
          placeholder="Add a support"
          :aria-label="`Add a support to ${s.name}`"
          data-test="support-name"
          @input="typing(s, $event)"
          @change="put(s, $event.target as HTMLInputElement, true)"
        />
        <button
          v-if="!s.supports.length && guideSupports(cfg, s.name).length"
          class="btn"
          :title="guideSupports(cfg, s.name).join(', ')"
          data-test="support-same"
          @click="same(s)"
        >
          Same as my guide
        </button>
        <button
          class="ml-auto text-gray-400 hover:text-gray-100"
          :aria-label="`Leave out ${s.name}`"
          @click="save(skills.filter((x) => x !== s))"
        >
          Leave out
        </button>
      </li>
    </ul>
    <p v-if="said" class="text-red-400">{{ said }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import type { SkillInfo } from "./config";
import {
  guideSkills,
  guideSupports,
  MOST_SUPPORTS,
  putSupport,
  SUPPORT_NAMES,
} from "./my-supports";
import { SKILL_ROWS } from "./skill-data";
import { setSkills } from "./style";

const NAMES = Object.keys(SKILL_ROWS).filter((n) => !n.includes("{"));
const cfg = computed(() => AppConfig().gloam);
const skills = computed(() => cfg.value.readSkills ?? []);
const theirs = computed(() => guideSkills(cfg.value));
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
const said = shallowRef("");
const LOWER = new Map(SUPPORT_NAMES.map((n) => [n.toLowerCase(), n]));
/** Picked from the list at once; typed by hand, on Enter or when you leave the
 * field, because "Execute I" is the start of "Execute II" */
function put(s: SkillInfo, field: HTMLInputElement, done = false) {
  const typed = field.value.trim().toLowerCase();
  const name = LOWER.get(typed);
  const longer = SUPPORT_NAMES.some(
    (n) => n !== name && n.toLowerCase().startsWith(typed),
  );
  said.value =
    done && typed && !name ? `No support has the name ${field.value}.` : "";
  if (!name || (longer && !done)) return;
  const next = putSupport(skills.value, s.name, name);
  field.value = "";
  if (next) save(next);
}
function typing(s: SkillInfo, e: Event) {
  const by = (e as InputEvent).inputType;
  put(s, e.target as HTMLInputElement, !by || by === "insertReplacementText");
}
const setOn = (s: SkillInfo, supports: string[]) =>
  save(skills.value.map((x) => (x === s ? { ...x, supports } : x)));
const drop = (s: SkillInfo, name: string) =>
  setOn(
    s,
    s.supports.filter((n) => n !== name),
  );
const same = (s: SkillInfo) => setOn(s, guideSupports(cfg.value, s.name));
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
