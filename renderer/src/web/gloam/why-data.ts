// What skills leave behind and use up, the numbers of each support and the game's
// own keyword texts, from tools/make-why.py. Loaded when a page needs it.
import { shallowRef } from "vue";

export interface WhyData {
  /** the patch it was read from */
  patch: string;
  /** by skill or support: [what it leaves, what it uses] */
  links: Record<string, [string[], string[]]>;
  /** by skill or support: what else it leaves on an enemy or on you */
  brings: Record<string, string[]>;
  /** by support: what it does, and its lines with numbers at the top level */
  supports: Record<string, [string, string[]]>;
  /** the game's keyword texts: [name, text] */
  words: Record<string, [string, string]>;
  /** skills you can cut a gem for; the rest come from an item or a passive */
  gems: string[];
}

export const whyData = shallowRef<WhyData | null>(null);
export const whyFailed = shallowRef(false);
let loading: Promise<void> | null = null;
export function loadWhyData(): Promise<void> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/why.json`)
    .then(async (r) => {
      whyData.value = (await r.json()) as WhyData;
      whyFailed.value = false;
    })
    .catch((e) => {
      console.warn("No data for the explanations", e);
      whyFailed.value = true;
      loading = null;
    });
  return loading;
}
