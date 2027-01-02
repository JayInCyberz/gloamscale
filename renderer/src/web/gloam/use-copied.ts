// Builds on poe.ninja, your own character and others. Its rules keep apps from
// fetching them (poe.ninja/docs/api), so you copy the code on the page there and
// this takes it when you come back: one look at the clipboard each time you return.
import { shallowRef, watch } from "vue";
import { useEventListener } from "@vueuse/core";
import { AppConfig } from "../Config";

export type Copied = "new" | "none" | "same" | "before";
/** What to make of the code in the clipboard */
export function judge(
  code: string | null,
  /** what was in it before you went to the page */
  before: string | null,
  /** the one you have already, where taking it again would bring nothing */
  have?: string,
): Copied {
  if (!code) return "none";
  if (code === have) return "same";
  return code === before ? "before" : "new";
}
export const copiedSays = (what: Copied): string =>
  ({
    new: "",
    none: "No build code copied yet. Copy the Path of Building code on the poe.ninja page, then come back here.",
    same: "That is the same copy as last time. If you changed gear since, refresh your character on poe.ninja first and copy the code again.",
    before:
      'The code in your clipboard was there before you opened the page, so it may be another build. Copy the one on the page. If it is the right one already, press "I copied it".',
  })[what];

async function copied(): Promise<string | null> {
  const res = await fetch("/copied-code", {
    method: "POST",
    headers: { "x-gloamscale": "1" },
  });
  if (!res.ok) throw new Error(String(res.status));
  return ((await res.json()) as { code: string | null }).code;
}

interface Wait {
  link: string;
  take: (code: string) => unknown;
  have?: string;
  before: string | null;
}
/** one at a time in the whole app, or two pages would take the same code */
const wait = shallowRef<Wait | null>(null);

export function useCopied() {
  const mine = shallowRef<Wait | null>(null);
  const waiting = () => mine.value != null && mine.value === wait.value;
  const says = shallowRef("");
  let looking = false;

  async function start(link: string, take: Wait["take"], have?: string) {
    // first, or the browser takes the new tab for a popup
    window.open(link);
    const now: Wait = { link, take, have, before: null };
    says.value = "";
    wait.value = mine.value = now;
    now.before = await copied().catch(() => null);
  }
  function stop() {
    if (waiting()) wait.value = null;
    mine.value = null;
    says.value = "";
  }
  /** `sure`: you pressed the button, so an older code is the right one too */
  async function look(sure = false) {
    const now = mine.value;
    if (!now || !waiting() || looking) return;
    looking = true;
    try {
      const code = await copied();
      if (mine.value !== now || !waiting()) return;
      const what = judge(code, now.before, now.have);
      if (what === "new" || (what === "before" && sure)) {
        stop();
        await now.take(code!);
      } else says.value = copiedSays(what);
    } catch (e) {
      console.warn("The clipboard could not be read", e);
      says.value = "That didn't work. Paste the code into the box instead.";
    } finally {
      looking = false;
    }
  }
  useEventListener(window, "focus", () => look());
  // a code is for the character you had open when you went for it
  watch(() => AppConfig().gloam.charId, stop);
  return { waiting, says, start, stop, look, link: () => mine.value?.link };
}
export type Copying = ReturnType<typeof useCopied>;
