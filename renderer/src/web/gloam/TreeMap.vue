<template>
  <div
    ref="box"
    :class="[$style.map, { [$style.pointing]: hovered }]"
    @wheel.prevent="zoomAt"
    @pointerdown="grab"
    @pointermove="move"
    @pointerup="drop"
    @pointercancel="held = null"
    @pointerleave="hovered = null"
  >
    <canvas ref="canvas" data-test="tree-map" />
    <div v-if="hovered && tip" :class="$style.tip" :style="tip.at">
      <p class="font-semibold text-gray-100">{{ tip.name }}</p>
      <p v-for="s in whole(tip.stats)" :key="s" class="text-gray-300">
        {{ s }}
      </p>
      <p class="mt-1 text-gray-500">{{ tip.state }}</p>
    </div>
    <div :class="$style.keys">
      <span><i :class="$style.have" />Yours</span>
      <span v-if="target"><i :class="$style.todo" />To take</span>
      <span v-if="target && hasExtra"
        ><i :class="$style.extra">×</i>Not in the build</span
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import { whole } from "./words";
import {
  computed,
  onActivated,
  onMounted,
  onUnmounted,
  shallowRef,
  watch,
} from "vue";
import type { Lane, TreeSpec } from "./config";
import { lanesOf, nodeAt, startOf, TreeData, TreeNode } from "./tree";
import { AppConfig } from "../Config";
import { useTree } from "./use-tree";
import { passiveArt, passiveSheets } from "../ui/tree-art";

const props = defineProps<{
  data: TreeData;
  mine: TreeSpec | null;
  target: TreeSpec | null;
  /** 0 shows everything, 1 or 2 only what counts with that weapon set */
  lane: Lane;
  /** the points to light up, in order */
  route: number[];
  /** ids that match the search */
  hits: Set<number>;
}>();
const emit = defineEmits<{ (e: "pick", node: TreeNode): void }>();
const { className, about } = useTree();

/** a canvas can't read the theme by itself */
function colors() {
  const css = getComputedStyle(document.documentElement);
  const of = (name: string) => `rgb(${css.getPropertyValue(name)})`;
  return {
    line: of("--g-700"),
    dot: of("--g-600"),
    have: of("--e-500"),
    todo: "#5aadff",
    extra: "#fc8181",
    route: of("--g-100"),
    hit: "#ffff77",
    back: of("--g-900"),
    set: of("--g-300"),
  };
}
let COLOR = colors();
const SIZE = { "": 34, "a": 30, "n": 58, "j": 62, "k": 86, "s": 90 };
/** half the width of a point's picture, and the least it takes on screen */
const ART = { "": 50, "a": 44, "n": 78, "j": 62, "k": 112, "s": 90 };
const LEAST = 4.5;

const box = shallowRef<HTMLElement>();
const canvas = shallowRef<HTMLCanvasElement>();
const view = shallowRef({ x: 0, y: 0, scale: 0.02 });
const size = shallowRef({ w: 0, h: 0 });

const shown = (l: Lane | undefined) =>
  l != null && (props.lane === 0 || l === 0 || l === props.lane);
const mineLanes = computed(() =>
  props.mine ? lanesOf(props.mine) : new Map<number, Lane>(),
);
const targetLanes = computed(() =>
  props.target ? lanesOf(props.target) : new Map<number, Lane>(),
);
const ascendancies = computed(() => {
  const out = new Set<string>();
  for (const spec of [props.mine, props.target]) {
    const name = spec && props.data.classes[spec.classId]?.a[spec.ascendancy];
    if (name) out.add(name);
  }
  return out;
});
const visible = computed(() =>
  [...props.data.nodes.values()].filter(
    (n) =>
      !n.free &&
      (!n.ascendancy || ascendancies.value.has(n.ascendancy)) &&
      (!n.only || ascendancies.value.has(n.only)),
  ),
);
const lines = computed(() => {
  const ok = new Set(visible.value);
  return props.data.edges.filter((e) => ok.has(e.a) && ok.has(e.b));
});
const start = computed(() => startOf(props.data, className.value));
const has = (id: number) =>
  shown(mineLanes.value.get(id)) || id === start.value;
const wants = (id: number) =>
  shown(targetLanes.value.get(id)) || id === start.value;
const hasExtra = computed(() =>
  [...mineLanes.value.keys()].some((id) => !targetLanes.value.has(id)),
);

