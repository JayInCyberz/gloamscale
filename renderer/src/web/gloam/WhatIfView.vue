<template>
  <div class="flex flex-col gap-4" data-test="whatif">
    <p v-if="!cfg.worn.length" class="text-gray-300">
      Read in your character first, so there is something to compare with.
      <button class="btn ml-1" @click="go({ tab: 'character', view: 'fix' })">
        To your character
      </button>
    </p>
    <template v-else>
      <div>
        <h3 class="font-poe-sc text-lg text-gray-100">
          Try several pieces at once
        </h3>
        <p class="text-gray-400">
          This is a copy. Your saved gear stays as it is.
        </p>
      </div>
      <div class="flex items-start gap-2">
        <textarea
          v-model="text"
          rows="2"
          spellcheck="false"
          :class="$style.paste"
          placeholder="Hover an item in the game, press Ctrl + C, and paste it anywhere on this page"
          data-test="whatif-text"
        />
        <button
          class="btn whitespace-nowrap"
          :disabled="!text.trim()"
          data-test="whatif-add"
          @click="add"
        >
          Try it on
        </button>
      </div>
      <form class="flex items-center gap-2" @submit.prevent="addUnique">
        <input
          v-model="unique"
          list="whatif-uniques"
          class="w-72 rounded border border-gray-700 bg-gray-900 px-2 py-1"
          placeholder="Or a unique by its name"
          aria-label="A unique by its name"
          data-test="whatif-unique"
        />
        <datalist id="whatif-uniques">
          <option v-for="n in names" :key="n" :value="n" />
        </datalist>
        <button class="btn" :disabled="!unique.trim()">
          Try it with middle rolls
        </button>
      </form>
      <p v-if="error" class="text-red-400">{{ error }}</p>

      <div ref="outcome" :class="$style.cols">
        <div>
          <table class="w-full" :class="$style.table">
            <tr v-for="s in rows" :key="s.slot" data-test="whatif-slot">
              <td class="w-9">
                <item-art
                  v-if="s.look"
                  :named="
                    s.look.rarity === 'Unique' ? s.look.name : s.look.base
                  "
                  :rarity="s.look.rarity"
                  :size="1.75"
                  quiet
                />
              </td>
              <td class="w-32 whitespace-nowrap text-gray-400">{{ s.slot }}</td>
              <td>
                <select
                  :value="picked[s.slot] ?? ''"
                  :disabled="!s.list.length && !s.worn"
                  :class="[$style.field, { [$style.on]: picked[s.slot] }]"
                  :aria-label="s.slot"
                  @change="
                    pick(s.slot, ($event.target as HTMLSelectElement).value)
                  "
                >
                  <option value="">
                    {{
                      s.worn
                        ? `${s.worn}, as now`
                        : cfg.character && cfg.character.made == null
                          ? "Empty"
                          : "Not read in"
                    }}
                  </option>
                  <option v-for="c in s.list" :key="c.id" :value="c.id">
                    {{ c.name === c.base ? c.name : `${c.name}, ${c.base}`
                    }}{{ c.price ? `, ${c.price}` : "" }}
                  </option>
                  <option v-if="s.worn" :value="NOTHING">Nothing</option>
                </select>
                <p v-if="s.piece" class="mt-0.5 text-gray-400">
                  {{ s.piece.lines.join(", ") }}
                  <button
                    v-if="s.piece.link"
                    class="underline hover:text-gray-100"
                    @click="open(s.piece.link)"
                  >
                    Trade site
                  </button>
                </p>
              </td>
            </tr>
          </table>
          <p class="mt-2 text-gray-500">
            {{
              offered.length
                ? "The lists hold what you pasted, what your searches found and every piece you checked with your price key since the app started."
                : "The lists fill up with what you paste here, what you check in the game with your price key, and what you find under What to fix or Bargains."
            }}
          </p>
        </div>

        <section aria-live="polite" data-test="whatif-result">
          <p v-if="!result" class="text-gray-400">
            Pick a piece on the left, or paste one. The change shows here.
          </p>
          <template v-else>
            <h3 class="font-poe-sc text-lg text-gray-100">
              {{ result.short }}
            </h3>
            <table class="tnum mt-1 w-full" :class="$style.table">
              <tr>
                <td class="text-gray-400">
                  {{ twoSets ? "Damage, weapon set I" : "Damage" }}
                </td>
                <td class="text-right" :class="tone(result.damage)">
                  {{ share(result.damage) }}
                </td>
              </tr>
              <tr v-if="twoSets">
                <td class="text-gray-400">Damage, weapon set II</td>
                <td class="text-right" :class="tone(result.damage2)">
                  {{ share(result.damage2) }}
                </td>
              </tr>
              <tr>
                <td class="text-gray-400">Survival</td>
                <td class="text-right" :class="tone(result.survival)">
                  {{ share(result.survival) }}
                </td>
              </tr>
              <tr v-for="r in result.res" :key="r.el">
                <td class="capitalize text-gray-400">{{ r.el }} resistance</td>
                <td class="text-right">
                  <template v-if="r.from == null">not known</template>
                  <template v-else>
                    {{ Math.round(r.from) }}% to
                    <b :class="tone(capped(r.to!) - capped(r.from))"
                      >{{ capped(r.to!) }}%</b
                    >
                    <span v-if="r.over >= 1" class="block text-gray-500"
                      >{{ Math.round(r.over) }}% over the cap</span
                    >
                  </template>
                </td>
              </tr>
              <tr v-for="l in result.lines" :key="l.label">
                <td class="text-gray-400">{{ l.label }}</td>
                <td class="text-right">
                  {{ num(Math.round(l.from)) }}{{ l.unit }} to
                  <b :class="tone(l.to - l.from)"
                    >{{ num(Math.round(l.to)) }}{{ l.unit }}</b
                  >
                </td>
              </tr>
              <tr v-if="cost.ex || cost.unpriced">
                <td class="text-gray-400">Costs</td>
                <td class="text-right text-gray-100">
                  {{ cost.ex ? `about ${fmtEx(cost.ex)}` : "" }}
                  <span v-if="cost.unpriced" class="block text-gray-500"
                    >{{ cost.unpriced }} without a price here</span
                  >
                </td>
              </tr>
            </table>
            <ul v-if="result.warnings.length" class="mt-2 text-red-400">
              <li v-for="w in result.warnings" :key="w">{{ w }}</li>
            </ul>
            <ui-checkbox v-model="rerune" class="mt-2"
              >I put the same runes in the new pieces</ui-checkbox
            >
            <p class="mt-2">
              <button class="btn" data-test="whatif-clear" @click="clear">
                Back to what I wear
              </button>
            </p>
          </template>
          <why-box title="Why not just add them up?" class="mt-2">
            <p>
              Resistance over 75% does nothing, so two pieces with cold can be
              worth less together than apart. Damage multiplies: 20% more twice
              is 44% more.
            </p>
            <p>
              <template v-if="result ? result.whole : cfg.character?.code"
                >Damage and survival are those of your whole build, worked out
                with Path of Building's rules: armour, evasion and block
                included.</template
              >
              <template v-else
                >Damage and survival are estimates to compare with. Armour,
                evasion, special effects and what your tree does with a stat are
                left out.</template
              >
            </p>
          </why-box>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  onActivated,
  onDeactivated,
  onMounted,
  onUnmounted,
  shallowRef,
  watch,
} from "vue";
import ItemArt from "../ui/ItemArt.vue";
import UiCheckbox from "../ui/UiCheckbox.vue";
import { AppConfig } from "../Config";
import { RES_CAP } from "./config";
import { signed } from "./gains";
import { go, wanted } from "./nav";
import { loadPieceData, uniqueNames } from "./pieces";
import { isItemText } from "./pob";
import { num, useMoney } from "./useMoney";
import { NOTHING, SLOTS, useWhatIf } from "./use-whatif";
import WhyBox from "./WhyBox.vue";

