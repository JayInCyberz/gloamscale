<template>
  <div class="flex flex-col gap-3" data-test="skill-plan">
    <div class="flex flex-wrap items-center gap-2">
      <label class="text-gray-400"
        >Add a skill
        <input
          v-model="name"
          list="planner-skills"
          :class="$style.field"
          placeholder="Name"
          data-test="skill-add"
          @change="put"
        />
      </label>
      <datalist id="planner-skills">
        <option v-for="n in names" :key="n" :value="n" />
      </datalist>
      <span v-if="unknown" class="text-red-400">No skill has that name.</span>
    </div>
    <p v-if="!skills.length" class="text-gray-300">
      Start with the skill you want to hit with. Its supports come next.
    </p>
    <ul>
      <li
        v-for="(s, i) in skills"
        :key="`${s.name}-${i}`"
        :class="[$style.skill, { [$style.open]: open === i }]"
        data-test="skill"
      >
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button
            class="flex w-60 items-center gap-2 text-left"
            :aria-expanded="open === i"
            @click="open = open === i ? -1 : i"
          >
            <item-art :named="s.name" category="Gem" :size="2.6" />
            <span class="min-w-0">
              <span class="block truncate text-gray-100">{{ s.name }}</span>
              <span class="tnum text-gray-400"
                >level {{ s.level
                }}<template v-if="hitOf(s)">, {{ hitOf(s) }}</template></span
              ><span
                v-if="tooHigh(s)"
                class="tnum block text-red-400"
                data-test="gem-too-high"
                >needs character level {{ tooHigh(s) }}</span
              >
            </span>
          </button>
          <span
            v-for="(g, n) in s.supports"
            :key="`${g}-${n}`"
            :class="$style.socket"
          >
            <item-art :named="g" category="Gem" :size="1.6" />
            {{ g }}
            <button
              v-if="open === i"
              :aria-label="`Take out ${g}`"
              @click="drop(i, g)"
            >
              ×
            </button>
          </span>
          <button
            v-for="n in Math.max(0, MOST_SUPPORTS - s.supports.length)"
            :key="n"
            :class="$style.empty"
            :aria-label="`Empty support socket of ${s.name}`"
            @click="open = i"
          />
          <span v-if="isMain(s)" class="ml-auto text-ember-400"
            >main skill</span
          >
        </div>

        <div v-if="open === i" class="mt-3 flex flex-col gap-3">
          <p class="text-gray-400">{{ factsOf(s.name)?.text }}</p>
          <div class="flex flex-wrap items-center gap-3 text-gray-400">
            <label
              >Level
              <input
                :value="s.level"
                type="number"
                min="1"
                max="40"
                class="w-16"
                :class="$style.field"
                @change="setSkill(i, { level: numberIn($event, 40) })"
            /></label>
            <label
              >Weapon set
              <select
                :value="setOf(s)"
                :class="$style.field"
                @change="setSkill(i, { sets: setsIn($event) })"
              >
                <option value="0">Both</option>
                <option value="1">I</option>
                <option value="2">II</option>
              </select></label
            >
            <button v-if="!isMain(s)" class="btn" @click="setMain(s.name)">
              Make it the main skill
            </button>
            <button class="btn" data-test="skill-drop" @click="remove(i)">
              Remove
            </button>
          </div>
          <div v-if="s.supports.length < MOST_SUPPORTS">
            <h4 class="text-gray-100">
              {{
                ranked(s)
                  ? "Supports by the damage they add"
                  : "Supports the game suggests"
              }}
            </h4>
            <div class="mt-1 flex flex-wrap gap-1.5">
              <button
                v-for="o in offers(s)"
                :key="o.name"
                class="btn flex items-center gap-1"
                :title="textOf(o.name)"
                data-test="support"
                @click="take(i, o.name)"
              >
                {{ o.name }}
                <span v-if="o.adds != null" class="tnum text-green-400">{{
                  signed(o.adds)
                }}</span>
              </button>
            </div>
            <label class="mt-2 block text-gray-400"
              >Any other
              <input
                list="planner-supports"
                :class="$style.field"
                placeholder="Name"
                @change="other(i, $event)"
            /></label>
            <datalist id="planner-supports">
              <option v-for="[n] in SUPPORT_ROWS" :key="n" :value="n" />
            </datalist>
          </div>
        </div>
      </li>
    </ul>
    <p class="text-gray-500">
      A gem the plan's level {{ level }} can't use yet says so. Each support can
      be in use once per character, except those that say otherwise.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import ItemArt from "@/web/ui/ItemArt.vue";
