<template>
  <section v-if="folded" :class="$style.box" data-test="gear-folded">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span class="text-gray-100">Your gear is read in</span>
      <span class="flex-1 text-gray-400">
        After a new piece, press <kbd>{{ cfg.sheetKey }}</kbd> on it in the
        game.
      </span>
      <button class="btn" data-test="gear-open" @click="wide = true">
        Show it
      </button>
    </div>
    <p v-if="panelOld" class="text-ember-400" data-test="gear-panel">
      You changed a piece since your resistances were read. Press
      {{ cfg.sheetKey }} on the character panel too.
    </p>
    <p v-else-if="!set2" class="text-gray-400" data-test="gear-set2">
      Nothing for your second weapon set yet. Press II above your weapon in the
      game, then the key on each of the two.
    </p>
  </section>
  <section v-else :class="$style.box" data-test="gear-box">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span class="text-gray-100">Read your gear in</span>
      <span class="flex-1 text-gray-400">
        Open your inventory in the game, hold the cursor on a piece you wear and
        press
        <kbd v-if="cfg.sheetKey">{{ cfg.sheetKey }}</kbd><template v-else
          >the character panel's key, set in Settings</template
        >, one piece after the other. Each goes to the slot it is in. After new
        gear, do it again on that piece alone.
      </span>
      <button v-if="canUndo" class="btn" data-test="gear-undo" @click="putBack">
        Put the old ones back
      </button>
    </div>
    <div class="mt-2 flex flex-wrap items-start gap-4">
      <paper-doll
        :cards="cards"
        :marks="marks"
        :selected="picked"
        :hands="hands"
        :sets="['I', 'II']"
        @pick="picked = picked === $event ? '' : $event"
        @hands="turn"
      />
      <div class="min-w-64 flex-1">
        <p v-if="left.length" class="text-gray-300" data-test="gear-next">
          Still to read: {{ inText(left) }}.
        </p>
        <p v-else class="text-gray-300" data-test="gear-next">
          Every slot is read in{{
            set2 ? "" : ", but nothing for your second weapon set yet"
          }}.
        </p>
        <p v-if="panelOld" class="text-ember-400" data-test="gear-panel">
          You changed a piece since your resistances were read. Press
          {{ cfg.sheetKey }} on the character panel too.
        </p>
        <p v-if="picked" class="mt-2 flex flex-wrap items-center gap-2">
          <template v-if="piece">
            <span class="text-gray-100">{{ piece.name }}</span>
            <select
              v-if="slots.length > 1"
              :class="$style.slot"
              :value="picked"
              :aria-label="`Where you wear ${piece.name}`"
              data-test="gear-move"
              @change="move"
            >
              <option v-for="s in slots" :key="s" :value="s">{{ s }}</option>
            </select>
            <button
              v-if="piece.text && openItem"
              class="btn"
              @click="openItem(piece.text)"
            >
              Open it
            </button>
            <button class="btn" data-test="gear-drop" @click="drop">
              I don't wear this
            </button>
          </template>
          <span v-else class="text-gray-400">
            {{ picked }}: nothing read in. Press {{ cfg.sheetKey }} on it in the
            game.
          </span>
        </p>
        <p v-if="belt.length" class="mt-2 flex gap-2" data-test="gear-belt">
          <span :class="$style.name">Flasks, charms</span>
          <span class="text-gray-100">{{
            belt.map((b) => b.unique ?? b.base).join(", ")
          }}</span>
        </p>
        <template v-if="!coded">
          <p
            v-for="(c, i) in cfg.readCoins ?? []"
            :key="`coin-${i}`"
            class="mt-1 flex gap-2"
            data-test="gear-coin"
          >
            <span :class="$style.name">Coin {{ i + 1 }}</span>
            <span class="text-gray-100">{{ whole(c).join(", ") }}</span>
          </p>
          <p
            v-for="(j, i) in cfg.readJewels ?? []"
            :key="`jewel-${i}`"
            class="mt-1 flex gap-2"
            data-test="gear-jewel"
          >
            <span :class="$style.name">Jewel {{ i + 1 }}</span>
            <span class="flex-1 text-gray-100">{{ j.name }}</span>
            <button
              class="text-gray-400 hover:text-gray-100"
              :aria-label="`Leave out ${j.name}`"
              @click="leaveOut(i)"
            >
              Leave out
            </button>
          </p>
        </template>
        <p class="mt-2 text-gray-400">
          The same key takes your flasks and charms{{
            coded ? "" : ", jewels, skill gems and Prospero's Coins"
          }}. For your second weapon set, press II above your weapon in the game
          first. On something in your bag it asks for a second press.
        </p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useIntervalFn } from "@vueuse/core";
