<template>
  <div class="page-cols flex flex-col gap-5">
    <div class="flex flex-col gap-5">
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
          v-for="(_, key) in DEFAULT_WEIGHTS"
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
        </label>
      </div>
      <p class="mt-2 text-gray-500">
        {{
          cls === "Shadow"
            ? "Starting values are a guess for a dual-dagger Eclipse Shadow Assassin."
            : `Starting values are a guess for a ${cls}.`
        }}
      </p>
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
import { computed } from "vue";
import UiToggle from "@/web/ui/UiToggle.vue";
import { AppConfig } from "../Config";
import { weightsFor, weightsFromBuild } from "./kit";
import { classNow } from "./profiles";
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
  cfg.value.weights = weightsFor(cls.value);
}
const cls = computed(() => classNow(cfg.value) || "Shadow");
const fromBuild = computed(
  () => cfg.value.guide && weightsFromBuild(cfg.value.guide),
);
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
