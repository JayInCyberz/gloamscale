<template>
  <p v-if="boss" class="tnum text-gray-300" data-test="boss-key">
    It is a way in to {{ boss.name
    }}<template v-if="more">, together with {{ more }}</template
    >.
    <template v-if="cost"
      >One try costs {{ fmtEx(cost.total) }} in all.
    </template>
    <template v-if="short"
      >You have {{ short.have }}% {{ short.el }} resistance, and that fight asks
      for {{ short.want }}%:
      {{ ssf ? "keep it until then." : "sell it, or keep it until then." }}
    </template>
    <button
      class="ml-1 underline hover:text-gray-100"
      @click="show({ tab: 'farm', view: 'bosses' }, boss.id)"
    >
      See the fight
    </button>
  </p>
</template>

<script setup lang="ts">
// A key you checked: what it opens, what a try costs, and if you are up to it
import { computed } from "vue";
import { AppConfig } from "../Config";
import { bossBehind, gaps, wayIn } from "./bosses";
import { show } from "./nav";
import { needRes, playOf } from "./style";
import { useMoney } from "./useMoney";

const props = defineProps<{ name: string }>();
const { fmtEx, itemEx } = useMoney();
const boss = computed(() => bossBehind(props.name));
const cost = computed(() => boss.value && wayIn(boss.value, itemEx));
/** what else it takes; five of the same are "5 in all" */
const more = computed(() => {
  const b = boss.value!;
  const list = b.halves?.some(([p]) => p === props.name) ? b.halves : b.wayIn!;
  return list
    .flatMap(([part, n = 1]) =>
      part !== props.name ? [part] : n > 1 ? [`${n - 1} more`] : [],
    )
    .join(" and ");
});
const short = computed(
  () => boss.value && gaps(boss.value, needRes(AppConfig().gloam))[0],
);
const ssf = computed(() => playOf(AppConfig().gloam).ssf);
</script>
