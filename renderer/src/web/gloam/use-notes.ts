// GGG's notes on patches and hotfixes, read when Home or "After a patch" opens
// and the last look is a few hours old, with the lines about what is yours.
import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { FARMS } from "./farms";
import { NEWS_URL, type Notes, readNews, yoursIn } from "./hotfix";
import type { Term } from "./patch";
import { classNow } from "./profiles";
import { useFarms } from "./use-farms";
import { useLedger } from "./use-ledger";
import { usePatch } from "./use-patch";

const OLD = 3 * 36e5;
/** after this a hotfix is no news any more */
const FRESH = 5 * 864e5;

export const useNotes = createGlobalState(() => {
  const cfg = computed(() => AppConfig().gloam);
  const { tabs } = useLedger();
  const { mine } = usePatch();
  const farms = useFarms();
  const list = shallowRef<Notes[]>([]);
  const busy = shallowRef(false);
  const failed = shallowRef(false);
  let at = 0;

  async function load() {
    if (busy.value || Date.now() - at < OLD) return;
    busy.value = true;
    try {
      const res = await Host.proxy(NEWS_URL, {
        signal: AbortSignal.timeout(30_000),
      });
      const found = res.ok ? readNews(await res.text(), Date.now()) : [];
      failed.value = !found.length;
      if (found.length) {
        list.value = found;
        at = Date.now();
      }
    } catch {
      failed.value = true;
    } finally {
      busy.value = false;
    }
  }

  const terms = computed((): Term[] => {
    const c = cfg.value;
    const farm =
      FARMS.find((f) => f.id === c.atlas.farm) ?? farms.value[0].farm;
    const of = (group: string, words: Array<string | undefined>): Term[] =>
      words.flatMap((word) => (word ? [{ group, word }] : []));
    return [
      ...of("Your skills and supports", [
        // "Rapid Attacks II" is often only named by its family
        ...[...mine.value.gems.keys()].flatMap((g) => [
          g,
          g.replace(/ (I|II|III|IV|V)$/, ""),
        ]),
      ]),
      ...of("Your class", [
        c.character?.ascendancy,
        classNow(c),
        ...(classNow(c) === "Shadow" ? ["Darkness", "Shade", "Glory"] : []),
      ]),
      ...of("What you wear", [
        ...c.worn.filter((w) => w.rarity === "Unique").map((w) => w.name),
        ...c.worn.map((w) => w.base),
        ...c.worn.filter((w) => w.slot.includes("hand")).map((w) => w.category),
      ]),
      ...of("What you farm", [
        ...[
          "Essence",
          "Expedition",
          "Abyss",
          "Breach",
          "Ritual",
          "Trial of Chaos",
        ].filter((w) => farm?.name.includes(w)),
        "Waystone",
        "Tablet",
      ]),
      ...of("What you save for or keep", [
        ...c.goals.map((g) => g.name),
        ...tabs.value.flatMap((t) => t.list.map((r) => r.name)),
      ]),
    ];
  });

  const notes = computed(() =>
    list.value.map((n) => ({ ...n, yours: yoursIn(n, terms.value) })),
  );
  /** out since you last looked, and about something of yours */
  const unread = computed(
    () =>
      notes.value.find(
        (n) =>
          n.id > cfg.value.notesSeen &&
          n.yours.size &&
          Date.now() - Date.parse(n.day) < FRESH,
      ) ?? null,
  );
  async function seen() {
    await load();
    const top = list.value[0]?.id ?? 0;
    if (top <= cfg.value.notesSeen) return;
    cfg.value.notesSeen = top;
    saveConfig();
  }
  return { terms, notes, unread, busy, failed, load, seen };
});
