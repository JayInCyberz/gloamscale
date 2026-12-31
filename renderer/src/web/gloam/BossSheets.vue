<template>
  <div ref="list" class="flex flex-col gap-4">
    <p v-if="stale" class="rounded bg-ember-900 p-2 text-gray-100">
      These sheets are more than three weeks old. Check a source for patch
      changes before a run you can't afford to lose.
    </p>
    <label class="flex items-center gap-2 text-gray-300">
      <input
        v-model="AppConfig().gloam.followBosses"
        type="checkbox"
        data-test="follow-bosses"
      />
      Open the sheet on the browser page by itself when I walk into the fight
      <span v-if="!AppConfig().readClientLog" class="text-gray-500"
        >(needs "read client log" in Settings)</span
      >
    </label>
    <section v-for="group in groups" :key="group.name">
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">{{ group.name }}</h3>
      <article
        v-for="b in group.list"
        :key="b.boss.id"
        :class="$style.boss"
        :data-boss="b.boss.id"
      >
        <button
          :class="$style.head"
          :aria-expanded="open === b.boss.id"
          @click="open = open === b.boss.id ? '' : b.boss.id"
        >
          <item-art :named="b.boss.art" :size="2.75" quiet />
          <span class="min-w-0 flex-1">
            <span class="block text-gray-100">{{ b.boss.name }}</span>
            <span class="block text-gray-500">{{ b.boss.where }}</span>
          </span>
          <span class="flex flex-wrap justify-end gap-x-2.5">
            <span v-for="t in b.boss.types" :key="t" :class="$style[t]">{{
              t
            }}</span>
          </span>
          <i
            class="fas fa-chevron-down text-xs text-gray-500"
            :class="{ 'rotate-180': open === b.boss.id }"
          />
        </button>
        <div v-if="open === b.boss.id" :class="$style.more">
          <p
            v-if="b.gaps.length"
            class="tnum text-ember-400"
            data-test="boss-gaps"
          >
            You are short on
            <template v-for="(g, i) in b.gaps" :key="g.el"
              >{{ i ? ", " : "" }}{{ g.el }} ({{ g.have }}%, aim for
              {{ g.want }}%)</template
            >.
          </p>
          <p v-if="b.boss.note" class="text-gray-300">{{ b.boss.note }}</p>
          <ul class="flex flex-col gap-1.5">
            <li v-for="a in b.boss.attacks" :key="a.name">
              <span class="flex flex-wrap items-baseline gap-x-2.5">
                <b class="text-gray-100">{{ a.name }}</b>
                <span v-for="t in a.types" :key="t" :class="$style[t]">{{
                  t
                }}</span>
                <span v-if="a.worst" class="text-red-400"
                  ><i class="fas fa-skull mr-1 text-xs" />{{ a.worst }}</span
                >
              </span>
              <span class="block text-gray-300">{{ a.avoid }}</span>
            </li>
          </ul>
          <p :class="$style.sources">
            <a v-for="s in b.sources" :key="s.url" :href="s.url" target="_blank"
              >{{ s.name }}
              <span class="tnum text-gray-500"
                >{{ s.date }}{{ s.date < LAUNCH ? ", before 1.0" : "" }}</span
              ></a
            >
          </p>
        </div>
      </article>
    </section>
    <p class="text-gray-500">
      Every attack is described by two guides, at least one updated since 1.0.
      An attack with no damage type means no guide states it. Attacks only one
      guide mentions are left out, so expect a few more in the fight.
    </p>
  </div>
</template>

<script setup lang="ts">
import { needRes } from "./style";
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed, nextTick, ref, toRef, watch } from "vue";
import { wanted } from "./nav";
import { AppConfig } from "../Config";
import { BOSSES, bossesStale, gaps, GROUPS, LAUNCH, sourcesOf } from "./bosses";

const stale = bossesStale();
const open = toRef(wanted, "boss");
// opened from the search: bring it into view
const list = ref<HTMLElement>();
watch(
  open,
  (id) =>
    nextTick(() =>
      list.value
        ?.querySelector(`[data-boss="${id}"]`)
        ?.scrollIntoView({ block: "nearest" }),
    ),
  { immediate: true },
);

const groups = computed(() =>
  GROUPS.map((name) => ({
    name,
    list: BOSSES.filter((b) => b.group === name).map((boss) => ({
      boss,
      gaps: gaps(boss, needRes(AppConfig().gloam)),
      sources: sourcesOf(boss),
    })),
  })),
);
</script>

<style lang="postcss" module>
.boss {
  @apply border-t border-gray-700;
}
.head {
  @apply flex w-full items-center gap-3 px-1 py-1.5 text-left leading-tight;
  &:hover {
    @apply bg-gray-900;
  }
}
.more {
  @apply flex flex-col gap-2 rounded bg-gray-900 p-2 leading-snug;
  margin-bottom: 0.5rem;
}
.physical {
  @apply text-gray-300;
}
.fire {
  color: #f0885f;
}
.cold {
  color: #7fb6ee;
}
.lightning {
  color: #e8cf5a;
}
.chaos {
  color: #d58ad8;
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
