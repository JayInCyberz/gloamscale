<template>
  <section v-if="list.length" data-test="app-news">
    <div class="flex flex-wrap items-baseline gap-x-4">
      <h3 class="font-poe-sc text-lg text-gray-100">
        {{ all ? "What came with each version" : `New in ${now}` }}
      </h3>
      <button v-if="!all" class="btn" data-test="app-news-seen" @click="done">
        Got it
      </button>
    </div>
    <p v-if="!all && list.length > 1" class="text-gray-400">
      {{ list.length }} versions since the one you had. Press one to read it.
      All of it stays under Health.
    </p>
    <ul class="max-w-3xl">
      <li v-for="v in shown" :key="v.version">
        <details :open="list.length === 1">
          <summary class="cursor-pointer py-0.5 text-gray-100">
            <span class="tnum mr-2 text-gray-400">{{ v.version }}</span>{{
              v.title
            }}
          </summary>
          <ul class="mb-2 list-disc pl-8 text-gray-300">
            <li v-for="(line, i) in v.lines" :key="i">
              <span
                v-for="(part, j) in inParts(line)"
                :key="j"
                :class="{ 'text-gray-100': part.strong }"
                >{{ part.text }}</span
              >
            </li>
          </ul>
        </details>
      </li>
    </ul>
    <button
      v-if="shown.length < list.length"
      class="text-ember-400 hover:underline"
      data-test="app-news-more"
      @click="more = true"
    >
      Show the {{ list.length - shown.length }} before these
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, shallowRef, watchEffect } from "vue";
import { Host } from "@/web/background/IPC";
import {
  type AppVersion,
  inParts,
  loadVersions,
  newSince,
  short,
} from "./app-news";
import { AppConfig, saveConfig } from "../Config";

/** every version there are notes for, not only what is new to you */
const props = defineProps<{ all?: boolean }>();
const FIRST = 6;

const cfg = computed(() => AppConfig().gloam);
const now = computed(() => short(Host.version.value));
/** known once the app answered */
const known = computed(() => now.value !== "0.0");
/** nothing read in and nothing set up yet */
const fresh = computed(
  () =>
    cfg.value.setup === "new" && !cfg.value.character && !cfg.value.worn.length,
);
const versions = shallowRef<AppVersion[]>([]);
const more = shallowRef(false);

const list = computed(() => {
  if (props.all) return versions.value;
  return known.value && !fresh.value
    ? newSince(versions.value, cfg.value.appSeen, now.value)
    : [];
});
const shown = computed(() =>
  more.value ? list.value : list.value.slice(0, FIRST),
);

function done() {
  cfg.value.appSeen = now.value;
  saveConfig();
}
// nothing is new to someone who just got the app
watchEffect(() => {
  if (known.value && fresh.value && !cfg.value.appSeen) done();
});
onMounted(async () => {
  try {
    versions.value = await loadVersions();
  } catch (e) {
    console.warn("No notes", e);
  }
});
</script>
