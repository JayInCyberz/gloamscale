// Your own character from poe.ninja. Its rules keep apps from fetching character
// data (poe.ninja/docs/api), so you copy the code on your page there and this
// takes it when you come back: one look at the clipboard each time you return.
import { shallowRef } from "vue";
import { useEventListener } from "@vueuse/core";

export type Copied = "new" | "none" | "same" | "before";
/** What to make of the code in the clipboard */
export function judge(
  code: string | null,
  /** what was in it before you went to the page */
  before: string | null,
  /** the one your character was read from */
  mine: string | undefined,
): Copied {
  if (!code) return "none";
  if (code === mine) return "same";
  return code === before ? "before" : "new";
}
export const copiedSays = (what: Copied): string =>
  ({
    new: "",
    none: "No build code copied yet. Copy the Path of Building code on your poe.ninja page, then come back here.",
    same: "That is the same copy as last time. If you changed gear since, refresh your character on poe.ninja first and copy the code again.",
    before:
      "The code in your clipboard was there before you opened the page, so it may be another build. Copy yours on the page, or paste it into the box if it is the right one.",
  })[what];

async function copied(): Promise<string | null> {
  const res = await fetch("/copied-code", {
    method: "POST",
    headers: { "x-gloamscale": "1" },
  });
  if (!res.ok) throw new Error(String(res.status));
  return ((await res.json()) as { code: string | null }).code;
}

export function useCopied(
  mine: () => string | undefined,
  take: (code: string) => Promise<void>,
) {
  const waiting = shallowRef(false);
  const says = shallowRef("");
  let before: string | null = null;
  let looking = false;

  async function start(link: string) {
    // first, or the browser takes the new tab for a popup
    window.open(link);
    before = null;
    says.value = "";
    waiting.value = true;
    before = await copied().catch(() => null);
  }
  function stop() {
    waiting.value = false;
    says.value = "";
  }
  async function look() {
    if (!waiting.value || looking) return;
    looking = true;
    try {
      const code = await copied();
      if (!waiting.value) return;
      const what = judge(code, before, mine());
      says.value = copiedSays(what);
      if (what === "new") {
        stop();
        await take(code!);
      }
    } catch (e) {
      console.warn("The clipboard could not be read", e);
      says.value = "That didn't work. Paste the code into the box instead.";
    } finally {
      looking = false;
    }
  }
  useEventListener(window, "focus", look);
  return { waiting, says, start, stop, look };
}
