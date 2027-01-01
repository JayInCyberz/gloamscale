<template>
  <section :class="$style.card" :data-kind="call.kind" data-test="fit">
    <div class="flex items-center gap-3">
      <div :class="$style.verdict">{{ label }}</div>
      <p class="min-w-0 flex-1 leading-tight text-gray-100">{{ call.why }}</p>
    </div>

    <div
      v-if="price && (ask == null || mine) && call.kind !== 'SKIP'"
      :class="$style.price"
      data-test="list-price"
    >
      <div>
        <p class="text-gray-400">
          {{ price.own ? "Your price" : "List at" }}
        </p>
        <p class="tnum text-xl leading-tight text-gray-100">
          {{ price.span ? fmtRange(...price.span) : listTag(price.list) }}
        </p>
      </div>
      <div v-if="!price.own">
        <p class="text-gray-400">Quick sale</p>
        <p class="tnum text-xl leading-tight text-gray-300">
          {{ listTag(price.quick) }}
        </p>
      </div>
      <div v-if="!price.own" class="ml-auto text-right">
        <p class="text-gray-400">How sure</p>
        <p class="leading-tight" :class="TRUST[price.trust].color">
          {{ TRUST[price.trust].text }}
        </p>
      </div>
    </div>
    <p class="tnum mt-1 text-gray-500">
      <template v-if="price?.own"
        >You set this price. Clear it on the sheet in the browser.</template
      >
      <template v-else-if="price">
        Others ask {{ fmtRange(price.low, price.mid) }},
        {{
          price.source === "listings"
            ? `${price.count} cheapest seller${price.count > 1 ? "s" : ""}`
            : "poe.ninja"
        }}<template v-if="ask != null">, this one {{ fmtEx(ask) }}</template
        >.
      </template>
      <template v-else-if="!forMaps"
        >A guess from its mods, not a price.</template
      >
      <template v-if="price && ask == null">
        {{ price.notes.join(" ") }}</template
      >
    </p>

    <p v-if="fit.carrying.length && !forMaps" class="mt-2 text-gray-400">
      Value comes from
      <span class="text-gray-200">{{ fit.carrying.join(", ") }}</span><template
        v-if="fit.dead"
        >. {{ fit.dead }} weak mod{{ fit.dead > 1 ? "s" : "" }}</template
      >.
    </p>
    <template v-if="fit.usable">
      <div v-if="fit.res.length" class="tnum mt-2 flex flex-wrap gap-1.5">
        <span
          v-for="r in fit.res"
          :key="r.el"
          :class="[$style.res, $style[r.el]]"
          :title="`${r.now}% now, ${r.after}% with this item`"
        >
          {{ r.el }}
          <b :class="r.gain > 0 ? 'text-green-400' : 'text-red-400'"
            >{{ r.gain > 0 ? "+" : "−" }}{{ Math.abs(r.gain) }}%</b
          >
          <span class="ml-1 text-gray-400"
            >to {{ Math.min(r.after, 75) }}%</span
          >
        </span>
      </div>
      <div class="mt-2 flex items-center gap-2 text-gray-400">
        <span class="tnum min-w-0 flex-1">
          <b :class="fit.upgrade ? 'text-green-400' : 'text-gray-200'">{{
            fit.own
              ? "You wear this"
              : fit.upgrade
                ? fit.blind
                  ? "Suits your build"
                  : "Upgrade for you"
                : "No upgrade"
          }}</b>: fit {{ fit.score
          }}<template v-if="fit.wornScore != null"
            >, worn {{ fit.wornScore }} ({{ fit.slot }})</template
          ><template v-else
            >,
            {{
              fit.blind
                ? "the piece you wear there isn't known"
                : `your ${slotWords(fit.slot ?? "")} is empty`
            }}</template
          ><template v-if="fit.weaker">. You would be weaker with it</template
          ><template v-if="fit.byNumbers">. It does more for you</template>
        </span>
        <ui-popover trigger="click" placement="bottom">
          <template #target>
            <button class="btn whitespace-nowrap">I wear this</button>
          </template>
          <template #content>
            <div class="flex flex-col text-sm">
              <button
                v-for="slot in fit.slots"
                :key="slot"
                class="whitespace-nowrap rounded px-2 py-1 text-left hover:bg-gray-700"
                @click="wear(slot)"
              >
                {{ slot }}
              </button>
            </div>
          </template>
        </ui-popover>
      </div>
      <p v-if="saved" class="mt-1 text-green-400">Saved as your {{ saved }}.</p>
    </template>
    <damage-lines v-if="fit.usable" :item="item" />
    <craft-card
      v-if="ask == null || mine"
      :item="item"
      :fit="fit"
      :worth="price?.list ?? null"
    />
  </section>