import type { SkillInfo } from "./config";
import { safeOnes, skillOf, supportsFor, totalOf } from "./full-damage";
import { signed } from "./gains";
import { gemNeeds, textOf } from "./gems";
import { SKILL_ROWS, SUPPORT_ROWS } from "./skill-data";
import { factsOf } from "./style";
import { num } from "./useMoney";
import { MOST_SUPPORTS, usePlanner } from "./use-planner";

/** The skills of the build and what sits in their sockets */
const {
  skills,
  skillSet,
  planned,
  level,
  addSkill,
  dropSkill,
  setSkill,
  setMain,
} = usePlanner();
/** the character level the gem asks for, when the plan's level is below it */
function tooHigh(s: SkillInfo) {
  const need = gemNeeds(s.name, s.level);
  return need > level.value ? need : 0;
}
const open = shallowRef(-1);
const names = Object.keys(SKILL_ROWS);
const supports = new Set(SUPPORT_ROWS.map(([n]) => n));

const name = shallowRef("");
const unknown = shallowRef(false);
const match = (list: Iterable<string>, typed: string) =>
  [...list].find((n) => n.toLowerCase() === typed.trim().toLowerCase());
function put() {
  const hit = match(names, name.value);
  unknown.value = !hit && name.value.trim() !== "";
  if (!hit) return;
  addSkill(hit);
  name.value = "";
  open.value = skills.value.findIndex((s) => s.name === hit);
}
function remove(i: number) {
  dropSkill(i);
  open.value = -1;
}
const isMain = (s: SkillInfo) => skillSet.value?.main[0] === s.name;

const known = computed(() => planned.value);
function hitOf(s: SkillInfo) {
  const p = known.value;
  const hit = p && skillOf(p, s.name);
  const total = hit ? totalOf(hit, p) : 0;
  return total
    ? `${num(Math.round(total))} ${hit!.once ? "a use" : "a second"}`
    : "";
}
const ranked = (s: SkillInfo) => {
  const p = known.value;
  const hit = p && skillOf(p, s.name);
  return hit && totalOf(hit, p)
    ? safeOnes(p, hit, supportsFor(p, hit) ?? [])
    : null;
};
function offers(s: SkillInfo) {
  const free = (n: string) => !s.supports.includes(n);
  const best = ranked(s);
  if (best) {
    // of Bleed I, II and III only the best one
    const kinds = new Set<string>();
    const first = (n: string) => {
      const kind = n.replace(/ [IVX]+$/, "");
      return !kinds.has(kind) && kinds.add(kind);
    };
    return best
      .filter(
        (g) =>
          free(g.name) && supports.has(g.name) && g.more > 0 && first(g.name),
      )
      .slice(0, 12)
      .map((g) => ({ name: g.name, adds: g.more }));
  }
  return (factsOf(s.name)?.supports ?? [])
    .map((n) => SUPPORT_ROWS[n]?.[0])
    .filter((n) => n && free(n))
    .map((n) => ({ name: n, adds: null as number | null }));
}
const take = (i: number, support: string) => {
  const s = skills.value[i];
  if (s.supports.includes(support) || s.supports.length >= MOST_SUPPORTS)
    return;
  setSkill(i, { supports: [...s.supports, support] });
};
const drop = (i: number, support: string) =>
  setSkill(i, {
    supports: skills.value[i].supports.filter((g) => g !== support),
  });
function other(i: number, e: Event) {
  const el = e.target as HTMLInputElement;
  const hit = match(supports, el.value);
  if (!hit) return;
  take(i, hit);
  el.value = "";
}
const numberIn = (e: Event, most: number) =>
  Math.min(
    most,
    Math.max(1, Math.round(Number((e.target as HTMLInputElement).value)) || 1),
  );
const setOf = (s: SkillInfo) =>
  s.sets.includes(1) === s.sets.includes(2) ? 0 : s.sets.includes(1) ? 1 : 2;
const setsIn = (e: Event) => {
  const n = Number((e.target as HTMLSelectElement).value);
  return n ? [n] : [1, 2, 3];
};
</script>

<style lang="postcss" module>
.skill {
  @apply border-t border-gray-700 px-2 py-2;
}
.open {
  @apply rounded border border-gray-600 bg-gray-800;
}
.socket {
  @apply flex items-center gap-1 rounded-full border border-gray-600 bg-gray-900 py-0.5 pl-1 pr-3 text-gray-200;
  button {
    @apply px-1 text-gray-400;
    &:hover {
      @apply text-red-400;
    }
  }
}
.empty {
  width: 1.7rem;
  height: 1.7rem;
  @apply rounded-full border border-dashed border-gray-600;
  &:hover {
    @apply border-ember-500;
  }
}
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
</style>
