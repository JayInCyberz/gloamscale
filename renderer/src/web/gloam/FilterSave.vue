<template>
  <div>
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
    <div v-if="askFolder" class="mt-2">
      <input
        v-model="folder"
        :class="$style.path"
        spellcheck="false"
        placeholder="C:\Users\you\Documents\My Games\Path of Exile 2"
        aria-label="Filter folder"
      />
      <p class="mt-1 leading-snug text-gray-400">
        The game opens this folder with the folder button beside Item Filter.
      </p>
    </div>
    <section v-if="done" class="mt-3" :class="$style.next">
      <p class="text-gray-100">Now switch it on in the game:</p>
      <ol class="list-decimal pl-5 text-gray-300">
        <li>Options, Game, then Item Filter.</li>
        <li>Press the reload button beside the list.</li>
        <li>Pick Gloamscale and save.</li>
      </ol>
      <p class="mt-1 text-gray-400">
        After a later save, the reload button is enough{{
          cfg.reloadKey ? `, or ${cfg.reloadKey} in the game` : ""
        }}.
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
// Writes the loot filter into the game's folder and says how to switch it on.
import { computed, shallowRef, watch } from "vue";
import { usePoeninja } from "../background/Prices";
import { buildId } from "./builds";
import { charRows, titleOf } from "./profiles";
import { FilterError, useLoot } from "./use-loot";

const {
  cfg,
  loot,
  moved: changed,
  ready,
  choices,
  busy,
  save: write,
} = useLoot();
usePoeninja().queuePricesFetch();

const rows = computed(() => charRows(cfg.value));
/** the file in the game was made for someone else */
const other = computed(() => {
  const made = cfg.value.filterOf;
  if (!made) return null;
  if (made.char === cfg.value.charId) {
    const p = cfg.value.planner.shelf.find(
      (x) => buildId(x.guide) === made.build,
    );
    return p ? p.guide.name : null;
  }
  const r = rows.value.find((x) => x.id === made.char);
  return r ? titleOf(r) : "a character you removed";
});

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
  const moved = changed.value.length;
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
.path {
  @apply w-full rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-200;
}
.next {
  border-left: 3px solid theme("colors.ember.500");
  @apply bg-gray-900 px-3 py-2;
}
</style>