// ---------------------------------------------------------------- drawing
let queued = 0;
function redraw() {
  if (!queued) queued = requestAnimationFrame(draw);
}
function draw() {
  queued = 0;
  const el = canvas.value;
  const c = el?.getContext("2d");
  const { w, h } = size.value;
  if (!el || !c || !w) return;
  const dpr = window.devicePixelRatio || 1;
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
  }
  const { x, y, scale } = view.value;
  c.setTransform(1, 0, 0, 1, 0, 0);
  COLOR = colors();
  c.fillStyle = COLOR.back;
  c.fillRect(0, 0, el.width, el.height);
  const k = scale * dpr;
  c.setTransform(k, 0, 0, k, el.width / 2 - x * k, el.height / 2 - y * k);
  const px = 1 / scale; // one screen pixel in tree units
  const pad = 700;
  const left = x - (w / 2) * px - pad;
  const right = x + (w / 2) * px + pad;
  const top = y - (h / 2) * px - pad;
  const bottom = y + (h / 2) * px + pad;
  const inside = (n: TreeNode) =>
    n.x > left && n.x < right && n.y > top && n.y < bottom;

  const compare = props.target != null;
  const route = new Set(props.route);
  const strokes: Array<[string, number, (a: number, b: number) => boolean]> = [
    [COLOR.line, 1, () => true],
    [COLOR.todo, 1.6, (a, b) => wants(a) && wants(b) && !(has(a) && has(b))],
    [COLOR.have, 2.4, (a, b) => has(a) && has(b)],
    [
      COLOR.route,
      2.6,
      (a, b) =>
        (route.has(a) && (route.has(b) || has(b))) || (route.has(b) && has(a)),
    ],
  ];
  for (const [color, width, test] of strokes) {
    c.strokeStyle = color;
    c.lineWidth = Math.max(width * px, width * 7);
    c.beginPath();
    for (const e of lines.value) {
      if (!test(e.a.id, e.b.id) || (!inside(e.a) && !inside(e.b))) continue;
      if (e.cx == null) {
        c.moveTo(e.a.x, e.a.y);
        c.lineTo(e.b.x, e.b.y);
        continue;
      }
      const from = Math.atan2(e.a.y - e.cy!, e.a.x - e.cx);
      const to = Math.atan2(e.b.y - e.cy!, e.b.x - e.cx);
      const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
      c.moveTo(e.a.x, e.a.y);
      c.arc(
        e.cx,
        e.cy!,
        Math.hypot(e.a.x - e.cx, e.a.y - e.cy!),
        from,
        from + turn,
        turn < 0,
      );
    }
    c.stroke();
  }

  /** around a point the search found */
  const ring = (n: TreeNode, r: number) => {
    c.beginPath();
    c.arc(n.x, n.y, r + 3.5 * px, 0, 7);
    c.strokeStyle = COLOR.hit;
    c.lineWidth = 2 * px;
    c.stroke();
  };
  for (const n of visible.value) {
    if (!inside(n)) continue;
    const mine = has(n.id);
    const want = wants(n.id);
    const marked = mine || want || route.has(n.id) || props.hits.has(n.id);
    const r = Math.max(SIZE[n.kind], (marked ? 2.6 : 0.7) * px);
    const extra = compare && mine && !want;
    // close enough to see it: the game's own picture, in the colour of its state
    const half = ART[n.kind];
    const art = half * scale >= LEAST ? passiveArt(n.id) : null;
    if (art) {
      c.save();
      c.beginPath();
      c.arc(n.x, n.y, half, 0, 7);
      c.clip();
      c.globalAlpha = marked ? 1 : 0.45;
      c.drawImage(art, n.x - half, n.y - half, half * 2, half * 2);
      c.restore();
      c.beginPath();
      c.arc(n.x, n.y, half, 0, 7);
      c.strokeStyle = extra
        ? COLOR.extra
        : mine
          ? COLOR.have
          : want
            ? COLOR.todo
            : COLOR.dot;
      c.lineWidth = Math.max((marked ? 2 : 1) * px, marked ? 14 : 8);
      c.stroke();
      if (extra) {
        c.beginPath();
        c.moveTo(n.x - half * 0.7, n.y - half * 0.7);
        c.lineTo(n.x + half * 0.7, n.y + half * 0.7);
        c.stroke();
      }
      if (props.hits.has(n.id)) ring(n, half);
      continue;
    }
    // a socket has no picture of its own: an empty hole with a rim
    if (n.kind === "j" && half * scale >= LEAST && !extra) {
      const rim = mine ? COLOR.have : want ? COLOR.todo : COLOR.dot;
      c.beginPath();
      c.arc(n.x, n.y, half, 0, 7);
      c.fillStyle = COLOR.back;
      c.fill();
      c.strokeStyle = rim;
      c.lineWidth = Math.max((marked ? 2 : 1) * px, marked ? 14 : 8);
      c.stroke();
      c.beginPath();
      c.arc(n.x, n.y, half * 0.55, 0, 7);
      c.lineWidth = Math.max(px, 5);
      c.stroke();
      if (props.hits.has(n.id)) ring(n, half);
      continue;
    }
    c.beginPath();
    if (n.kind === "k") {
      c.moveTo(n.x, n.y - r);
      c.lineTo(n.x + r, n.y);
      c.lineTo(n.x, n.y + r);
      c.lineTo(n.x - r, n.y);
      c.closePath();
    } else if (n.kind === "j") {
      c.rect(n.x - r * 0.75, n.y - r * 0.75, r * 1.5, r * 1.5);
    } else c.arc(n.x, n.y, r, 0, 7);
    c.fillStyle = extra
      ? COLOR.back
      : mine
        ? COLOR.have
        : want
          ? COLOR.back
          : COLOR.dot;
    c.fill();
    if (extra || (want && !mine)) {
      c.strokeStyle = extra ? COLOR.extra : COLOR.todo;
      c.lineWidth = Math.max(1.6 * px, 12);
      c.stroke();
    }
    if (extra) {
      const d = r * 0.5;
      c.beginPath();
      c.moveTo(n.x - d, n.y - d);
      c.lineTo(n.x + d, n.y + d);
      c.moveTo(n.x + d, n.y - d);
      c.lineTo(n.x - d, n.y + d);
      c.stroke();
    }
    if (props.hits.has(n.id)) ring(n, r);
  }

  // weapon set numbers and the order of the lit points
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `600 ${11 * px}px sans-serif`;
  const badge = (n: TreeNode, text: string, color: string, side: number) => {
    const r = Math.max(SIZE[n.kind], 2.6 * px);
    const bx = n.x + side * (r * 0.7 + 7 * px);
    const by = n.y - r * 0.7 - 7 * px;
    c.beginPath();
    c.arc(bx, by, 7.5 * px, 0, 7);
    c.fillStyle = COLOR.back;
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = px;
    c.stroke();
    c.fillStyle = color;
    c.fillText(text, bx, by + 0.5 * px);
  };
  if (scale > 0.045) {
    for (const n of visible.value) {
      if (!inside(n)) continue;
      const lane =
        targetLanes.value.get(n.id) || mineLanes.value.get(n.id) || 0;
      if (lane && (has(n.id) || wants(n.id))) {
        badge(n, "I".repeat(lane), COLOR.set, 1);
      }
    }
  }
  props.route.forEach((id, i) => {
    const n = props.data.nodes.get(id);
    if (n && inside(n) && scale > 0.03) {
      badge(n, String(i + 1), COLOR.route, -1);
    }
  });
}

