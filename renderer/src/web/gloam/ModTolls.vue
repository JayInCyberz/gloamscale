<template>
  <section data-test="mod-tolls">
    <h3 class="font-poe-sc text-lg text-gray-100">Waystone mods you die to</h3>
    <p v-if="!rows.length" class="text-gray-400">
      Check a waystone in the game right before you open the map with it.
      {{
        runs.length
          ? `The mods of ${runs.length} map${runs.length === 1 ? " is" : "s are"} known so far; it takes a few more to compare them.`
          : "Its mods are kept with the map, and after a few maps this shows which of them kill you."
      }}
    </p>
    <template v-else>
      <p class="text-gray-300">
        From {{ runs.length }} maps of which you checked the waystone right
        before.
        <template v-if="!rows[0].sure"
          >No mod stands out yet: the differences can be luck.</template
        >
      </p>
      <table class="tnum mt-1 w-full max-w-3xl">
        <thead>
          <tr class="text-left text-gray-500">
            <th class="font-normal">Mod</th>
            <th class="w-36 text-right font-normal">Died with it</th>
            <th class="w-36 text-right font-normal">Without it</th>
            <th class="w-40 pl-6 font-normal" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="t in all ? rows : rows.slice(0, FIRST)"
            :key="t.ref"
            class="border-t border-gray-700 align-baseline"
          >
            <td class="py-0.5 text-gray-100">{{ sayMod(t.ref) }}</td>
            <td
              class="text-right"
              :class="t.sure ? 'text-red-400' : 'text-gray-300'"
            >
              {{ t.died }} of {{ t.runs }}
            </td>
            <td class="text-right text-gray-300">
              {{ t.othersDied }} of {{ t.others }}
            </td>
            <td class="pl-6">
              <span v-if="marks[t.ref] === 'never'" class="text-gray-400"
                >you never run it</span
              >
              <button
                v-else-if="t.sure"
                class="text-gray-400 underline hover:text-gray-100"
                @click="never(t.ref)"
              >
                Never run it
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <button
        v-if="rows.length > FIRST"
        class="mt-1 text-gray-400 underline hover:text-gray-100"
        @click="all = !all"
      >
        {{ all ? "Show less" : `Show all ${rows.length}` }}
      </button>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { known, sayMod, tollsOf } from "./mod-tolls";
import { markMod } from "./my-waystone";
import { useWhere } from "./use-where";

const FIRST = 8;
const where = useWhere();
const cfg = computed(() => AppConfig().gloam);
const runs = computed(() => known(where.runs.value));
const rows = computed(() => tollsOf(where.runs.value, cfg.value.mapMods));
const marks = computed(() => cfg.value.mapRules);
const all = shallowRef(false);
function never(ref: string) {
  markMod(cfg.value, ref, "never");
  saveConfig();
}
</script>
