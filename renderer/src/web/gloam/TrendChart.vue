<template>
  <figure :class="$style.box" data-test="trend-chart">
    <svg
      ref="svg"
      :viewBox="`0 0 ${W} ${H}`"
      role="img"
      :aria-label="`${name}, change over seven days`"
      @pointermove="move"
      @pointerleave="at = null"
    >
      <g v-for="t in ticks" :key="t">
        <line
          :x1="L"
          :x2="W - R"
          :y1="y(t)"
          :y2="y(t)"
          :class="t ? $style.grid : $style.zero"
        />
        <text :x="L - 8" :y="y(t) + 4" text-anchor="end">{{ sign(t) }}</text>
      </g>
      <text :x="L" :y="H - 4">{{ days(0) }}</text>
      <text :x="W - R" :y="H - 4" text-anchor="end">today</text>
      <polyline :points="line" :class="$style.line" />
      <circle
        v-if="dots.length"
        :cx="dots.at(-1)!.x"
        :cy="dots.at(-1)!.y"
        r="4"
        :class="$style.dot"
      />
      <text
        v-if="dots.length"
        :x="dots.at(-1)!.x + 10"
        :y="dots.at(-1)!.y + 5"
        :class="$style.end"
      >
        {{ sign(dots.at(-1)!.p) }}
      </text>
      <g v-if="shown">
        <line
          :x1="shown.x"
          :x2="shown.x"
          :y1="T"
          :y2="H - B"
          :class="$style.cross"
        />
        <circle :cx="shown.x" :cy="shown.y" r="5" :class="$style.dot" />
      </g>
    </svg>
    <figcaption class="tnum text-gray-400">
      {{
        shown
          ? `${days(shown.i)}: ${valueAt ? `${valueAt(shown.i)}, ` : ""}${sign(shown.p)}`
          : (caption ?? "Change against seven days ago, in divines")
      }}
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";

const props = defineProps<{
  name: string;
  points: Array<number | null>;
  caption?: string;
  /** what it was on that day, in words */
  valueAt?: (i: number) => string;
}>();
const [W, H, L, R, T, B] = [640, 190, 56, 64, 12, 28];

const n = computed(() => props.points.length);
const known = computed(() => props.points.filter((p) => p != null) as number[]);
/** 0% is always in it, or a small wobble looks like a crash */
const range = computed(() => {
  const min = Math.min(0, ...known.value);
  const max = Math.max(0, ...known.value);
  const step =
    [2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => max - min <= s * 3.5) ??
    5000;
  return {
    step,
    lo: Math.floor(min / step) * step,
    hi: Math.max(step, Math.ceil(max / step) * step),
  };
});
const ticks = computed(() => {
  const { lo, hi, step } = range.value;
  return Array.from(
    { length: Math.round((hi - lo) / step) + 1 },
    (_, i) => lo + i * step,
  );
});
const y = (p: number) => {
  const { lo, hi } = range.value;
  return T + ((hi - p) / (hi - lo)) * (H - T - B);
};
const x = (i: number) => L + (i / (n.value - 1)) * (W - L - R);
const dots = computed(() =>
  props.points.flatMap((p, i) =>
    p == null ? [] : [{ i, p, x: x(i), y: y(p) }],
  ),
);
const line = computed(() =>
  dots.value.map((d) => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(" "),
);
const sign = (p: number) =>
  `${Math.round(p) > 0 ? "+" : Math.round(p) < 0 ? "−" : ""}${Math.abs(Math.round(p))}%`;
const days = (i: number) => {
  const back = n.value - 1 - i;
  return back === 0 ? "today" : back === 1 ? "yesterday" : `${back} days ago`;
};

const svg = shallowRef<SVGSVGElement>();
const at = shallowRef<number | null>(null);
const shown = computed(() =>
  at.value == null
    ? null
    : dots.value.reduce((a, d) =>
        Math.abs(d.x - at.value!) < Math.abs(a.x - at.value!) ? d : a,
      ),
);
function move(e: PointerEvent) {
  const r = svg.value!.getBoundingClientRect();
  at.value = dots.value.length ? ((e.clientX - r.left) / r.width) * W : null;
}
</script>

<style lang="postcss" module>
.box {
  max-width: 40rem;
  svg {
    @apply w-full;
  }
  text {
    fill: rgb(var(--g-400));
    font-size: 13px;
  }
}
.grid {
  stroke: rgb(var(--g-700));
}
.zero {
  stroke: rgb(var(--g-600));
}
.cross {
  stroke: rgb(var(--g-500));
}
.line {
  fill: none;
  stroke: rgb(var(--e-500));
  stroke-width: 2;
  stroke-linejoin: round;
}
.dot {
  fill: rgb(var(--e-500));
  stroke: rgb(var(--g-800));
  stroke-width: 2;
}
.end {
  fill: rgb(var(--g-100)) !important;
  font-weight: 600;
}
</style>