</template>

<script setup lang="ts">
import { linesOf } from "./line-gains";
import { coinCall, isCoin } from "./prospero";
import { computed, shallowRef, watch } from "vue";
import { ItemRarity, ParsedItem } from "@/parser";
import { AppConfig, saveConfig } from "@/web/Config";
import { usePoeninja } from "@/web/background/Prices";
import { getDetailsId } from "@/web/price-check/trends/getDetailsId";
import type { PricingResult } from "@/web/price-check/trade/pathofexile-trade";
import UiPopover from "@/web/ui/Popover.vue";
import {
  evaluateFit,
  priceFromAverage,
  priceFromListings,
  slotWords,
  PriceInfo,
  verdict,
  VerdictKind,
  wornFrom,
} from "./build";
import DamageLines from "./DamageLines.vue";
import CraftCard from "./CraftCard.vue";
import { isTablet, isWaystone } from "./maps";
import { useLive } from "./live";
import { asBin, compareAll, presetOf, traitsOf } from "./pricer";
import { reprice, rivals, tagFromNote } from "./reprice";
import { useMoney } from "./useMoney";
import { ownTarget } from "./own";
import { useOwn } from "./use-own";
import { selfFound } from "./self-found";
import { playOf } from "./style";
import { useCraft } from "./use-craft";
import { craftFirst, craftWhy } from "./sheet";

const props = defineProps<{
  item: ParsedItem;
  listings: PricingResult[];
  modsMatched: number | null;
}>();

const LABEL: Record<VerdictKind, string> = {
  BUY: "Buy",
  FLIP: "Flip",
  KEEP: "Keep",
  SELL: "List it",
  SKIP: "Skip",
  PASS: "Pass",
  CHECK: "Check",
};

const TRUST: Record<PriceInfo["trust"], { text: string; color: string }> = {
  good: { text: "Good", color: "text-green-400" },
  fair: { text: "Fair", color: "text-gray-100" },
  thin: { text: "Low", color: "text-red-400" },
};

const { toEx, divToEx, fmtEx, fmtRange, listTag, rates } = useMoney();
const { findPriceByQuery, dbVersion } = usePoeninja();

const fit = computed(() => evaluateFit(props.item, AppConfig().gloam));

// waystones and tablets get their own card
const forMaps = computed(() => isTablet(props.item) || isWaystone(props.item));

const tag = computed(() => tagFromNote(props.item.note, toEx));
const mine = computed(() => tag.value != null && AppConfig().gloam.tagsAreMine);
const likes = computed(() => {
  const preset = presetOf(props.item, "");
  const traits = traitsOf(props.item, preset.stats);
  return asBin(compareAll(props.item, preset, traits, props.listings));
});
const others = computed(() =>
  rivals(props.listings, mine.value ? tag.value : null).flatMap((l) => {
    const ex = toEx(l.priceAmount, l.priceCurrency);
    if (ex == null) return [];
    const like = likes.value.get(l.id);
    const instant = l.isInstantBuyout;
    return [{ ex, seller: l.accountName, age: l.age, instant, ...like }];
  }),
);

