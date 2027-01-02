<template>
  <section v-if="fit" data-test="buff-fit">
    <h3 class="font-poe-sc text-lg text-gray-100">
      Your buffs don't all fit in your Spirit
    </h3>
    <p class="tnum text-gray-300">
      They ask for {{ fit.spirit + fit.over }} Spirit and you have
      {{ fit.spirit }}, so the game can't keep all of them on.
    </p>
    <p v-if="unread" class="text-ember-400">
      Your own Spirit isn't read in, so this is a guess from your gear and the
      campaign. Open your character panel in the game and press
      {{ cfg.sheetKey || "the key for it" }}.
    </p>
    <p v-if="engine.error" class="text-gray-400">{{ sayTrouble() }}</p>
    <p v-else-if="fit.left" class="tnum text-gray-400">
      Trying your build without each, {{ fit.left }} to go.
    </p>
    <template v-else-if="fit.ways.length">
      <p class="mt-2 text-gray-100">To fit, leave out any of these:</p>
      <ul>
        <li
          v-for="way in fit.ways.slice(0, FEW)"
          :key="way.map(nameHeld).join()"
          data-test="buff-way"
          class="tnum text-gray-300"
        >
          {{ listed(way.map(nameHeld)) }}: {{ freed(way) }} Spirit
        </li>
      </ul>
      <p class="tnum mt-2 text-gray-400">
        Or get {{ fit.over }} more Spirit, on your amulet or body armour. Some
        supports take Spirit too, and are counted in their buff's number.
      </p>
      <p
        v-for="r in saving"
        :key="r.name"
        class="tnum text-gray-300"
        data-test="buff-quality"
      >
        20% quality on {{ r.name }} frees {{ r.spirit }} Spirit{{
          r.spirit! >= fit.over ? ", so they all fit" : ""
        }}: {{ r.prisms }} {{ PRISM }}s{{
          r.ex == null ? "" : `, about ${fmtEx(r.ex)}`
        }}.
      </p>
      <p v-if="coin" class="tnum text-gray-300" data-test="buff-coin">
        Or keep them all on. {{ coin.title }}. {{ coin.why }}
      </p>
      <p v-if="fit.guessed.length" class="mt-2 text-ember-400">
        The supports on {{ listed(fit.guessed) }} aren't named, so your guide's
        are counted. Name yours further up if they are others.
      </p>
      <ul class="mt-2">
        <li
          v-for="b in fit.rows"
          :key="nameHeld(b)"
          :class="[
            'flex gap-3 py-1',
            b.on ? 'pl-10' : 'border-t border-gray-700',
          ]"
        >
          <item-art :named="b.name" :size="1.75" quiet />
          <div class="min-w-0 flex-1">
            <p class="text-gray-100">{{ nameHeld(b) }}</p>
            <p class="text-gray-400">{{ b.text }}</p>
          </div>
          <div class="tnum w-40 shrink-0 text-right">
            <p class="text-gray-300">{{ b.spirit }} Spirit</p>
            <p class="text-gray-400">
              {{ counts(b) ? `${sayGain(b.gain)} without it` : "no number" }}
            </p>
          </div>
        </li>
      </ul>
      <p v-if="!fit.rows.every(counts)" class="mt-2 text-gray-400">
        "No number" means that Path of Building doesn't count what it does. Go
        by what it says then.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AppConfig } from "../Config";
import ItemArt from "../ui/ItemArt.vue";
import {
  buffFit,
  coinWay,
  type Held,
  nameHeld,
  spiritUnread,
} from "./buff-fit";
import { engine, sayTrouble } from "./full-damage";
import { sayGain } from "./gains";
import { PRISM, rankQuality } from "./gem-quality";
import { SEEN } from "./line-gains";
import { listed } from "./suggest";
import { useMoney } from "./useMoney";

/** ways shown */
const FEW = 3;
const cfg = computed(() => AppConfig().gloam);
const fit = computed(() => buffFit(cfg.value));
const coin = computed(() => (fit.value ? coinWay(cfg.value, fit.value) : null));
const { itemEx, fmtEx } = useMoney();
const saving = computed(() =>
  fit.value
    ? rankQuality(cfg.value, itemEx).rows.filter((r) => (r.spirit ?? 0) >= 1)
    : [],
);
const unread = computed(() => spiritUnread(cfg.value));
const counts = (b: Held) =>
  Math.abs(b.gain.damage ?? 0) > SEEN || Math.abs(b.gain.survival ?? 0) > SEEN;
const freed = (way: Held[]) => way.reduce((n, b) => n + b.spirit, 0);
</script>
