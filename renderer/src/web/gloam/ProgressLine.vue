<template>
  <details v-if="since" class="mt-2 text-gray-400" data-test="progress">
    <summary class="cursor-pointer">
      Since {{ day(since.at) }}:
      <span v-for="(s, i) in since.steps" :key="s.what" class="tnum"
        >{{ i ? ", " : "" }}{{ s.what }} {{ s.from }}{{ s.unit }} to
        <b :class="s.to > s.from ? 'text-green-400' : 'text-red-400'"
          >{{ s.to }}{{ s.unit }}</b
        ></span
      >
    </summary>
    <table class="tnum mt-2 w-full max-w-2xl">
      <tr class="text-left text-gray-500">
        <th class="font-normal">Read in</th>
        <th class="font-normal">Level</th>
        <th v-for="el in ELEMENTS" :key="el" class="font-normal capitalize">
          {{ el }}
        </th>
        <th class="font-normal">Life</th>
        <th class="font-normal">Energy shield</th>
      </tr>
      <tr v-for="r in newest" :key="r.at">
        <td>{{ day(r.at) }}, {{ time(r.at) }}</td>
        <td>{{ r.level }}</td>
        <td v-for="el in ELEMENTS" :key="el">
          {{ r.res[el] == null ? "?" : `${r.res[el]}%` }}
        </td>
        <td>{{ r.life ?? "?" }}</td>
        <td>{{ r.es ?? "?" }}</td>
      </tr>
    </table>
  </details>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AppConfig } from "../Config";
import { ELEMENTS } from "./config";
import { sinceThen } from "./progress";

/** How far you came since you read your character in before */
const list = computed(() => AppConfig().gloam.progress);
const since = computed(() => sinceThen(list.value));
const newest = computed(() => [...list.value].reverse());
const day = (at: number) =>
  new Date(at).toLocaleDateString([], { day: "numeric", month: "long" });
const time = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
</script>
