<template>
  <section v-if="rune && tried" data-test="augment-fit">
    <h2>{{ cfg.character?.code ? "On your build" : "On what you wear" }}</h2>
    <p v-if="engine.error && found.left" class="text-gray-400">
      {{ sayTrouble() }}
    </p>
    <p v-else-if="found.left" class="text-gray-400">
      Trying it in what you wear.
    </p>
    <p v-else-if="!found.slots.length" class="text-gray-300">
      It fits nothing you wear with a rune socket.
    </p>
    <table v-else class="tnum w-full">
      <tr v-for="s in found.slots" :key="s.slot">
        <td class="py-1 pr-3 align-top">
          <span class="text-gray-100">{{ s.slot }}</span>
          <span class="block text-gray-400">
            <template v-if="!s.tries.length"
              >has one, can't take it, or has no socket that can
              change</template
            >
            <template v-else>
              {{ s.tries[0].does }},
              {{
                s.out
                  ? `in place of ${s.out.rune}${outIsBlind(s) ? ", whose worth no number shows" : ""}`
                  : "in the empty socket"
              }}
            </template>
          </span>
        </td>
        <td
          v-if="s.tries.length"
          class="whitespace-nowrap py-1 text-right align-top"
          :class="tone(s.tries[0].gain)"
        >
          {{ say(s.tries[0].gain) }}
        </td>
      </tr>
    </table>
    <p
      v-if="fillsGlory && !found.left && found.slots.length"
      class="mt-1 text-gray-300"
      data-test="glory"
    >
      With it Glory fills 50% faster, so Eclipse is back sooner. No number here
      counts that.
    </p>
    <p v-if="!found.left && found.slots.length" class="mt-1 text-gray-400">
      <template v-if="bound"
        >This one stays in for good: nothing can take its place later, so put it
        only in a piece you will keep.</template
      >
      <template v-if="cfg.character?.code"
        >A new rune destroys the one it replaces. The app counts it against the
        one you would miss least.</template
      >
      <template v-else
        >A new rune destroys the one it replaces. Counted off your panel and the
        weapons you read in.</template
      >
    </p>
  </section>
  <section v-if="gives.length" data-test="augment-gives">
    <h2>What it gives</h2>
    <p v-for="g in gives" :key="g.does">
      <span class="text-gray-100">{{ g.on }}</span>
      <span class="block text-gray-400">{{ g.does }}</span>
    </p>
  </section>
  <section v-else-if="tried && catalyst" data-test="catalyst-fit">
    <h2>{{ refined ? "On your jewels" : "On your rings and amulet" }}</h2>
    <p v-if="engine.error && quality.left" class="text-gray-400">
      {{ sayTrouble() }}
    </p>
    <p v-else-if="quality.left" class="text-gray-400">
      Trying it on what you wear.
    </p>
    <p v-else-if="!quality.slots.length" class="text-gray-300">
      {{
        refined
          ? "No rare or magic jewel in your tree is known. Put your build's code in under Character."
          : "You wear no ring or amulet."
      }}
    </p>
    <table v-else class="tnum w-full">
      <tr v-for="s in quality.slots" :key="s.slot">
        <td class="py-1 pr-3 text-gray-100">
          {{ refined ? s.worn : s.slot }}
        </td>
        <td
          class="py-1 text-right"
          :class="s.rows.length ? tone(s.rows[0].gain) : 'text-gray-400'"
        >
          {{
            s.rows.length
              ? say(s.rows[0].gain)
              : s.corrupted
                ? "corrupted, takes none"
                : refined
                  ? "does nothing for you"
                  : "can't be worked out"
          }}
        </td>
      </tr>
    </table>
    <p v-if="!quality.left && quality.slots.length" class="mt-1 text-gray-400">
      With 20% quality of it{{
        cfg.character?.code
          ? ", in place of the quality the piece has now"
          : ". Counted off your panel and the weapons you read in; a piece that has quality already can't be worked out without a build code"
      }}.
    </p>
  </section>
  <section v-else-if="cfg.character?.code && liquid" data-test="liquid-fit">
    <h2>On your amulet</h2>
    <button
      v-if="!trying"
      class="btn"
      data-test="liquid-try"
      @click="trying = true"
    >
      What can I put on it with this?
    </button>
    <p v-else-if="engine.error && points.left" class="text-gray-400">
      {{ sayTrouble() }}
    </p>
    <p v-else-if="points.left" class="tnum text-gray-400">
      Trying the points it is used for, {{ points.left }} to go.
    </p>
    <p v-else-if="!best.length" class="text-gray-300">
      Nothing up to {{ fmtEx(cfg.budgetEx || 1) }} that helps your build.
    </p>
    <ul v-else class="tnum">
      <li v-for="b in best" :key="b.id" class="py-1">
        <span class="text-gray-100">{{ b.name }}</span>,
        <span class="text-green-400">{{ sayGain(b.gain) }}</span>{{
          b.ex == null ? "" : `, ${fmtEx(b.ex)} for all three`
        }}
        <span class="block text-gray-400"
          >{{ b.liquids.join(", then ") }}.
          {{ whole(b.stats).join(", ") }}</span
        >
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { whole } from "./words";
import { computed, shallowRef, watch } from "vue";
import { ITEM_BY_REF } from "@/assets/data";
import { AppConfig } from "../Config";
import { anoints, loadAnoints, pickAnoints, rankAnoints } from "./anoint";
import { CATALYSTS, isRefined, rankCatalysts, rankRefined } from "./catalysts";
import { engine, sayTrouble } from "./full-damage";
import { both, type Gain, sayGain } from "./gains";
import { SEEN } from "./line-gains";
import { isBound, outIsBlind, rankRunes, runeGives } from "./rune-swaps";
import { playOf, styleOf } from "./style";
import { useMoney } from "./useMoney";

