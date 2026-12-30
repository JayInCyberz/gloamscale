<template>
  <div data-test="versus">
    <p v-if="versus.say" class="tnum mb-1 text-gray-100">{{ versus.say }}</p>
    <div class="overflow-x-auto">
      <table :class="$style.table" class="tnum w-full">
        <thead>
          <tr>
            <th scope="col"></th>
            <th scope="col" class="!text-gray-100">Yours</th>
            <th v-for="(c, i) in versus.cols" :key="i" scope="col">
              <span class="block text-gray-100">{{ c.price }}</span>
              {{ [c.side, c.age].filter(Boolean).join(", ") }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in versus.rows" :key="r.name">
            <th scope="row">{{ r.name }}</th>
            <td class="text-gray-100">{{ r.mine }}</td>
            <td v-for="(c, i) in r.cells" :key="i">
              {{ c.text }}
              <span v-if="c.off" :class="INK[c.side]">{{ c.off }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="mt-1 text-gray-500">
      The small number is how much more (+) or less (−) yours has. “Better” and
      “weaker” count everything on it, not one line.
    </p>
  </div>
</template>

<script setup lang="ts">
import type { PanelState } from "@ipc/panel";

defineProps<{ versus: NonNullable<PanelState["versus"]> }>();
const INK = {
  ahead: "text-green-400",
  behind: "text-red-400",
  even: "text-gray-500",
};
</script>

<style lang="postcss" module>
.table {
  th,
  td {
    @apply whitespace-nowrap py-1 pr-4 text-left align-top;
  }
  th[scope="row"] {
    @apply whitespace-normal font-normal text-gray-300;
    min-width: 9rem;
  }
}
</style>
