<template>
  <div class="flex flex-col gap-4">
    <section class="flex items-start gap-6">
      <div>
        <p class="mb-1 text-gray-400">Drops to show</p>
        <div :class="$style.pick" role="group" aria-label="Drops to show">
          <button
            v-for="(b, i) in BASES"
            :key="b.file"
            :aria-pressed="strict === i"
            :class="{ [$style.on]: strict === i }"
            @click="set({ strict: i })"
          >
            {{ b.name }}
          </button>
        </div>
        <label class="mt-3 flex items-center gap-2">
          <input
            type="checkbox"
            :checked="loot.gear"
            @change="set({ gear: !loot.gear })"
          />
          Highlight rares your build can wear
        </label>
        <p v-if="loot.gear" class="mt-1 leading-snug text-gray-400">
          {{ weapons.join(", ") }}, {{ yours }} pieces{{ ringText }}.
        </p>
        <label class="mt-3 flex items-center gap-2">
          <input
            type="checkbox"
            :checked="own"
            data-test="loot-own"
            @change="set({ own: !own })"
          />
          Strict: only my class and what sells
        </label>
        <p v-if="own" class="mt-1 max-w-md leading-snug text-gray-400">
          Hides
          {{ theirs ? `pieces with ${theirs} and` : "" }}
          weapons other than {{ list(weapons).toLowerCase() }} unless they could
          sell. Currency under {{ fmtEx(cfg.minSellEx / 2) }} is shown plain.
        </p>
      </div>
      <div class="flex-1" />
      <div class="w-80">
        <p class="mb-1 text-gray-400">
          For
          <b class="text-gray-100">{{ me }}</b>, {{ cls }}, level {{ level }}
        </p>
        <button
          class="btn-main w-full"
          :disabled="busy || !ready"
          data-test="loot-save"
          @click="save"
        >
          {{ busy ? "Saving…" : "Save filter to the game" }}
        </button>
        <p v-if="error" class="mt-1 leading-snug text-red-400">{{ error }}</p>
        <p v-else-if="status" class="mt-1 leading-snug text-gray-300">
          {{ status }}
        </p>
        <label class="mt-2 flex items-start gap-2 leading-snug">
          <input
            type="checkbox"
            :checked="cfg.autoLoot"
            data-test="loot-auto"
            @change="setAuto(!cfg.autoLoot)"
          />
          Write it again when I switch character or gain 5 levels
        </label>
        <div v-if="askFolder" class="mt-2">
          <input
            v-model="folder"
            :class="$style.path"
            spellcheck="false"
            placeholder="C:\Users\you\Documents\My Games\Path of Exile 2"
            aria-label="Filter folder"
          />
          <p class="mt-1 leading-snug text-gray-400">
            The game opens this folder with the folder button beside Item
            Filter.
          </p>
        </div>
      </div>
    </section>

    <section v-if="done" :class="$style.next">
      <p class="text-gray-100">Now switch it on in the game:</p>
      <ol class="list-decimal pl-5 text-gray-300">
        <li>Options, Game, then Item Filter.</li>
        <li>Press the reload button beside the list.</li>
        <li>Pick Gloamscale and save.</li>
      </ol>
      <p class="mt-1 text-gray-400">
        After a later save, the reload button is enough.
      </p>
    </section>

    <section v-if="!ready" class="text-gray-400">
      Prices have not loaded yet. Check your connection and the league in
      Settings.
    </section>
    <section v-for="(t, i) in groups" v-else :key="t.name">
      <h3 class="mb-1 flex items-baseline gap-2">
        <span class="font-poe-sc text-lg text-gray-100">{{ t.name }}</span>
        <span class="tnum text-gray-500">{{ t.drops.length }}</span>
      </h3>
      <p v-if="!t.drops.length" class="text-gray-500">None right now.</p>
      <ul class="flex flex-wrap gap-1">
        <li
          v-for="d in t.drops.slice(0, open === i ? undefined : 10)"
          :key="d.name"
          class="tnum rounded-sm border px-1.5 leading-snug"
          :style="{
            color: t.text,
            background: t.back,
            borderColor: t.text,
          }"
        >
          {{ d.name }} <b>{{ fmtEx(d.ex) }}</b>
        </li>
        <li v-if="t.drops.length > 10">
          <button class="btn" @click="open = open === i ? null : i">
            {{ open === i ? "Fewer" : `${t.drops.length - 10} more` }}
          </button>
        </li>
      </ul>
    </section>

    <p class="leading-snug text-gray-500">
      Every other drop follows NeverSink's filter, and drops neither knows stay
      visible. A filter can't tell what an unidentified item rolled, so check
      what it shows you.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { saveConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { LootConfig } from "./config";
import { BASES, movedSince } from "./loot";
import { charRows, titleOf } from "./profiles";
import { FilterError, useLoot } from "./use-loot";
import { useMoney } from "./useMoney";

const {
  cfg,
  loot,
  level,
  strict,
  own,
  cls,
  weapons,
  not,
  short,
  tiers,
  drops,
  ready,
  choices,
  busy,
  save: write,
} = useLoot();
const { fmtEx } = useMoney();
usePoeninja().queuePricesFetch();

const open = shallowRef<number | null>(null);
const groups = computed(() =>
  (tiers.value ?? []).map((t, i) => ({
    ...t,
    drops: drops.value.filter((d) => d.tier === i),
  })),
);
const ringText = computed(() =>
  short.value.length
    ? `, and rings with ${short.value.join(" or ")} resistance`
    : "",
);
const NAMES = {
  armour: "armour",
  evasion: "evasion",
  es: "energy shield",
} as const;
const list = (words: string[]) => words.join(" or ");
const yours = computed(() =>
  (["evasion", "es", "armour"] as const)
    .filter((d) => !not.value.includes(d))
    .map((d) => NAMES[d])
    .join(" and "),
);
const theirs = computed(() => list(not.value.map((d) => NAMES[d])));

const rows = computed(() => charRows(cfg.value));
const me = computed(() => titleOf(rows.value.find((r) => r.now)!));
/** the file in the game was made for someone else */
const other = computed(() => {
  const made = cfg.value.filterOf;
  if (!made || made.char === cfg.value.charId) return null;
  const r = rows.value.find((x) => x.id === made.char);
  return r ? titleOf(r) : "a character you removed";
});

function set(change: Partial<LootConfig>) {
  Object.assign(loot.value, change);
  saveConfig();
}
function setAuto(on: boolean) {
  cfg.value.autoLoot = on;
  saveConfig();
}

// ----------------------------------------------------------------- saving
const error = shallowRef("");
const done = shallowRef(false);
const askFolder = shallowRef(Boolean(loot.value.folder));
const folder = shallowRef(loot.value.folder);
watch(
  () => cfg.value.charId,
  () => {
    done.value = false;
    error.value = "";
  },
);

const status = computed(() => {
  if (other.value) return `The game has the filter for ${other.value} now.`;
  const s = loot.value.saved;
  if (!s) return "";
  const when = new Date(s.at).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const moved = drops.value.length
    ? movedSince(s.tiers, drops.value).length
    : 0;
  const why =
    s.choices !== choices.value
      ? "Your choices or level changed since, so save it again."
      : moved
        ? `${moved} drop${moved > 1 ? "s" : ""} changed value since, so save it again.`
        : "Still up to date.";
  return `Saved ${when}. ${why}`;
});

async function save() {
  error.value = "";
  done.value = false;
  try {
    done.value = await write(folder.value);
    askFolder.value = folder.value.trim() !== "";
  } catch (e) {
    if (e instanceof FilterError) {
      askFolder.value ||= e.askFolder;
      error.value = e.message;
      return;
    }
    console.error(e);
    error.value = `The filter was not saved: ${(e as Error).message}`;
  }
}
</script>

<style lang="postcss" module>
.pick {
  @apply inline-flex overflow-hidden rounded border border-gray-700;
  button {
    @apply px-3 py-1.5 leading-none text-gray-400;
    &:hover {
      @apply text-gray-100;
    }
    &.on {
      @apply bg-gray-700 text-gray-100;
    }
  }
}
.path {
  @apply w-full rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-200;
}
.next {
  border-left: 3px solid theme("colors.ember.500");
  @apply bg-gray-900 px-3 py-2;
}
</style>