// ------------------------------------------------------------- the camera
function look(ids: number[], room: number) {
  const nodes = ids.flatMap((id) => props.data.nodes.get(id) ?? []);
  if (!nodes.length || !size.value.w) return;
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const [x1, x2] = [Math.min(...xs), Math.max(...xs)];
  const [y1, y2] = [Math.min(...ys), Math.max(...ys)];
  view.value = {
    x: (x1 + x2) / 2,
    y: (y1 + y2) / 2,
    scale: Math.min(
      0.2,
      size.value.w / (x2 - x1 + room),
      size.value.h / (y2 - y1 + room),
    ),
  };
}
function fit() {
  const ids = [
    ...mineLanes.value.keys(),
    ...targetLanes.value.keys(),
    ...(start.value == null ? [] : [start.value]),
  ].filter((id) => !props.data.nodes.get(id)?.free);
  look(ids, 1500);
}
function zoomBy(by: number, px = size.value.w / 2, py = size.value.h / 2) {
  const { x, y, scale } = view.value;
  const next = Math.min(0.5, Math.max(0.012, scale * by));
  const dx = px - size.value.w / 2;
  const dy = py - size.value.h / 2;
  view.value = {
    x: x + dx / scale - dx / next,
    y: y + dy / scale - dy / next,
    scale: next,
  };
}
const spot = (e: MouseEvent) => {
  const r = box.value!.getBoundingClientRect();
  return { px: e.clientX - r.left, py: e.clientY - r.top };
};
function zoomAt(e: WheelEvent) {
  const { px, py } = spot(e);
  zoomBy(Math.exp(-e.deltaY / 500), px, py);
}