import { computed, inject, shallowRef, watch } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { beltOf } from "./charms";
import { gearOn, inText, moveTo, stillToRead, wearable } from "./gear-read";
import { OPEN_ITEM } from "./open-item";
import PaperDoll from "./PaperDoll.vue";
import { cardOfWorn, type Hands, spotsFor } from "./planner";
import { whole } from "./words";

const cfg = computed(() => AppConfig().gloam);
const openItem = inject(OPEN_ITEM, null);
const now = shallowRef(Date.now());
useIntervalFn(() => (now.value = Date.now()), 15_000);

const read = computed(() => cfg.value.gearRead ?? undefined);
/** the pieces of this round, for the ticks and to put it back */
const on = computed(() =>
  gearOn(
    read.value,
    cfg.value.charId,
    Math.max(now.value, read.value?.at ?? 0),
  ),
);
const canUndo = computed(
  () => on.value && Boolean(read.value!.took.length || read.value!.jewels),
);
const left = computed(() => stillToRead(cfg.value.worn));
const set2 = computed(() =>
  cfg.value.worn.some((w) => w.slot.startsWith("Set II ")),
);
const belt = computed(() => beltOf(cfg.value));
const coded = computed(
  () => cfg.value.character != null && cfg.value.character.made == null,
);
const panelOld = computed(
  () =>
    read.value?.char === cfg.value.charId &&
    cfg.value.sheet != null &&
    (read.value.changed ?? 0) > cfg.value.sheet.at,
);

/** all there and nothing going on: one line, so the steps below come sooner */
const wide = shallowRef(false);
const folded = computed(
  () =>
    !wide.value &&
    !on.value &&
    !left.value.length &&
    Boolean(cfg.value.sheetKey),
);

const picked = shallowRef("");
const hands = shallowRef<Hands>("I");
function turn(to: Hands) {
  hands.value = to;
  picked.value = "";
}
// the set you read in comes to the front
watch(
  () => read.value?.took.at(-1),
  (slot) => {
    const set = /^Set (II?) /.exec(slot ?? "")?.[1];
    if (on.value && set) hands.value = set as Hands;
  },
);
const wornIn = (slot: string) => cfg.value.worn.find((w) => w.slot === slot);
const spots = computed(() => spotsFor(hands.value).map((s) => s.slot));
const cards = computed(() =>
  Object.fromEntries(
    spots.value.map((slot) => {
      const w = wornIn(slot);
      return [slot, w ? cardOfWorn(w) : null];
    }),
  ),
);
const marks = computed(() =>
  Object.fromEntries(
    spots.value
      .filter((s) => on.value && read.value!.took.includes(s))
      .map((s) => [s, { text: "✓", done: true, say: "just read in" }]),
  ),
);
const piece = computed(() => wornIn(picked.value));
const slots = computed(() => wearable(piece.value?.category));

function putBack() {
  cfg.value.worn = read.value!.before;
  cfg.value.readJewels = read.value!.jewelsBefore ?? [];
  cfg.value.gearRead = null;
  saveConfig();
}
function drop() {
  cfg.value.worn = cfg.value.worn.filter((w) => w.slot !== picked.value);
  saveConfig();
}
function leaveOut(at: number) {
  cfg.value.readJewels = cfg.value.readJewels!.filter((_, i) => i !== at);
  saveConfig();
}
function move(e: Event) {
  const to = (e.target as HTMLSelectElement).value;
  cfg.value.worn = moveTo(cfg.value.worn, picked.value, to);
  const set = /^Set (II?) /.exec(to)?.[1];
  if (set) hands.value = set as Hands;
  picked.value = to;
  saveConfig();
}
</script>

<style lang="postcss" module>
.box {
  @apply rounded border border-gray-700 bg-gray-900 px-3 py-2 leading-snug;
  kbd {
    @apply rounded border border-gray-600 px-1 text-gray-200;
  }
}
.name {
  @apply w-28 shrink-0 text-gray-400;
}
.slot {
  @apply rounded border border-gray-700 bg-gray-800 px-1 text-gray-200;
}
</style>
