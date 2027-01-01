<template>
  <section
    v-if="cfg.character?.code && spare >= LEAST_SPIRIT"
    data-test="buffs"
  >
    <h3 class="font-poe-sc text-lg text-gray-100">
      A buff for your {{ spare }} spare Spirit
    </h3>
    <p class="text-gray-300">
      Spirit only pays for buffs that stay on, so what you don't use is lost.
    </p>
    <button
      v-if="!trying"
      class="btn-main mt-2"
      data-test="buff-try"
      @click="trying = true"
    >
      Which ones can I use?
    </button>
    <p v-else-if="engine.error" class="text-gray-400">{{ sayTrouble() }}</p>
    <p v-else-if="found.left" class="tnum text-gray-400">
      Trying them on your build, {{ found.left }} to go.
    </p>
    <p v-else-if="!found.rows.length" class="text-gray-400">
      None of the Spirit gems fits your spare Spirit and your attributes.
    </p>
    <template v-else>
      <switched-off />
      <ul class="mt-2">
        <li
          v-for="b in all ? found.rows : found.rows.slice(0, FEW)"
          :key="b.name"
          class="flex gap-3 border-t border-gray-700 py-1"
          data-test="buff"
        >
          <item-art :named="b.name" :size="1.75" quiet />
          <div class="min-w-0 flex-1">
            <p>
              <span class="text-gray-100">{{ b.name }}</span>
              <span v-if="b.followed" class="ml-2 text-gray-400"
                >the build you follow has it</span
              >
            </p>
            <p class="text-gray-400">{{ b.text }}</p>
            <p v-if="b.lacks" class="text-ember-400">
              It needs {{ b.lacks }}, and no skill of yours says it makes any.
              Passives and gear can.
            </p>
          </div>
          <div class="tnum w-40 shrink-0 text-right">
            <p class="text-gray-300">{{ Math.ceil(b.spirit) }} Spirit</p>
            <p v-if="counts(b)" class="text-green-400">{{ sayGain(b.gain) }}</p>
            <p v-if="!ssf && buy(b)?.ex" class="text-gray-400">
              level {{ buy(b)!.n }}, {{ fmtEx(buy(b)!.ex!) }}
            </p>
          </div>
        </li>
      </ul>
      <button
        v-if="found.rows.length > FEW"
        class="btn mt-2"
        @click="all = !all"
      >
        {{ all ? "Show fewer" : `Show all ${found.rows.length}` }}
      </button>
      <p class="mt-2 text-gray-400">
        These fit your spare Spirit, attributes and weapon. One without a number
        can still be good: Path of Building doesn't count what hangs on kills,
        dodges or charges. Go by what it says then. Cut it from an uncut Spirit
        gem.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import ItemArt from "../ui/ItemArt.vue";
import SwitchedOff from "./SwitchedOff.vue";
import { engine, sayTrouble } from "./full-damage";
import { both, sayGain } from "./gains";
import { SEEN } from "./line-gains";
import {
  type Buff,
  LEAST_SPIRIT,
  rankBuffs,
  spareSpirit,
} from "./spirit-buffs";
import { levelToBuy } from "./suggest";
import { playOf } from "./style";
import { useMoney } from "./useMoney";

/** rows before "Show all" */
const FEW = 6;
const { fmtEx, itemEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const ssf = computed(() => playOf(cfg.value).ssf);
const spare = computed(() => spareSpirit(cfg.value));
const trying = shallowRef(false);
const all = shallowRef(false);
const found = computed(() =>
  trying.value ? rankBuffs(cfg.value) : { rows: [], left: 0 },
);
const counts = (b: Buff) => both(b.gain) > SEEN;
/** the highest level that is within your budget */
const buy = (b: Buff) =>
  levelToBuy(
    0,
    cfg.value.character?.level ?? cfg.value.level,
    cfg.value.budgetEx,
    itemEx,
    b.name,
    cfg.value.character?.stats,
  );
</script>
