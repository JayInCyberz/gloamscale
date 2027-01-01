<template>
  <section :class="$style.box" data-test="gear-box">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span class="text-gray-100">Read your gear in</span>
      <span v-if="!on" class="flex-1 text-gray-400">
        Press Start, open your inventory in the game and
        <template v-if="cfg.quickKey"
          >press <kbd>{{ cfg.quickKey }}</kbd></template
        ><template v-else>price check</template>
        on each piece you wear, each flask and charm, each jewel, each skill gem
        and each Prospero's Coin. Each goes to its place by itself, without a
        search.
      </span>
      <span v-else class="flex-1 text-gray-300" data-test="gear-next">
        <template v-if="left.length"
          >Still to read: {{ inText(left) }}.</template
        >
        <template v-else-if="jewels.length"
          >Every slot is read in. Press Done after your last jewel.</template
        >
        <template v-else
          >Every slot is read in. Now your jewels, or press Done.</template
        >
      </span>
      <button v-if="!on" class="btn" data-test="gear-start" @click="start">
        Start
      </button>
      <template v-else>
        <button
          v-if="read!.took.length || read!.jewels"
          class="btn"
          @click="putBack"
        >
          Put the old ones back
        </button>
        <button class="btn" data-test="gear-done" @click="done">Done</button>
      </template>
    </div>
    <template v-if="on">
      <p class="mt-1 text-gray-400">
        Weapons in this order: main hand, off hand, then the same for your
        second set. If nothing happens on a jewel in your tree, put it in your
        inventory for a moment; skills can be named under Build as well. It
        stops by itself after 10 minutes without a piece.
      </p>
      <ul v-if="pieces.length" class="mt-1">
        <li
          v-for="p in pieces"
          :key="p.slot"
          class="flex items-center gap-2"
          data-test="gear-piece"
        >
          <select
            v-if="p.slots.length > 1"
            :class="$style.slot"
            :value="p.slot"
            :aria-label="`Where you wear ${p.name}`"
            @change="move(p.slot, $event)"
          >
            <option v-for="s in p.slots" :key="s" :value="s">{{ s }}</option>
          </select>
          <span v-else class="w-36 text-gray-400">{{ p.slot }}</span>
          <span class="text-gray-100">{{ p.name }}</span>
        </li>
      </ul>
      <p v-if="read!.belt" class="mt-1 flex gap-2" data-test="gear-belt">
        <span class="w-36 shrink-0 text-gray-400">Flasks, charms</span>
        <span class="text-gray-100">{{
          (cfg.readBelt ?? []).map((b) => b.unique ?? b.base).join(", ")
        }}</span>
      </p>
      <p
        v-for="(c, i) in read!.coins ? (cfg.readCoins ?? []) : []"
        :key="`coin-${i}`"
        class="mt-1 flex gap-2"
        data-test="gear-coin"
      >
        <span class="w-36 shrink-0 text-gray-400">Coin {{ i + 1 }}</span>
        <span class="text-gray-100">{{ whole(c).join(", ") }}</span>
      </p>
      <ul v-if="jewels.length" class="mt-1">
        <li
          v-for="(j, i) in jewels"
          :key="i"
          class="flex items-center gap-2"
          data-test="gear-jewel"
        >
          <span class="w-36 text-gray-400">Jewel {{ i + 1 }}</span>
          <span class="flex-1 text-gray-100">{{ j.name }}</span>
          <button
            class="text-gray-400 hover:text-gray-100"
            :aria-label="`Leave out ${j.name}`"
            @click="leaveOut(i)"
          >
            Leave out
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useIntervalFn } from "@vueuse/core";
import { computed, shallowRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { whole } from "./words";
import { gearOn, moveTo, startGear, stillToRead, wearable } from "./gear-read";

const cfg = computed(() => AppConfig().gloam);
const now = shallowRef(Date.now());
useIntervalFn(() => (now.value = Date.now()), 15_000);
const read = computed(() => cfg.value.gearRead ?? undefined);
const on = computed(() => gearOn(read.value, cfg.value.charId, now.value));
const left = computed(() => stillToRead(read.value!));
const pieces = computed(() =>
  read.value!.took.flatMap((slot) => {
    const w = cfg.value.worn.find((x) => x.slot === slot);
    return w ? [{ slot, name: w.name, slots: wearable(w.category) }] : [];
  }),
);
const jewels = computed(() =>
  read.value?.jewels ? (cfg.value.readJewels ?? []) : [],
);
const inText = (slots: string[]) =>
  slots
    .map((s, i) => (i ? s.toLowerCase().replace("set i ", "set I ") : s))
    .join(", ");

function start() {
  now.value = Date.now();
  cfg.value.gearRead = startGear(
    cfg.value.charId,
    cfg.value.worn,
    now.value,
    cfg.value.readJewels,
  );
  saveConfig();
}
function done() {
  cfg.value.gearRead = null;
  saveConfig();
}
function putBack() {
  cfg.value.worn = read.value!.before;
  cfg.value.readJewels = read.value!.jewelsBefore ?? [];
  done();
}
function leaveOut(at: number) {
  const rest = jewels.value.filter((_, i) => i !== at);
  cfg.value.readJewels = rest;
  cfg.value.gearRead = { ...read.value!, jewels: rest.length };
  saveConfig();
}
function move(from: string, e: Event) {
  const to = (e.target as HTMLSelectElement).value;
  const next = moveTo(cfg.value.worn, read.value!, from, to);
  cfg.value.worn = next.worn;
  cfg.value.gearRead = next.read;
  saveConfig();
}
</script>

<style lang="postcss" module>
.box {
  @apply rounded border border-gray-700 bg-gray-900 px-3 py-2 leading-snug;
  kbd {
    @apply rounded border border-gray-600 px-1 text-gray-200;
  }
}
.slot {
  @apply w-36 rounded border border-gray-700 bg-gray-800 px-1 text-gray-200;
}
</style>
