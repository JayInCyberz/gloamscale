<template>
  <section v-if="found.rows.length" data-test="gem-quality">
    <h3 class="font-poe-sc text-lg text-gray-100">Quality for your skills</h3>
    <p class="text-gray-300">
      {{ PRISM }}s raise a skill gem up to 20% quality. This is what each of
      yours gains on top at 20%.
    </p>
    <p v-if="found.left" class="tnum text-gray-400">
      Working out the damage, {{ found.left }} to go.
    </p>
    <ul class="mt-2">
      <li
        v-for="r in shown"
        :key="r.name"
        class="flex gap-3 border-t border-gray-700 py-1"
        data-test="gem-quality-row"
      >
        <item-art :named="r.name" :size="2" quiet />
        <div class="min-w-0 flex-1">
          <p>
            <span class="text-gray-100">{{ r.name }}</span>
            <span v-if="r.has" class="tnum ml-2 text-gray-400"
              >has {{ r.has }}%</span
            >
            <span v-if="r.guide" class="ml-2 text-gray-400"
              >the build you follow has quality on it</span
            >
          </p>
          <p class="text-gray-300">{{ r.adds.join(", ") }}</p>
        </div>
        <div class="tnum w-44 shrink-0 text-right">
          <p v-if="r.main && Math.abs(r.main) >= 0.0005" class="text-green-400">
            {{ signed(r.main) }} damage
          </p>
          <p
            v-else-if="r.own && Math.abs(r.own) >= 0.0005"
            class="text-gray-100"
          >
            {{ signed(r.own) }} to its own damage
          </p>
          <p v-if="r.spirit" class="text-green-400">
            frees {{ r.spirit }} Spirit
          </p>
          <p class="text-gray-400">
            {{ r.ex == null ? "No price yet" : fmtEx(r.ex) }} for
            {{ r.prisms }}
          </p>
        </div>
      </li>
    </ul>
    <button
      v-if="found.rows.length > SHORT"
      class="btn mt-2"
      @click="all = !all"
    >
      {{ all ? "Show fewer" : `Show all ${found.rows.length}` }}
    </button>
    <p class="mt-2 text-gray-400">
      Counted at 5% a prism; the game shows what one adds before you use it.
      <template v-if="unread"
        >Gems the app hasn't read count as having none{{
          cfg.sheetKey
            ? `. In the game, ${cfg.sheetKey} on a skill gem reads it in`
            : ""
        }}.</template
      >
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import { PRISM, rankQuality } from "./gem-quality";
import { signed } from "./gains";
import ItemArt from "@/web/ui/ItemArt.vue";
import { useMoney } from "./useMoney";

const SHORT = 5;
const { fmtEx, itemEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const all = shallowRef(false);
const found = computed(() => rankQuality(cfg.value, itemEx));
const shown = computed(() => found.value.rows.slice(0, all.value ? 99 : SHORT));
const unread = computed(() => found.value.rows.some((r) => r.has == null));
</script>
