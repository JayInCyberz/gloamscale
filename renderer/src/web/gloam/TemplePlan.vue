<template>
  <div class="flex flex-col gap-3" data-test="temple-plan">
    <div :class="$style.part">
      <p class="text-gray-100">Which room goes beside which</p>
      <p class="text-gray-400">
        Press the rooms on your cards and the ones that stand already. The names
        in brackets are what a card says at tier 1.
      </p>
      <p class="flex flex-wrap gap-1.5">
        <button
          v-for="r in ROOMS"
          :key="r.id"
          class="btn"
          :class="{ 'text-gray-100 ring-1 ring-ember-500': has(r.id) }"
          :aria-pressed="has(r.id)"
          :data-room="r.id"
          @click="toggle(r.id)"
        >
          {{ r.name }} <span class="text-gray-400">({{ r.first }})</span>
        </button>
        <button v-if="picked.length" class="btn" @click="keep([])">
          Clear
        </button>
      </p>
      <ul v-if="placed.length" class="flex flex-col gap-2">
        <li v-for="p in placed" :key="p.room.id" :data-placed="p.room.id">
          <p>
            <span class="text-gray-100">{{ p.room.name }}</span>
            <span class="text-gray-400">, for {{ p.room.pays }}</span>
          </p>
          <p v-if="p.beside.length" class="text-green-400">
            Put it beside your {{ list(p.beside) }}: that raises it a tier.
          </p>
          <p v-if="p.raises.length" class="text-green-400">
            It raises your {{ list(p.raises) }} when it stands beside.
          </p>
          <p v-if="p.wants.length">
            Keep a place beside it for: {{ list(p.wants) }}.
          </p>
          <p v-if="p.power">
            {{ p.power === 1 ? "One Generator" : "Two Generators" }} can raise
            it too, through a Path whose exit points at the
            {{ p.power === 1 ? "Generator" : "Generators"
            }}{{ p.lacksPower ? ". You have none yet" : "" }}.
          </p>
          <p v-if="p.room.also" class="text-gray-400">{{ p.room.also }}</p>
        </li>
      </ul>
    </div>

    <div :class="$style.part">
      <p class="text-gray-100">Three ways to use it</p>
      <p v-for="l in LAYOUTS" :key="l.name" class="text-gray-400">
        <span class="text-gray-200">{{ l.name }}.</span> {{ l.how }}
        <span class="text-gray-200">{{ l.pays }}</span>
      </p>
    </div>

    <div :class="$style.part">
      <p class="text-gray-100">What it drops to sell</p>
      <table class="tnum self-start">
        <tr v-for="g in goods" :key="g.name">
          <td class="py-0.5 pr-6">{{ g.name }}</td>
          <td class="py-0.5 pr-6 text-gray-400">{{ g.does }}</td>
          <td v-if="!ssf" class="py-0.5 text-right">
            {{ g.ex == null ? "no price" : fmtEx(g.ex) }}
          </td>
        </tr>
      </table>
    </div>

    <div :class="$style.part">
      <p class="text-gray-100">Medallions</p>
      <p v-for="[name, does] in MEDALLIONS" :key="name" class="text-gray-400">
        <span class="text-gray-200">{{ name }}:</span> {{ does }}
      </p>
    </div>

    <ul class="list-disc pl-5">
      <li v-for="t in TEMPLE_TIPS" :key="t">{{ t }}</li>
    </ul>
    <p :class="$style.sources">
      <a v-for="s in TEMPLE_SOURCES" :key="s.url" :href="s.url" target="_blank"
        >{{ s.name }}
        <span class="text-gray-500">{{ ageText(s.date) }}</span></a
      >
    </p>
  </div>
</template>

<script setup lang="ts">
// The Vaal Temple's rooms, inside its path
import { computed } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { ageText } from "./farms";
import { playOf } from "./style";
import { useMoney } from "./useMoney";
import {
  LAYOUTS,
  MEDALLIONS,
  placings,
  ROOMS,
  TEMPLE_SOURCES,
  TEMPLE_TIPS,
  templePays,
} from "./temple";

const list = (a: string[]) => a.join(", ").replace(/, ([^,]*)$/, " and $1");
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const ssf = computed(() => playOf(cfg.value).ssf);

const picked = computed(() => cfg.value.atlas.temple ?? []);
const has = (id: string) => picked.value.includes(id);
function keep(ids: string[]) {
  cfg.value.atlas.temple = ids;
  saveConfig();
}
const toggle = (id: string) =>
  keep(has(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id]);
const placed = computed(() => placings(picked.value));
const goods = computed(() => templePays(ssf.value ? () => null : itemEx));
</script>

<style lang="postcss" module>
.part {
  @apply flex flex-col gap-1.5 border-t border-gray-700 pt-2;
}
.sources {
  @apply flex flex-wrap gap-x-4;
  a {
    @apply text-gray-300 underline;
    &:hover {
      @apply text-gray-100;
    }
  }
}
</style>
