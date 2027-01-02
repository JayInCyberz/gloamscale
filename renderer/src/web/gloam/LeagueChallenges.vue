<template>
  <section data-path="challenges">
    <button
      :class="$style.title"
      :aria-expanded="shown"
      data-test="challenges"
      @click="shown = !shown"
    >
      <span class="min-w-0 flex-1">
        <span class="font-poe-sc block text-lg text-gray-100"
          >League challenges</span
        >
        <span class="tnum block text-gray-400">{{ sayChallenges(known) }}</span>
      </span>
      <i
        class="fas fa-chevron-down text-xs text-gray-500"
        :class="{ 'rotate-180': shown }"
      />
    </button>
    <template v-if="shown">
      <p class="my-1 leading-snug text-gray-400">
        The rewards are looks only, and you can earn them only in this league.
        Your level, the campaign bonuses and the steps above count by
        themselves; tick the rest.
      </p>
      <article v-for="c in CHALLENGES" :key="c.id" :class="$style.row">
        <button
          :class="$style.head"
          :aria-expanded="open === c.id"
          :disabled="!c.parts.length"
          :data-challenge="c.id"
          @click="open = open === c.id ? '' : c.id"
        >
          <span class="min-w-0 flex-1">
            <span class="block text-gray-100">{{ c.name }}</span>
            <span class="block text-gray-400">{{ c.what }}</span>
          </span>
          <span
            class="tnum shrink-0"
            :class="
              countOf(c, known) >= c.need ? 'text-green-400' : 'text-gray-100'
            "
            >{{
              c.level
                ? `level ${known.level}`
                : `${countOf(c, known)} of ${c.need}`
            }}</span
          >
          <i
            v-if="c.parts.length"
            class="fas fa-chevron-down text-xs text-gray-500"
            :class="{ 'rotate-180': open === c.id }"
          />
          <span v-else class="w-3" />
        </button>
        <div v-if="open === c.id" :class="$style.more">
          <p v-if="c.tip">{{ c.tip }}</p>
          <p v-if="c.id === 'forgemaster' && cheapest" class="tnum">
            Cheapest way there: {{ cheapest.names.join(", ") }}. Together about
            {{ fmtEx(cheapest.ex) }}.
          </p>
          <div :class="$style.parts">
            <label v-for="p in c.parts" :key="p.text" :class="$style.part">
              <input
                type="checkbox"
                :checked="partDone(p, known)"
                :data-part="p.id ?? p.bonus![0]"
                @change="tick(p)"
              />
              <span
                class="min-w-0 flex-1"
                :class="partDone(p, known) ? 'text-gray-500' : 'text-gray-100'"
                >{{ p.text }}</span
              >
              <span
                v-if="p.material && !ssf && itemEx(p.material)"
                class="tnum text-gray-400"
                >{{ fmtEx(itemEx(p.material)!) }}</span
              >
              <button
                v-if="p.boss"
                class="btn shrink-0"
                @click.prevent="show({ tab: 'farm', view: 'bosses' }, p.boss)"
              >
                How to fight it
              </button>
            </label>
          </div>
        </div>
      </article>
      <p :class="$style.sources" class="mt-2">
        <a
          v-for="s in CHALLENGE_SOURCES"
          :key="s.url"
          :href="s.url"
          target="_blank"
          >{{ s.name }}
          <span class="text-gray-500">{{ ageText(s.date) }}</span></a
        >
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
// The league's eight challenges, with what you have of each
import { computed, shallowRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import {
  CHALLENGE_SOURCES,
  CHALLENGES,
  cheapestUse,
  countOf,
  type Known,
  type Part,
  partDone,
  sayChallenges,
} from "./challenges";
import { ageText } from "./farms";
import { show, wanted } from "./nav";
import { playOf } from "./style";
import { useMoney } from "./useMoney";

const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const ssf = computed(() => playOf(cfg.value).ssf);
const shown = computed({
  get: () => wanted.path === "challenges",
  set: (on) => {
    wanted.path = on ? "challenges" : "";
  },
});
const open = shallowRef("");
const known = computed((): Known => ({
  steps: cfg.value.atlas.done ?? [],
  bonuses: cfg.value.campaignDone,
  level: cfg.value.level,
}));
const cheapest = computed(() =>
  ssf.value ? null : cheapestUse(known.value, itemEx),
);
function tick(p: Part) {
  const ids = p.bonus ?? [p.id!];
  const off = partDone(p, known.value);
  const flip = (list: string[]) =>
    off
      ? list.filter((x) => !ids.includes(x))
      : [...new Set([...list, ...ids])];
  if (p.bonus) cfg.value.campaignDone = flip(cfg.value.campaignDone);
  else cfg.value.atlas.done = flip(cfg.value.atlas.done ?? []);
  saveConfig();
}
</script>

<style lang="postcss" module>
.title,
.head {
  @apply flex w-full items-center gap-3 px-1 py-1.5 text-left leading-tight;
  &:hover:not(:disabled) {
    @apply bg-gray-900;
  }
}
.title {
  @apply px-0;
}
.row {
  @apply border-t border-gray-700;
}
.more {
  @apply mb-2 flex flex-col gap-1.5 rounded bg-gray-900 p-2 leading-snug text-gray-300;
}
.parts {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
  @apply gap-x-8;
}
.part {
  @apply flex cursor-pointer items-baseline gap-2.5 py-0.5 leading-snug;
  input {
    accent-color: theme("colors.ember.500");
  }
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
