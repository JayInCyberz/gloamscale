<template>
  <section
    v-if="(adder || omen || isMark) && cfg.worn.length"
    data-test="orb-fit"
  >
    <h2>On what you wear</h2>
    <p v-if="!rows.length" class="text-gray-300">
      {{
        omen
          ? "On no rare piece you keep would it beat the same orb or bone without it."
          : isMark
            ? "On no rare piece you wear would it be likely to help."
            : "No rare piece you wear has room for a mod that helps you."
      }}
    </p>
    <table v-else class="tnum w-full">
      <tr v-for="r in rows" :key="r.slot">
        <td class="py-0.5 pr-3 align-top">
          <span class="text-gray-100">{{ r.slot }}</span>
          <span v-if="going.has(r.slot)" class="text-gray-400"
            >, which What to fix says to replace</span
          >
          <span class="block text-gray-400"
            >{{ r.about
            }}<template v-if="r.hope.length"
              >. Best: {{ r.hope.join(", ") }}</template
            ></span
          >
        </td>
        <td class="whitespace-nowrap py-0.5 text-right align-top text-gray-200">
          helps {{ roughly(r.chance) }}
        </td>
        <td v-if="openItem" class="w-24 py-0.5 text-right align-top">
          <button
            class="text-gray-400 underline hover:text-gray-100"
            @click="look(r.slot)"
          >
            Look at it
          </button>
        </td>
      </tr>
    </table>
    <p class="mt-1 text-gray-400">
      {{
        omen
          ? omenHow
          : adder
            ? "It adds a random mod and takes nothing off while there is room."
            : "The Reforging Bench turns the mod you mark into a random one of the same side, locked for good. A piece can be reforged only once, so mark every weak mod first, and do it last."
      }}
      <template v-if="adder?.bone">
        At the Well of Souls you pick the best of three. An item takes a bone
        only once.</template
      >
      <template v-if="plainMark">
        This kind only works on a piece of item level {{ PLAIN_TO }} or
        lower.</template
      >
      Rough odds: the game doesn't publish the real ones.
    </p>
  </section>
</template>

<script setup lang="ts">
// An Exalted Orb, a bone or a Forgemark you hold: on which of your pieces it does the most
import { computed, inject } from "vue";
import { AppConfig } from "../Config";
import type { WornItem } from "./config";
import { PLAIN_TO } from "./bench";
import { roughly } from "./craft";
import {
  adderOf,
  isForgemark,
  isPlainMark,
  omenAdder,
  oneMore,
  reforge,
} from "./one-more";
import { tooDear } from "./omens";
import { OPEN_ITEM, wornText } from "./open-item";
import { useCraft } from "./use-craft";
import { useOffers } from "./use-offers";
import { useMoney } from "./useMoney";

const props = defineProps<{ name: string }>();
const { ready } = useCraft();
const { itemEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const adder = computed(() => adderOf(props.name));
// one you should sell is not weighed against your pieces
const omen = computed(() =>
  tooDear(cfg.value, itemEx(props.name)) ? null : omenAdder(props.name),
);
const isMark = computed(() => isForgemark(props.name));
const plainMark = computed(() => isPlainMark(props.name));
const { steps } = useOffers();
const going = computed(
  () => new Set(steps.value.flatMap((s) => (s.want ? [s.want.slot] : []))),
);
const sideWord = computed(() =>
  omen.value?.with.side === "p" ? "a prefix" : "a suffix",
);
const omenHow = computed(() => {
  const o = omen.value!.with;
  const next = o.anyBone ? "bone" : "Exalted Orb";
  return `Set the omen to active in your inventory, then use the ${next}: it adds ${sideWord.value} for sure. Without room for that, don't.`;
});
interface Row {
  slot: string;
  about: string;
  hope: string[];
  chance: number;
}
function rowFor(w: WornItem): Row | null {
  if (adder.value) {
    const r = oneMore(w, cfg.value, itemEx, adder.value);
    const room = r && r.free > 1 ? `${r.free} mods` : "one mod";
    return r && { ...r, about: `Room for ${room}` };
  }
  if (omen.value) {
    const r = oneMore(w, cfg.value, itemEx, omen.value.with);
    const plain = oneMore(w, cfg.value, itemEx, omen.value.plain);
    const than = plain?.chance ?? 0;
    // it has to buy something
    if (!r || going.value.has(w.slot) || r.chance < than + 0.1) return null;
    return {
      ...r,
      about: `Room for ${sideWord.value}. Without the omen it helps ${roughly(than)}`,
    };
  }
  const r = reforge(w, cfg.value, props.name);
  // under that it is likelier to lose you something
  return r && r.chance >= 0.25 ? { ...r, about: `Mark ${r.out}` } : null;
}
const rows = computed((): Row[] =>
  ready.value && (adder.value || omen.value || isMark.value)
    ? cfg.value.worn
        .flatMap((w) => rowFor(w) ?? [])
        // an orb is wasted on a piece that is on its way out
        .sort(
          (a, b) =>
            Number(going.value.has(a.slot)) - Number(going.value.has(b.slot)) ||
            b.chance - a.chance,
        )
    : [],
);
const openItem = inject(OPEN_ITEM, null);
async function look(slot: string) {
  const text = await wornText(cfg.value, slot).catch(() => null);
  if (text) openItem?.(text);
}
</script>