const cfg = computed(() => AppConfig().gloam);
const { fmtEx } = useMoney();
const {
  picked,
  rerune,
  choices,
  chosen,
  result,
  cost,
  pick,
  tryOn,
  tryUnique,
  clear,
  offered,
} = useWhatIf();

const rows = computed(() =>
  SLOTS.map((slot) => {
    const worn = cfg.value.worn.find((w) => w.slot === slot);
    const piece = chosen.value.find((c) => c.slot === slot)?.piece;
    return {
      slot,
      worn: worn?.name ?? "",
      list: choices(slot),
      piece,
      look: piece?.worn ?? worn,
    };
  }),
);
const twoSets = computed(() =>
  cfg.value.worn.some((w) => w.slot.startsWith("Set II ") && w.damage),
);

const text = shallowRef("");
const error = shallowRef("");
function add() {
  error.value = tryOn(text.value);
  if (!error.value) text.value = "";
}

const names = shallowRef<string[]>([]);
loadPieceData()
  .then(() => (names.value = uniqueNames()))
  .then(wear)
  .catch((e) => console.warn("No list of uniques", e));
const unique = shallowRef("");
function addUnique() {
  error.value = tryUnique(unique.value);
  if (!error.value) unique.value = "";
}

const outcome = shallowRef<HTMLElement | null>(null);
/** picked in the search */
function wear() {
  if (!wanted.tryOn || !names.value.length) return;
  error.value = tryUnique(wanted.tryOn);
  wanted.tryOn = "";
  // the gear box above it is long
  setTimeout(() => outcome.value?.scrollIntoView({ block: "center" }), 100);
}
watch(() => wanted.asked, wear);

/** a piece pasted anywhere on this page is tried on, not taken to the Item page */
function onPaste(e: ClipboardEvent) {
  const copied = e.clipboardData?.getData("text/plain") ?? "";
  if (!cfg.value.worn.length || !isItemText(copied)) return;
  e.preventDefault();
  e.stopPropagation();
  text.value = copied;
  add();
}
// the page is kept while another one is open, and must not take pastes then
const listen = () => window.addEventListener("paste", onPaste, true);
const deaf = () => window.removeEventListener("paste", onPaste, true);
onMounted(listen);
onActivated(listen);
onDeactivated(deaf);
onUnmounted(deaf);

const capped = (n: number) => Math.round(Math.min(RES_CAP, n));
const share = (n: number | null) =>
  n == null ? "not known" : Math.abs(n) < 0.0005 ? "no change" : signed(n);
const tone = (n: number | null) =>
  n == null || Math.abs(n) < 0.0005
    ? "text-gray-300"
    : n > 0
      ? "text-green-400"
      : "text-red-400";
const open = (link: string) => window.open(link);
</script>

<style lang="postcss" module>
.cols {
  @apply grid items-start gap-x-10 gap-y-4;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
}
.paste,
.field {
  @apply w-full rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.paste {
  resize: vertical;
}
.field:disabled {
  @apply text-gray-500;
}
.on {
  @apply border-ember-500;
}
.table td {
  @apply border-t border-gray-700 py-1 pr-3 align-top;
  &:last-child {
    @apply pr-0;
  }
}
</style>