const props = defineProps<{ name: string }>();
const { fmtEx, itemEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const rune = computed(
  () => (ITEM_BY_REF("ITEM", props.name)?.[0]?.augment?.length ?? 0) > 0,
);
const bound = computed(() => isBound(props.name));
const found = computed(() =>
  rune.value
    ? rankRunes(cfg.value, itemEx, props.name)
    : { slots: [], left: 0 },
);
const tried = computed(() =>
  Boolean(cfg.value.character?.code || cfg.value.worn.length),
);
const fillsGlory = computed(
  () => props.name === "Rune of Renown" && styleOf(cfg.value).eclipse,
);
const gives = computed(() => (rune.value ? runeGives(props.name) : []));
const catalyst = computed(
  () =>
    isRefined(props.name) ||
    (props.name.endsWith(" Catalyst") &&
      props.name.slice(0, -" Catalyst".length) in CATALYSTS),
);
const refined = computed(() => isRefined(props.name));
const quality = computed(() =>
  catalyst.value
    ? (isRefined(props.name) ? rankRefined : rankCatalysts)(
        cfg.value,
        itemEx,
        null,
        props.name,
      )
    : { slots: [], left: 0 },
);
const liquid = computed(() => / Liquid |^Liquid /.test(props.name));
const trying = shallowRef(false);
watch(
  () => props.name,
  () => (trying.value = false),
);
watch(
  liquid,
  (is) =>
    is &&
    loadAnoints().catch((e) => console.warn("No list of amulet points", e)),
  { immediate: true },
);
const points = computed(() =>
  trying.value && anoints.value.length
    ? rankAnoints(
        cfg.value,
        itemEx,
        playOf(cfg.value).ssf ? null : cfg.value.budgetEx || 1,
        props.name,
      )
    : { rows: [], left: 1 },
);
const best = computed(() => pickAnoints(points.value.rows, "both").slice(0, 4));
const say = (g: Gain) =>
  Math.abs(both(g)) > SEEN
    ? sayGain(g)
    : g.damage || g.survival
      ? "about the same as now"
      : "nothing the numbers show";
const tone = (g: Gain) =>
  both(g) > SEEN
    ? "text-green-400"
    : both(g) < -SEEN
      ? "text-red-400"
      : "text-gray-400";
</script>
