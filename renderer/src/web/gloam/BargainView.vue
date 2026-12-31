<template>
  <div class="flex flex-col gap-4" data-test="bargains">
    <template v-if="mode === 'flip'">
      <purse-line brief />
      <deals-box kind="item" />
    </template>
    <div class="flex flex-wrap items-end gap-x-8 gap-y-3">
      <div>
        <p class="mb-1 text-gray-400">Look for something to</p>
        <div class="flex gap-1" role="radiogroup" aria-label="Look for">
          <button
            v-for="m in MODES"
            :key="m.id"
            role="radio"
            :aria-checked="mode === m.id"
            :class="[$style.pick, { [$style.on]: mode === m.id }]"
            @click="mode = m.id"
          >
            {{ m.name }}
          </button>
        </div>
      </div>
      <label v-if="mode === 'flip'">
        <span class="mb-1 block text-gray-400">Kind</span>
        <select v-model="kindId" :class="$style.field" data-test="kind">
          <option v-for="k in kinds" :key="k.id" :value="k.id">
            {{ k.name }}
          </option>
        </select>
      </label>
      <label>
        <span class="mb-1 block text-gray-400">Spend at most</span>
        <input
          v-model.number="cfg.budgetEx"
          type="number"
          min="1"
          :class="$style.field"
          class="!w-24 text-right"
          @change="saveConfig()"
        />
        ex
      </label>
      <button v-if="step" class="btn" @click="stop">Stop</button>
      <template v-else>
        <button
          class="btn"
          data-test="bargain-look"
          :disabled="mode === 'wear' && !wants.length"
          @click="look(mode === 'flip' ? kind : null)"
        >
          Look for bargains
        </button>
        <button
          v-if="mode === 'flip' && did && left"
          class="btn"
          @click="look(kind, true)"
        >
          Look further
        </button>
      </template>
    </div>

    <p v-if="mode === 'flip'" class="text-gray-500">
      Looks for {{ sayKind(kind) }}, put up in the past 24 hours and buyable on
      the spot.
    </p>
    <p v-else-if="wants.length" class="text-gray-500">
      Looks for what your gear needs most:
      {{ wants.map((w) => w.slot.toLowerCase()).join(", ") }}.
    </p>
    <p v-else class="text-gray-300">
      Read in your character first, so it knows what you need.
      <button class="btn ml-1" @click="go({ tab: 'character', view: 'fix' })">
        To your character
      </button>
    </p>

    <p v-if="step" class="text-gray-100" aria-live="polite">
      {{ step }}. This can take a minute, because the trade site only allows so
      many searches.
    </p>
    <p v-if="error" class="text-red-400">{{ error }}</p>
    <p
      v-if="did && !step && !good.length && !error"
      class="text-lg text-gray-100"
      data-test="none"
    >
      {{
        finds.length
          ? "Nothing clearly underpriced this time."
          : "Nothing found within your budget."
      }}
      <span class="block text-base text-gray-400"
        >That is normal: real bargains go within minutes.
        {{
          mode === "wear"
            ? "Try again later."
            : left
              ? "Look further, or try another kind."
              : "Try another kind, or come back later."
        }}</span
      >
    </p>

    <ul v-if="finds.length">
      <li v-for="f in finds" :key="f.id" :class="$style.row" data-test="find">
        <item-art
          :icon="f.item.info.icon"
          :category="f.item.category"
          :rarity="f.item.rarity"
          :size="3"
        />
        <div class="min-w-0 flex-1">
          <p>
            <b :class="risky(f) ? 'text-ember-400' : TONE[f.judged.call]">{{
              risky(f) ? "Cheap, but risky" : SAY[f.judged.call]
            }}</b>
            <span class="ml-2 text-gray-100">{{ f.name }}</span>
            <span class="ml-2 text-gray-500"
              >{{ f.base
              }}{{ f.slot ? `, for your ${f.slot.toLowerCase()}` : "" }}</span
            >
          </p>
          <p class="text-gray-300">{{ f.lines.join(", ") }}</p>
          <p v-if="f.gain" class="tnum text-green-400">{{ sayGain(f.gain) }}</p>
          <template v-if="f.judged.call === 'bargain'">
            <p v-for="x in f.reasons" :key="x.text" class="text-ember-400">
              {{ x.text }}
            </p>
            <p v-if="tooMuch(f)" class="text-ember-400" data-test="too-much">
              {{ tooMuch(f) }}
            </p>
          </template>
          <p class="text-gray-500">
            {{ f.judged.why }} Listed {{ f.listed }} by {{ f.seller }}.
          </p>
        </div>
        <div class="tnum shrink-0 text-right">
          <p class="text-lg leading-tight text-gray-100">{{ f.price }}</p>
          <p v-if="f.list && f.judged.call !== 'unsure'" class="text-gray-400">
            goes for about {{ fmtEx(f.list) }}
          </p>
          <p v-if="f.judged.call === 'bargain'" class="text-green-400">
            <template v-if="f.slot"
              >{{ fmtEx(f.judged.profit) }} under the usual</template
            >
            <template v-else
              >{{ fmtRange(f.judged.least, f.judged.profit) }} to make</template
            >
          </p>
          <p class="mt-1 flex justify-end gap-2">
            <button
              v-if="!f.slot"
              class="btn"
              data-test="find-buy"
              :disabled="taken.has(f.id)"
              @click="bought(f)"
            >
              {{ taken.has(f.id) ? "Counted" : "I bought it" }}
            </button>
            <button class="btn" @click="open(f.link)">Trade site</button>
          </p>
        </div>
      </li>
    </ul>
    <p v-if="did && !step" class="tnum text-gray-500">
      Read {{ did.seen }} of {{ did.total.toLocaleString("en-US") }}, cheapest
      first, and compared the
      {{ mode === "flip" ? "most promising" : "best for you" }}
      with others like them.
    </p>
    <p class="text-gray-500">
      It only searches when you press the button. "Goes for" is what sellers ask
      now, not what it will surely sell for. Prices move fast: check the item
      itself with your price key before you resell it.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { AppConfig, saveConfig } from "../Config";
