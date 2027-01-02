<template>
  <section v-if="rows.length" class="mt-4" data-test="remake">
    <h3 class="font-poe-sc text-lg text-gray-100">Uniques from the Verisium Anvil</h3>
    <p class="text-gray-400">
      Buy it plain, take it to the Verisium Anvil with its Crest, sell it with
      the new base. Starlit Ore makes one from nothing. Neither can be undone.
    </p>
    <ul class="tnum">
      <li
        v-for="r in all ? rows : rows.slice(0, 5)"
        :key="r.name + r.base + r.to"
        :class="$style.row"
        data-test="remake-row"
      >
        <item-art :named="r.name" :size="2.25" />
        <div class="min-w-0 flex-1">
          <p class="text-gray-100">{{ r.name }} on a {{ r.to }}</p>
          <p class="text-gray-300">
            <template v-if="r.base"
              >{{ fmtEx(r.buy) }} plain and {{ fmtEx(r.metal) }} for
              {{ r.needs }}. The remade one is listed at about</template
            >
            <template v-else
              >A {{ r.needs }} makes it, for {{ fmtEx(r.metal) }}. It is listed
              at about</template
            >
            {{ fmtEx(r.brings) }}.
            {{
              purse.free && r.buy + r.metal > purse.free
                ? "More than you have free."
                : ""
            }}
          </p>
          <p v-if="r.forms > 1" class="text-gray-400">
            The anvil offers {{ r.forms }} forms, and they don't sell for the
            same: see which one the dear offers have.
          </p>
          <p>
            <a
              v-for="l in links(r)"
              :key="l.say"
              :href="l.to"
              target="_blank"
              class="mr-4 text-gray-400 underline hover:text-gray-100"
              >{{ l.say }}</a
            >
          </p>
        </div>
        <p class="shrink-0 text-right">
          <span class="block text-lg leading-tight text-green-400"
            >+{{ fmtEx(r.brings - r.buy - r.metal) }}</span
          >
          <span class="block text-gray-500"
            >{{ Math.round(r.gain * 100) }}%</span
          >
        </p>
      </li>
    </ul>
    <button v-if="rows.length > 5" class="btn mt-2" @click="all = !all">
      {{ all ? "Show fewer" : `Show ${rows.length - 5} more` }}
    </button>
    <why-box title="How sure is this?">
      <p>
        Less than a flip on the exchange. These are averages of what sellers
        ask, not of what was paid, and a few dear offers pull a rare piece's
        average up. Open the offers of what you would sell first: if the
        cheapest ones are near what it costs you, leave it.
      </p>
      <p>
        Rolls stay as they are, so buy one with good rolls. A unique can lie in
        your shop for days. The app hasn't followed these over time yet.
      </p>
    </why-box>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { useLeagues } from "../background/Leagues";
import { usePoeninja } from "../background/Prices";
import ItemArt from "../ui/ItemArt.vue";
import { type Remake, remakes } from "./remake";
import { uniqueLink } from "./trade-link";
import { useDeals } from "./use-deals";
import { useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

const { listPriced, dbVersion } = usePoeninja();
const { divToEx, fmtEx, itemEx } = useMoney();
const { purse } = useDeals();
const leagues = useLeagues();
const all = shallowRef(false);
const rows = computed(() => {
  if (!dbVersion.value) return [];
  // only a price said of that very base: one of another base would make it up
  const at = new Map(
    listPriced().flatMap((r) =>
      r.ns === "UNIQUE"
        ? [[`${r.name}/${r.variant ?? ""}`, divToEx(r.value) ?? 0] as const]
        : [],
    ),
  );
  return at.size
    ? remakes(
        (name, base) =>
          at.get(`${name}/${base}`) ??
          // without a base it means the plain one
          (/^Rune(forged|mastered) /.test(base) ? null : at.get(`${name}/`)) ??
          null,
        itemEx,
      )
    : [];
});
const links = (r: Remake) =>
  [
    ...(r.base ? [{ say: "Plain offers", base: r.base }] : []),
    { say: r.base ? "Remade offers" : "Its offers", base: r.to },
  ].flatMap(({ say, base }) => {
    const to = uniqueLink(r.name, leagues.selectedId.value, base);
    return to ? [{ say, to }] : [];
  });
</script>

<style lang="postcss" module>
.row {
  @apply flex items-start gap-4 border-t border-gray-700 py-2;
}
</style>
