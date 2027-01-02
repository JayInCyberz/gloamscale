<template>
  <section v-if="made" class="tnum" data-test="ore-fit">
    <h2>What it makes</h2>
    <p class="text-gray-300">
      At the Verisium Anvil it makes one unique:
      <b class="text-gray-100">{{ made[0] }}</b> ({{ made[1] }}){{
        ex ? `, about ${fmtEx(ex)} on the market` : ""
      }}.
      <template v-if="ex && ore">{{
        ex > ore * 1.25
          ? `The ore goes for ${fmtEx(ore)}, so making it pays if it sells at that price.`
          : ore > ex * 1.1
            ? `The ore goes for ${fmtEx(ore)}, so sell the ore.`
            : `The ore goes for ${fmtEx(ore)}, about the same. Selling the ore is quicker.`
      }}</template>
    </p>
    <p v-if="lines.length" class="mt-1 text-gray-400">
      {{ lines.join(", ") }}
    </p>
    <p v-if="forms" class="mt-1 text-gray-400">
      With an Olroth's or Uhtred's Crest the anvil can then remake it again:
      copy the finished piece and the app compares its {{ forms }} forms for
      your build.
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { uniqueForges } from "./forge";
import { loadPieceData, uniqueNamed } from "./pieces";
import { settleRolls } from "./pob";
import { ORES } from "./remake";
import { useMoney } from "./useMoney";
import { whole } from "./words";

const props = defineProps<{ name: string }>();
const { itemEx, uniqueEx, fmtEx } = useMoney();
const made = computed(() => ORES[props.name]);
const loaded = shallowRef(false);
loadPieceData()
  .then(() => (loaded.value = true))
  .catch((e) => console.warn("No list of uniques", e));
const ex = computed(() => made.value && uniqueEx(...made.value));
const ore = computed(() => itemEx(props.name));
const lines = computed(() =>
  loaded.value && made.value
    ? whole(uniqueNamed(made.value[0])?.explicits ?? []).map(settleRolls)
    : [],
);
const forms = computed(() =>
  made.value ? uniqueForges(...made.value).length : 0,
);
</script>