const price = computed(() => {
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  dbVersion.value;
  const yours = useOwn().priceOf(ownTarget(props.item, ""));
  if (yours) return yours;
  const live = priceFromListings(others.value, props.modsMatched);
  if (live) return live;
  // a base type's price says nothing about a magic or rare item on that base
  if (
    props.item.rarity === ItemRarity.Rare ||
    props.item.rarity === ItemRarity.Magic
  )
    return null;
  const query = getDetailsId(props.item);
  const value = query && findPriceByQuery(query)?.primaryValue;
  const ex = value ? divToEx(value) : null;
  return ex == null ? null : priceFromAverage(ex);
});

const ask = computed(() => tag.value?.ex ?? null);

const advice = computed(() =>
  mine.value && price.value
    ? reprice(tag.value!, price.value, others.value, rates())
    : null,
);
const KIND = {
  lower: "FLIP",
  raise: "SELL",
  leave: "KEEP",
  unknown: "CHECK",
} as const;
const { craftFor } = useCraft();
const craft = computed(() =>
  ask.value == null || mine.value
    ? craftFor(props.item, fit.value, price.value?.list ?? null)
    : null,
);
const alone = computed(() =>
  playOf(AppConfig().gloam).ssf ? selfFound(props.item, fit.value) : null,
);
/** a Prospero's Coin goes by what it does for you */
const coin = computed(() => {
  if (!isCoin(props.item) || price.value) return null;
  const c = coinCall(AppConfig().gloam, linesOf(props.item.rawText));
  const kind = { good: "KEEP", mid: "CHECK", low: "SKIP" } as const;
  return { kind: kind[c.tone], why: c.why };
});
const own = computed(() =>
  coin.value
    ? coin.value
    : advice.value
      ? { kind: KIND[advice.value.move], why: advice.value.why }
      : (alone.value ??
        verdict(
          props.item,
          fit.value,
          price.value,
          ask.value,
          AppConfig().gloam.minSellEx,
        )),
);
// the same call as the tag
const call = computed(() =>
  craftFirst(own.value.kind, craft.value)
    ? { kind: "KEEP" as const, why: `${craftWhy(craft.value)}.` }
    : own.value,
);

const label = computed(() =>
  advice.value && !coin.value ? advice.value.label : LABEL[call.value.kind],
);

// the tag and the separate window show the same listings
const { setListings } = useLive();
watch(
  () => props.listings,
  (listings) => setListings(props.item, listings, props.modsMatched),
);

const saved = shallowRef("");
watch(
  () => props.item,
  () => {
    saved.value = "";
  },
);

function wear(slot: string) {
  const cfg = AppConfig().gloam;
  cfg.worn = [
    ...cfg.worn.filter((w) => w.slot !== slot),
    wornFrom(props.item, slot),
  ];
  saveConfig();
  saved.value = slotWords(slot);
}
</script>

<style lang="postcss" module>
.card {
  --tone: theme("colors.gray.500");
  @apply mb-3 rounded border border-gray-700 bg-gray-900 p-2;
  border-left: 3px solid var(--tone);

  &[data-kind="BUY"],
  &[data-kind="KEEP"],
  &[data-kind="SELL"] {
    --tone: theme("colors.green.400");
  }
  &[data-kind="FLIP"] {
    --tone: theme("colors.ember.500");
  }
  &[data-kind="SKIP"],
  &[data-kind="PASS"] {
    --tone: theme("colors.red.400");
  }
}

.verdict {
  color: var(--tone);
  font-family: Metamorphous, AlegreyaSC, serif;
  @apply text-2xl leading-none;
}

.price {
  @apply mt-2 flex gap-6 rounded bg-gray-800 px-2 py-1;
}

.res {
  --el: theme("colors.gray.500");
  @apply rounded bg-gray-800 px-2 py-0.5;
  border-left: 2px solid var(--el);
}
.res::first-letter {
  text-transform: uppercase;
}
.cold {
  --el: theme("colors.cold");
}
.chaos {
  --el: theme("colors.chaos");
}
.lightning {
  --el: theme("colors.yellow.500");
}
.fire {
  --el: theme("colors.red.500");
}
</style>
