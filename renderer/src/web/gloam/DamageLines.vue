<template>
  <div
    v-if="mine"
    class="tnum mt-2 border-t border-gray-700 pt-2"
    data-test="damage"
  >
    <p v-if="!rows.length" class="leading-tight text-gray-400">
      Weapon damage about
      <b class="text-gray-100">{{ whole(perSecond(mine, crit)) }}</b> a second.
      {{
        daggersWorn
          ? "Your saved daggers are from an older version. Import your character again to compare."
          : "Save the daggers you wear to compare."
      }}
    </p>
    <template v-else>
      <table class="w-full">
        <tbody>
          <tr v-for="r in rows" :key="r.slot">
            <td class="text-gray-400">Damage over {{ r.slot }}</td>
            <td
              class="text-right font-semibold"
              :class="r.more >= 0 ? 'text-green-400' : 'text-red-400'"
            >
              {{ signed(r.more) }}
            </td>
            <td class="w-32 text-right text-gray-400">
              <template v-if="r.pair != null"
                >{{ signed(r.pair) }} for both</template
              >
            </td>
          </tr>
        </tbody>
      </table>
      <p class="mt-1 text-gray-500">
        Estimate from the weapon alone, at 20% quality{{
          crit.known ? " and with your crit" : ""
        }}. Skill levels and your tree's damage are not in it.
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ParsedItem } from "@/parser";
import { AppConfig } from "@/web/Config";
import { compareDaggers, critFrom, damageOf, perSecond } from "./damage";

const props = defineProps<{ item: ParsedItem }>();

const mine = computed(() => damageOf(props.item));
const worn = computed(() => AppConfig().gloam.worn);
const daggersWorn = computed(() =>
  worn.value.some((w) => w.category === props.item.category && !w.damage),
);
const crit = computed(() =>
  critFrom(
    AppConfig().gloam.character?.stats,
    worn.value.flatMap((w) =>
      w.slot.startsWith("Set I ") && w.damage ? [w.damage] : [],
    ),
  ),
);
const rows = computed(() =>
  mine.value ? compareDaggers(mine.value, worn.value, crit.value) : [],
);
const whole = (n: number) => Math.round(n);
const signed = (share: number) => {
  const pct = Math.round(share * 100);
  return pct > 0 ? `+${pct}%` : pct < 0 ? `−${-pct}%` : "same";
};
</script>
