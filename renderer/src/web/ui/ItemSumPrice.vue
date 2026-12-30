<template>
  <div class="overflow-hidden whitespace-nowrap">
    <span :class="{ [$style.golden]: isValuable, 'px-1': minText === '?' }">{{
      minText
    }}</span>
    <span v-if="isRange" class="font-sans text-gray-600"> ~ </span>
    <span v-if="isRange" :class="{ [$style.golden]: isValuable }">{{
      maxText
    }}</span>
    <span
      v-if="!currencyText"
      class="font-sans"
      :class="{ [$style.golden]: isValuable }"
    >
      ×</span
    >
    <span v-else :class="{ [$style.golden]: isValuable }"
      >&nbsp;{{ currency }}</span
    >
  </div>
  <div
    class="flex h-8 w-8 shrink-0 items-center justify-center"
    v-if="!currencyText"
  >
    <core-currency-img :currency="currency ?? 'exalted'" />
  </div>
</template>

<script lang="ts">
import { defineComponent, computed, PropType } from "vue";
import { displayRounding, usePoeninja } from "@/web/background/Prices";
import { BaseType } from "@/assets/data";
import CoreCurrencyImg from "./CoreCurrencyImg.vue";

export default defineComponent({
  components: { CoreCurrencyImg },
  props: {
    currencyText: {
      type: Boolean,
      default: false,
    },
    items: {
      type: Object as PropType<Array<BaseType | null>>,
      required: true,
    },
    items2: {
      type: Object as PropType<Array<BaseType | null>>,
      default: undefined,
    },
  },
  setup(props) {
    const { findPriceByQuery, autoCurrency, xchgRate } = usePoeninja();

    const sumPriceMin = computed(() => {
      const primary = props.items.reduce((sum, augment) => {
        if (!augment) return sum;
        const price = findPriceByQuery({
          ns: "ITEM",
          name: augment.refName,
        });
        if (!price) return sum;
        return sum + price.primaryValue;
      }, 0);
      return autoCurrency(primary);
    });

    const sumPriceMax = computed(() => {
      if (!props.items2) return sumPriceMin.value;

      const primary = props.items2.reduce((sum, augment) => {
        if (!augment) return sum;
        const price = findPriceByQuery({
          ns: "ITEM",
          name: augment.refName,
        });
        if (!price) return sum;
        return sum + price.primaryValue;
      }, 0);
      return sumPriceMin.value.currency === "div"
        ? {
            min: primary,
            max: primary,
            currency: sumPriceMin.value.currency,
          }
        : {
            min: primary * (xchgRate.value || 9999),
            max: primary * (xchgRate.value || 9999),
            currency: sumPriceMin.value.currency,
          };
    });

    const minText = computed(() =>
      displayRounding(sumPriceMin.value.min, false, true),
    );
    const maxText = computed(() =>
      displayRounding(sumPriceMax.value.max, false, true),
    );

    return {
      currency: computed(() => sumPriceMin.value.currency),
      minText,
      maxText,

      isRange: computed(() => {
        return minText.value !== maxText.value;
      }),
      isValuable: computed(() => {
        return sumPriceMax.value.currency === "div";
      }),
    };
  },
});
</script>

<style module>
.golden {
  color: rgb(var(--e-400));
}
</style>