import { Call, kindsFor, sayKind } from "./bargains";
import { sayGain } from "./gains";
import { styleOf } from "./style";
import { weaponsNow } from "./weapons";
import { go } from "./nav";
import DealsBox from "./DealsBox.vue";
import PurseLine from "./PurseLine.vue";
import { titleOf } from "./build";
import { mostFor } from "./risk";
import { type Find, useBargains } from "./use-bargains";
import { useDeals } from "./use-deals";
import { useMoney } from "./useMoney";

const MODES = [
  { id: "flip", name: "Flip" },
  { id: "wear", name: "Wear" },
] as const;
const mode = shallowRef<"flip" | "wear">("flip");
const cfg = computed(() => AppConfig().gloam);
const kinds = computed(() =>
  kindsFor(weaponsNow(cfg.value, styleOf(cfg.value))),
);
const kindId = shallowRef(kinds.value[0].id);
const kind = computed(
  () => kinds.value.find((k) => k.id === kindId.value) ?? kinds.value[0],
);

const { fmtEx, fmtRange } = useMoney();
const { purse, buy } = useDeals();
const { finds, step, error, did, wants, left, look, stop, reset } =
  useBargains();
watch([mode, kindId], reset);
const good = computed(() =>
  finds.value.filter((f) => f.judged.call === "bargain" && !risky(f)),
);
/** for yourself the resale doesn't matter */
const risky = (f: Find) =>
  !f.slot && f.judged.call === "bargain" && f.level === "high";
function tooMuch(f: Find): string {
  const all = purse.value.free + purse.value.tied;
  if (f.slot || !all || taken.value.has(f.id)) return "";
  // a high risk already says so
  const most = mostFor(f.level === "high" ? "some" : f.level, purse.value);
  if (f.ask <= most) return "";
  return f.ask > purse.value.free
    ? "It costs more than you have in hand."
    : `It takes ${Math.round((100 * f.ask) / all)}% of your money. With this risk, ${fmtEx(most)} is the most to put into one deal.`;
}
const taken = shallowRef(new Set<string>());
function bought(f: Find) {
  taken.value = new Set([...taken.value, f.id]);
  buy({
    kind: "item",
    name: titleOf(f.item),
    n: 1,
    ex: f.ask,
    hope: f.list ?? f.ask,
  });
}
const open = (link: string) => window.open(link);

const SAY: Record<Call, string> = {
  bargain: "Underpriced",
  fair: "Fair price",
  dear: "Too dear",
  unsure: "Can't say",
};
const TONE: Record<Call, string> = {
  bargain: "text-green-400",
  fair: "text-gray-300",
  dear: "text-red-400",
  unsure: "text-gray-400",
};
</script>

<style lang="postcss" module>
.pick {
  @apply rounded border border-gray-700 px-3 py-1 text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply border-ember-500 bg-gray-700 text-gray-100;
}
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.row {
  @apply flex items-start gap-4 border-t border-gray-700 py-3 leading-snug;
}
</style>
