<template>
  <section data-test="map-times">
    <h3 class="font-poe-sc text-lg text-gray-100">Your map times</h3>
    <p v-if="!rows.length" class="text-gray-400">
      {{
        AppConfig().readClientLog
          ? "Run a few maps, and this shows which ones go quickly for you and which kill you."
          : "Each map you run can be timed by itself."
      }}
      <log-button />
    </p>
    <template v-else>
      <p class="tnum text-gray-300">
        Your usual map takes {{ sayTime(usual!) }}, from {{ runs.length }}
        {{ runs.length === 1 ? "run" : "runs" }}. Time in town doesn't count.
      </p>
      <table class="tnum mt-1 w-full max-w-3xl">
        <thead>
          <tr class="text-left text-gray-500">
            <th class="font-normal">Map</th>
            <th class="text-right font-normal">Usual time</th>
            <th class="text-right font-normal">Runs</th>
            <th class="text-right font-normal">Deaths</th>
            <th class="w-52 pl-6 font-normal" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in shown"
            :key="r.name"
            class="border-t border-gray-700"
            :data-map="r.name"
          >
            <td class="py-0.5 text-gray-100">{{ r.name }}</td>
            <td class="text-right text-gray-100">{{ sayTime(r.ms) }}</td>
            <td class="text-right text-gray-300">{{ r.runs }}</td>
            <td
              class="text-right"
              :class="r.deaths ? 'text-red-400' : 'text-gray-500'"
            >
              {{ r.deaths }}
            </td>
            <td class="pl-6" :class="r.call ? SAY[r.call][1] : 'text-gray-500'">
              {{
                r.call ? SAY[r.call][0] : r.runs < ENOUGH ? "too few runs" : ""
              }}
            </td>
          </tr>
        </tbody>
      </table>
      <div class="mt-1 flex gap-4">
        <button
          v-if="rows.length > FIRST"
          class="text-gray-400 underline hover:text-gray-100"
          @click="all = !all"
        >
          {{ all ? "Show less" : `Show all ${rows.length}` }}
        </button>
        <button
          class="text-gray-500 underline hover:text-gray-100"
          data-test="map-clear"
          @click="clear"
        >
          {{ sure ? "Yes, forget them all" : "Start over" }}
        </button>
      </div>
    </template>
    <p v-if="AppConfig().readClientLog" class="mt-1 text-gray-400">
      <button
        class="btn mr-2"
        :disabled="reading"
        data-test="map-old"
        @click="readOld"
      >
        {{ reading ? "Reading" : "Read the maps I already ran" }}</button>{{
        said || "The game's log still has them, back to the league start."
      }}
    </p>
  </section>
  <mod-tolls v-if="AppConfig().readClientLog" class="mt-4" />
</template>

<script setup lang="ts">
import LogButton from "./LogButton.vue";
import ModTolls from "./ModTolls.vue";
import { computed, shallowRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { readOldRuns, useWhere } from "./use-where";
import {
  type Call,
  callOf,
  ENOUGH,
  mapRows,
  sayTime,
  usualTime,
} from "./where";

const SAY: Record<NonNullable<Call>, [string, string]> = {
  quick: ["quick for you", "text-green-400"],
  slow: ["slow for you", "text-ember-400"],
  deadly: ["kills you often", "text-red-400"],
};
const FIRST = 10;

const { runs, zones } = useWhere();
const usual = computed(() => usualTime(runs.value));
const rows = computed(() =>
  mapRows(runs.value, zones.value)
    .map((r) => ({ ...r, call: callOf(r, usual.value) }))
    // what it has something to say about, then the most run
    .sort(
      (a, b) =>
        Number(b.runs >= ENOUGH) - Number(a.runs >= ENOUGH) || a.ms - b.ms,
    ),
);
const all = shallowRef(false);
const shown = computed(() =>
  all.value ? rows.value : rows.value.slice(0, FIRST),
);

const reading = shallowRef(false);
const said = shallowRef("");
async function readOld() {
  reading.value = true;
  try {
    const n = await readOldRuns();
    said.value = n
      ? `Found ${n} run${n === 1 ? "" : "s"}. They count for the character you use now.`
      : "No maps in it since the league started.";
  } catch {
    said.value =
      "The game's log could not be read. Check-up says whether the app finds it.";
  } finally {
    reading.value = false;
  }
}

const sure = shallowRef(false);
function clear() {
  if (!sure.value) {
    sure.value = true;
    setTimeout(() => (sure.value = false), 5000);
    return;
  }
  const mine = new Set(runs.value);
  const c = AppConfig().gloam;
  c.mapRuns = c.mapRuns.filter((r) => !mine.has(r));
  sure.value = false;
  saveConfig();
}
</script>
