<template>
  <section v-if="worn && mods.length" class="mt-2" data-test="vaal">
    <button
      class="flex items-baseline gap-2 text-left"
      :aria-expanded="open"
      data-test="vaal-open"
      @click="open = !open"
    >
      <i
        class="fas fa-chevron-right text-xs text-gray-500"
        :class="{ 'rotate-90': open }"
      />
      <b class="text-gray-100">A Vaal Orb on it?</b>
      <span class="text-gray-400">{{
        unique ? "Only if you could replace it" : "Not while you need it"
      }}</span>
    </button>
    <div v-if="open" class="mt-1 flex flex-col gap-2 leading-snug">
      <p class="text-gray-300">
        It can't be undone, and nothing can change the piece after that. One of
        these happens; the game doesn't publish how often:
      </p>
      <ul class="list-disc pl-5 text-gray-300">
        <li v-for="c in can" :key="c">{{ c }}</li>
        <li>It gets one of these {{ mods.length }} enchantments.</li>
      </ul>
      <p v-if="engine.error && left" class="text-gray-400">
        {{ sayTrouble() }}
      </p>
      <p v-else-if="left" class="tnum text-gray-400">
        Trying them on your build, {{ left }} to go.
      </p>
      <template v-else>
        <table v-if="good.length" class="tnum w-full">
          <tr
            v-for="r in good"
            :key="r.text"
            class="border-t border-gray-700"
            data-test="vaal-row"
          >
            <td class="py-1 pr-3 text-gray-100">{{ r.text }}</td>
            <td class="whitespace-nowrap py-1 text-right text-green-400">
              {{ sayGain(r.gain!) }}
            </td>
          </tr>
        </table>
        <p v-if="rest.length" class="text-gray-500">
          {{ good.length ? "The rest do" : "They do" }} little for you or have
          no number: {{ rest.map((r) => r.text).join("; ") }}.
        </p>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { ItemRarity, type ParsedItem } from "@/parser";
import { AppConfig } from "../Config";
import type { FitResult } from "./build";
import { engine, sayTrouble } from "./full-damage";
import { both, sayGain } from "./gains";
import { rankVaal, vaalCan, vaalMods } from "./vaal";

const props = defineProps<{ item: ParsedItem; fit: FitResult }>();
const open = shallowRef(false);
watch(
  () => props.item.rawText,
  () => (open.value = false),
);

const cfg = computed(() => AppConfig().gloam);
const unique = computed(() => props.item.rarity === ItemRarity.Unique);
const worn = computed(() =>
  props.fit.own &&
  !props.item.isCorrupted &&
  !props.item.isMirrored &&
  !props.item.isSanctified
    ? cfg.value.worn.find((w) => w.slot === props.fit.slot)
    : undefined,
);
const mods = computed(() => vaalMods(props.item.category, props.item.rawText));
const can = computed(() => vaalCan(props.item.category!, unique.value));
const rows = computed(() =>
  open.value && worn.value
    ? rankVaal(
        cfg.value,
        { ...worn.value, category: props.item.category },
        props.item.rawText,
      )
    : [],
);
const left = computed(
  () => rows.value.filter((r) => r.gain === undefined).length,
);
const good = computed(() =>
  rows.value.filter((r) => r.gain && both(r.gain) > 0.005),
);
const rest = computed(() => rows.value.filter((r) => !good.value.includes(r)));
</script>
