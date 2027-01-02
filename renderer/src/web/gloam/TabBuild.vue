<template>
  <div class="page-cols flex flex-col gap-5">
    <div class="flex flex-col gap-5">
      <play-box />
      <section>
        <h3 class="font-poe-sc mb-2 text-lg text-gray-100">Your resistances</h3>
        <div class="grid grid-cols-4 gap-3">
          <label v-for="el in ELEMENTS" :key="el" class="flex flex-col gap-1">
            <span class="capitalize text-gray-400">{{ el }}</span>
            <span class="flex items-center gap-1">
              <input
                type="number"
                class="tnum w-full rounded border border-gray-700 bg-gray-900 px-2 py-1 text-lg"
                :value="cfg.res[el] ?? ''"
                placeholder="?"
                @change="setRes(el, ($event.target as HTMLInputElement).value)"
              />%
            </span>
            <span class="h-1 rounded bg-gray-900"
              ><span
                class="block h-1 rounded"
                :class="
                  (cfg.res[el] ?? 0) >= RES_CAP
                    ? 'bg-green-400'
                    : 'bg-ember-500'
                "
                :style="{
                  width: `${Math.max(0, Math.min(100, ((cfg.res[el] ?? 0) / RES_CAP) * 100))}%`,
                }"
            /></span>
          </label>
        </div>
        <ui-toggle v-model="cfg.useCaps" class="mt-2"
          >Ignore resistance past {{ RES_CAP }}%</ui-toggle
        >
      </section>

      <label class="flex items-center gap-2"
        >Spend at most
        <input
          v-model.number="cfg.budgetEx"
          type="number"
          min="1"
          class="tnum w-16 rounded border border-gray-700 bg-gray-900 px-2 text-center"
        />
        exalted on one upgrade</label
      >
      <label class="flex items-center gap-2"
        >Say Skip when it sells for less than
        <input
          v-model.number="cfg.minSellEx"
          type="number"
          min="0"
          class="tnum w-16 rounded border border-gray-700 bg-gray-900 px-2 text-center"
        />
        exalted</label
      >
    </div>
    <section>
      <div class="mb-1 flex items-baseline gap-3">
        <h3 class="font-poe-sc text-lg text-gray-100">What matters to you</h3>
        <span class="text-gray-500">0 is useless, 5 is needed now</span>
        <div class="flex-1" />
        <button class="text-gray-500 hover:text-gray-200" @click="reset">
          Reset
        </button>
      </div>
      <div class="grid grid-cols-2 gap-x-6">
        <label
          v-for="key in sliders"
          :key="key"
          class="flex items-center gap-2 py-0.5"
        >
          <span class="flex-1">{{ STAT_LABELS[key] }}</span>
          <input
            v-model.number="cfg.weights[key]"
            type="range"
            min="0"
            max="5"
            step="1"
            :class="$style.range"
          />
          <span class="tnum w-3 text-right text-gray-100">{{
            cfg.weights[key] ?? 0
          }}</span>
          <span
            v-if="trying && !worked.left"
            class="tnum w-14 text-right text-gray-400"
            data-test="weight-gain"
            >{{
              worked.gains[key] ? signed(both(worked.gains[key])) : ""
            }}</span
          >
        </label>
      </div>
      <button
        v-if="idle && !every"
        class="mt-1 text-gray-500 underline hover:text-gray-200"
        data-test="weights-all"
        @click="every = true"
      >
        Show {{ idle }} more that do little for you
      </button>
      <p v-if="auto" class="mt-2 text-gray-500">
        {{
          style.eclipse
            ? "Starting values are a guess for a dual-dagger Eclipse Shadow Assassin."
            : `Starting values are a guess for ${sayStyle(style)}.`
        }}
        They follow your skills until you move one yourself.
      </p>
      <p v-else-if="byItself" class="mt-2 text-gray-500" data-test="by-itself">
        Worked out on your whole build when you read it in: what one good roll
        of each adds in damage and survival, and resistances keep at least what
        they started with. Move one yourself and they stay as you set them.
      </p>
      <p v-if="trying" class="tnum mb-1 mt-2 text-gray-300" data-test="worked">
        <template v-if="engine.error">{{ sayTrouble() }}</template>
        <template v-else-if="worked.left"
          >Trying one good roll of each on your build, {{ worked.left }} to
          go.</template
        >
        <template v-else>
          Set. The percentages are what one good roll adds in damage and
          survival together. Resistances kept at least what they had, because
          losing one costs more than one more roll adds, and stats without a
          percentage stayed as they were. Press it again after a big change to
          your gear.
        </template>
      </p>
      <switched-off v-if="trying" />
      <button
        v-if="cfg.character?.code"
        class="btn-main mr-2 mt-1"
        :disabled="trying && worked.left > 0 && !engine.error"
        data-test="weights-engine"
        @click="workOut"
      >
        Work them out on my build
      </button>
      <button
        v-if="!auto"
        class="btn mr-2 mt-1"
        data-test="weights-style"
        @click="reset"
      >
        Set them from how I play
      </button>
      <button
        v-if="fromBuild"
        class="btn mt-1"
        title="The more pieces of the build have a stat, the more it counts"
        data-test="weights-build"
        @click="takeBuild"
      >
        Set them from the build I follow
      </button>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch, watchEffect } from "vue";
