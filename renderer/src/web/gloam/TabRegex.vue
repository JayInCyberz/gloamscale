<template>
  <div style="max-width: 64rem" class="flex flex-col gap-3">
    <div class="flex items-center gap-2">
      <button
        v-for="k in KINDS"
        :key="k.id"
        :class="[$style.view, { [$style.on]: kind === k.id }]"
        @click="kind = k.id"
      >
        {{ k.name }}
      </button>
      <div class="flex-1" />
      <button
        v-for="p in presets.filter((p) => p.kind === kind)"
        :key="p.name"
        class="btn"
        @click="picks = p.picks.map((x) => ({ ...x }))"
      >
        {{ p.name }}
      </button>
    </div>

    <section v-for="g in groups" :key="g.name">
      <h3 class="mb-1 text-gray-400">{{ g.name }}</h3>
      <div class="flex flex-wrap gap-1.5">
        <span
          v-for="it in g.items"
          :key="it.label"
          :class="[
            $style.chip,
            {
              [$style.picked]: find(g.name, it.label),
              [$style.not]: g.mode === 'not',
            },
          ]"
        >
          <button @click="toggle(g.name, it.label, it.min)">
            {{ it.label }}
          </button>
          <template v-if="it.min != null && find(g.name, it.label)">
            <input
              v-model.number="find(g.name, it.label)!.min"
              type="number"
              min="1"
              class="tnum"
            />{{ it.unit }}
          </template>
        </span>
      </div>
    </section>

    <div v-if="kind === 'gear'" class="flex items-center gap-3 text-gray-400">
      Highlight items with
      <ui-radio v-model="join" value="any">any of these</ui-radio>
      <ui-radio v-model="join" value="all">all of these</ui-radio>
    </div>

    <div>
      <pre :class="$style.out" data-test="regex">{{
        built.text || "Pick something above."
      }}</pre>
      <div class="mt-2 flex items-center gap-3">
        <button
          class="btn-main"
          :disabled="!built.text || built.over"
          @click="copy"
        >
          Copy and go back to the game
        </button>
        <span
          class="tnum"
          :class="built.over ? 'text-red-400' : 'text-gray-500'"
          >{{ built.length }} of {{ LIMIT }} characters{{
            built.over ? ": too long for the game" : ""
          }}</span
        >
        <div class="flex-1" />
        <button v-if="picks.length" class="text-gray-500" @click="picks = []">
          Clear
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import UiRadio from "@/web/ui/UiRadio.vue";
import { MainProcess } from "@/web/background/IPC";
import { AppConfig } from "../Config";
import {
  asked,
  bestBases,
  build,
  gearFor,
  kind,
  LIMIT,
  Pick,
  type Preset,
  presetsFor,
  TAB,
  wayFor,
} from "./regex";
import { styleOf } from "./style";
import { weaponsNow } from "./weapons";

import { LINES } from "./maps";

// the lines named by both tablet guides, short enough for one search
const WORTH = [
  "Extra Favour rerolls",
  "Omens in Favours",
  "Extra rares when stabilised",
  "Leads to the Depths",
  "Pits twice as likely to pay",
  "Simulacrum Splinters",
  "Runic modifiers on Remnants",
  "Extra Crystal",
  "Extra random map modifier",
  "More rare monsters",
  "Monster rarity",
];
const KINDS = [
  { id: "gear", name: "Gear" },
  { id: "way", name: "Waystones" },
  { id: "tab", name: "Tablets" },
] as const;
const TABLETS: Preset[] = [
  {
    name: "Worth pricing",
    kind: "tab",
    picks: LINES.filter((x) => WORTH.includes(x.label)).map((x) => ({
      group: "Sells or worth keeping",
      label: x.label,
    })),
  },
  {
    name: "For essences",
    kind: "tab",
    picks: [{ group: "Helps your maps", label: "Additional Essence" }],
  },
];

const cfg = computed(() => AppConfig().gloam);
const style = computed(() => styleOf(cfg.value));
const presets = computed(() => [
  ...presetsFor(cfg.value, style.value),
  ...TABLETS,
]);
const gear = computed(() =>
  gearFor(weaponsNow(cfg.value, style.value), bestBases(cfg.value)),
);

const join = ref<"any" | "all">("any");
const all = ref<Record<string, Pick[]>>({
  gear: [],
  way: [],
  tab: [],
});
const picks = computed({
  get: () => all.value[kind.value],
  set(v) {
    all.value[kind.value] = v;
  },
});
const groups = computed(
  () =>
    ({ gear: gear.value, way: wayFor(cfg.value.mapRules), tab: TAB })[
      kind.value
    ],
);
const built = computed(() => build(groups.value, picks.value, join.value));

// "Find safe waystones in my stash" on the Item page opens it filled in
if (asked.value) {
  asked.value = false;
  kind.value = "way";
  picks.value =
    presets.value.find((p) => p.name === "Safe for me")?.picks ?? [];
}

const find = (group: string, label: string) =>
  picks.value.find((p) => p.group === group && p.label === label);
function toggle(group: string, label: string, min?: number) {
  const has = find(group, label);
  picks.value = has
    ? picks.value.filter((p) => p !== has)
    : [...picks.value, { group, label, min }];
}

function copy() {
  // fills the clipboard and hands focus back; pasting is up to the player
  MainProcess.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "stash-search", text: built.value.text },
  });
}
</script>

<style lang="postcss" module>
.view {
  @apply rounded px-3 py-1.5 leading-none text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply bg-gray-700 text-gray-100;
}
.chip {
  @apply flex items-center rounded border border-gray-700 bg-gray-900 text-gray-300;

  button {
    @apply px-2 py-1 leading-tight;
  }
  input {
    @apply w-10 rounded bg-gray-800 text-center text-gray-100;
  }
  input + * {
    @apply pr-2;
  }
  &:hover {
    @apply border-gray-600;
  }
}
.picked {
  @apply border-ember-500 bg-ember-900 pr-1 text-gray-100;
}
.not.picked {
  @apply border-red-500;
  background: #34191a;
}
.out {
  @apply min-h-10 whitespace-pre-wrap break-all rounded bg-gray-900 p-2 font-mono text-gray-100;
}
</style>