const hovered = shallowRef<TreeNode | null>(null);
const held = shallowRef<{ px: number; py: number; moved: boolean } | null>(
  null,
);
function grab(e: PointerEvent) {
  if (e.button !== 0) return;
  box.value!.setPointerCapture(e.pointerId);
  held.value = { ...spot(e), moved: false };
}
function move(e: PointerEvent) {
  const { px, py } = spot(e);
  const { x, y, scale } = view.value;
  if (held.value) {
    const dx = px - held.value.px;
    const dy = py - held.value.py;
    if (!held.value.moved && Math.hypot(dx, dy) < 4) return;
    view.value = { x: x - dx / scale, y: y - dy / scale, scale };
    held.value = { px, py, moved: true };
    hovered.value = null;
    return;
  }
  hovered.value = nodeAt(
    visible.value,
    x + (px - size.value.w / 2) / scale,
    y + (py - size.value.h / 2) / scale,
    Math.max(90, 9 / scale),
  );
}
function drop(e: PointerEvent) {
  const click = held.value && !held.value.moved;
  held.value = null;
  if (!click) return;
  move(e);
  if (hovered.value && hovered.value.kind !== "s") emit("pick", hovered.value);
}

const LANE = ["", "weapon set I", "weapon set II", "weapon set III"];
const tip = computed(() => {
  const n = hovered.value;
  if (!n) return null;
  const { name, stats } = about(n.id);
  const { x, y, scale } = view.value;
  const px = (n.x - x) * scale + size.value.w / 2;
  const py = (n.y - y) * scale + size.value.h / 2;
  const at: Record<string, string> = {};
  if (px > size.value.w / 2) at.right = `${size.value.w - px + 14}px`;
  else at.left = `${px + 14}px`;
  if (py > size.value.h / 2) at.bottom = `${size.value.h - py + 6}px`;
  else at.top = `${py + 6}px`;
  const own = mineLanes.value.get(n.id);
  const goal = targetLanes.value.get(n.id);
  const said = (l: Lane, what: string) => (l ? `${what} for ${LANE[l]}` : what);
  const state =
    n.kind === "s"
      ? "Start"
      : [
          own != null ? said(own, "You have it") : "You don't have it",
          props.target &&
            (goal != null
              ? said(goal, "the build takes it")
              : "not in the build"),
        ]
          .filter(Boolean)
          .join(", ");
  return { name, stats, at, state };
});

let watcher: ResizeObserver | undefined;
onMounted(() => {
  watcher = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    const first = !size.value.w && width > 0;
    if (!width) return;
    size.value = { w: width, h: height };
    if (first) fit();
  });
  watcher.observe(box.value!);
});
onUnmounted(() => watcher?.disconnect());
onActivated(redraw);
watch(
  [
    view,
    size,
    passiveSheets,
    () => AppConfig().gloam.theme,
    lines,
    visible,
    start,
    mineLanes,
    targetLanes,
    () => props.lane,
    () => props.route,
    () => props.hits,
  ],
  redraw,
);

defineExpose({ look, fit, zoomBy });
</script>

<style lang="postcss" module>
.map {
  position: relative;
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  user-select: none;
  @apply h-full w-full rounded border border-gray-700 bg-gray-900;

  &:active {
    cursor: grabbing;
  }
  &.pointing {
    cursor: pointer;
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
}
.tip {
  position: absolute;
  max-width: 17rem;
  pointer-events: none;
  @apply z-10 rounded border border-gray-700 bg-gray-800 px-2 py-1 leading-snug;
}
.keys {
  pointer-events: none;
  position: absolute;
  left: 0.5rem;
  bottom: 0.4rem;
  @apply flex gap-3 text-gray-400;

  span {
    @apply flex items-center gap-1;
  }
  i {
    display: inline-block;
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 50%;
    border: 2px solid;
    font-style: normal;
    line-height: 0.35rem;
    text-align: center;
  }
}
.have {
  color: theme("colors.ember.500");
  background: currentColor;
}
.todo {
  color: theme("colors.cold");
}
.extra {
  color: theme("colors.red.400");
}
</style>