import UiToggle from "@/web/ui/UiToggle.vue";
import { AppConfig } from "../Config";
import { buildWeights } from "./build-weights";
import { takeWorked, workedFor } from "./use-auto-weights";
import { engine, sayTrouble } from "./full-damage";
import SwitchedOff from "./SwitchedOff.vue";
import { both, type Gain, signed } from "./gains";
import { sameWeights, weightsFromBuild } from "./kit";
import PlayBox from "./PlayBox.vue";
import { freshWeights, sayStyle, styleOf, weightsForStyle } from "./style";
import {
  DEFAULT_WEIGHTS,
  Element,
  ELEMENTS,
  RES_CAP,
  STAT_LABELS,
} from "./build";

const cfg = computed(() => AppConfig().gloam);

function setRes(el: Element, text: string) {
  const n = Number(text);
  cfg.value.res[el] = text.trim() === "" || !Number.isFinite(n) ? null : n;
}
function reset() {
  freshWeights(cfg.value, true);
  // asked for by hand, so nothing takes their place
  cfg.value.play.worked = workedFor(cfg.value);
}
const style = computed(() => styleOf(cfg.value));
type Key = keyof typeof DEFAULT_WEIGHTS;
const KEYS = Object.keys(DEFAULT_WEIGHTS) as Key[];
const every = shallowRef(false);
/** a slider you drag to 0 stays until the page opens again */
const touched = shallowRef(new Set<Key>());
watchEffect(() => {
  const now = KEYS.filter((k) => cfg.value.weights[k]);
  if (now.some((k) => !touched.value.has(k)))
    touched.value = new Set([...touched.value, ...now]);
});
watch(
  // one string: a list would be a new one with every slider
  () => `${cfg.value.charId} ${style.value.main}`,
  () => {
    touched.value = new Set(KEYS.filter((k) => cfg.value.weights[k]));
  },
);
const sliders = computed(() =>
  every.value ? KEYS : KEYS.filter((k) => touched.value.has(k)),
);
const idle = computed(() => KEYS.length - touched.value.size);
const auto = computed(() =>
  sameWeights(cfg.value.weights, weightsForStyle(style.value)),
);
const byItself = computed(
  () =>
    !auto.value &&
    cfg.value.play.worked != null &&
    sameWeights(cfg.value.weights, cfg.value.play.auto ?? {}),
);
const fromBuild = computed(
  () => cfg.value.guide && weightsFromBuild(cfg.value.guide),
);
// ---- worked out on the whole build
const trying = shallowRef(false);
const worked = computed(() =>
  trying.value
    ? buildWeights(cfg.value)
    : { weights: {}, gains: {} as Record<string, Gain>, left: 0 },
);
const waiting = shallowRef(false);
function workOut() {
  trying.value = true;
  waiting.value = true;
}
watchEffect(() => {
  if (!waiting.value || !trying.value || worked.value.left) return;
  waiting.value = false;
  takeWorked(cfg.value, worked.value.weights);
});
function takeBuild() {
  if (fromBuild.value) cfg.value.weights = fromBuild.value;
}
</script>

<style lang="postcss" module>
.range {
  width: 6rem;
  accent-color: theme("colors.ember.500");
}
</style>
