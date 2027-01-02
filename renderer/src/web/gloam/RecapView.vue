<template>
  <section v-if="recaps.length && now" data-test="recaps">
    <h3 class="font-poe-sc mb-2 text-lg text-gray-100">Your last sessions</h3>
    <div class="flex flex-wrap items-start gap-6">
      <div :class="$style.show">
        <canvas
          ref="canvas"
          role="img"
          :aria-label="inWords(now, fmtEx)"
          data-test="recap"
        />
        <p class="mt-2 flex flex-wrap items-center gap-2">
          <button class="btn" data-test="recap-save" @click="save">
            Save as a picture
          </button>
          <button class="btn" @click="copy('picture')">Copy the picture</button>
          <button class="btn" @click="copy('text')">Copy as text</button>
          <span class="text-gray-400" aria-live="polite">{{ told }}</span>
        </p>
        <p class="mt-1 text-gray-500">
          It names your class and league, not your character.
        </p>
      </div>
      <ol :class="$style.list">
        <li v-for="r in recaps" :key="r.id">
          <button
            :class="[$style.row, { [$style.on]: r.id === now.id }]"
            :aria-pressed="r.id === now.id"
            @click="picked = r.id"
          >
            <span class="flex-1 text-left">
              <span class="block text-gray-100">{{ when(r.at) }}</span>
              <span class="tnum block text-gray-400"
                >{{ sayTime(r.ms)
                }}<template v-if="r.maps"
                  >, {{ r.maps }} map{{ r.maps === 1 ? "" : "s" }}</template
                ></span
              >
            </span>
            <b class="tnum text-gray-100">{{ signed(r.net, fmtEx) }}</b>
          </button>
          <button
            title="Remove this session"
            class="px-1 text-gray-600 hover:text-gray-200"
            @click="drop(r.id)"
          >
            <i class="fas fa-times" />
          </button>
        </li>
      </ol>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { pictures } from "../ui/art";
import { inWords, sayTime, signed } from "./recap";
import { drawRecap } from "./recap-draw";
import { useMoney } from "./useMoney";

const { fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const recaps = computed(() => cfg.value.recaps);
const picked = shallowRef("");
const now = computed(
  () => recaps.value.find((r) => r.id === picked.value) ?? recaps.value[0],
);
const newest = computed(() => recaps.value[0]?.id);
watch(newest, () => (picked.value = ""));

const canvas = shallowRef<HTMLCanvasElement | null>(null);
const told = shallowRef("");
watch(
  [
    canvas,
    () => now.value?.id,
    () => cfg.value.theme,
    pictures,
    // drawn before the rates are in, a divine would stand there in exalted
    () => fmtEx(now.value?.net ?? 0),
  ],
  async () => {
    told.value = "";
    if (canvas.value && now.value) {
      await drawRecap(canvas.value, now.value, fmtEx);
    }
  },
  { flush: "post" },
);

const when = (at: number) =>
  new Date(at).toLocaleString([], {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const png = () =>
  new Promise<Blob>((done, fail) =>
    canvas.value!.toBlob(
      (b) => (b ? done(b) : fail(new Error("no picture"))),
      "image/png",
    ),
  );
async function save() {
  try {
    const url = URL.createObjectURL(await png());
    const a = document.createElement("a");
    a.href = url;
    const day = new Date(now.value.at).toLocaleDateString("en-CA");
    a.download = `gloamscale-session-${day}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    told.value = "Saved to your downloads.";
  } catch {
    told.value = "That didn't work. Take a screenshot of it instead.";
  }
}
async function copy(what: "picture" | "text") {
  try {
    if (what === "text") {
      await navigator.clipboard.writeText(inWords(now.value, fmtEx));
    } else {
      // the promise goes in as it is: Safari only allows it that way
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": png() }),
      ]);
    }
    told.value = "Copied.";
  } catch {
    told.value = "Your browser didn't allow it. Save it instead.";
  }
}
function drop(id: string) {
  cfg.value.recaps = recaps.value.filter((r) => r.id !== id);
  saveConfig();
}
</script>

<style lang="postcss" module>
.show {
  flex: 1 1 26rem;
  max-width: 46rem;

  canvas {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
  }
}
.list {
  flex: 1 1 15rem;
  max-height: 26rem;
  overflow-y: auto;

  li {
    @apply flex items-center border-b border-gray-700;
  }
}
.row {
  @apply flex flex-1 items-center gap-3 px-2 py-1.5 leading-snug;

  &:hover {
    @apply bg-gray-800;
  }
}
.on {
  @apply bg-gray-800;
  box-shadow: inset 2px 0 theme("colors.ember.500");
}
</style>
