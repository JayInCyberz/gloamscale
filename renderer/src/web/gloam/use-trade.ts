import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { Host } from "@/web/background/IPC";
import { AppConfig } from "../Config";
import { useMoney } from "./useMoney";
import { useSales } from "./use-sales";
import {
  Act,
  chatLine,
  lowball,
  NEWS,
  queue,
  readWhisper,
  SAMPLE_FOR,
  sampleWhisper,
  WAITS,
  Whisper,
} from "./whisper";

/** Whispers waiting for you, and the one line each press sends */
export const useTrade = createGlobalState(() => {
  const cfg = computed(() => AppConfig().gloam.trade);
  const list = shallowRef<Whisper[]>([]);
  const at = shallowRef(0);
  const done = shallowRef<Partial<Record<Act, number>>>({});
  const { open, markSold, traded } = useSales();
  const { toEx } = useMoney();
  let ids = 0;

  const current = computed<Whisper | undefined>(
    () => list.value[Math.min(at.value, list.value.length - 1)],
  );
  const listing = computed(() => {
    const item = current.value?.item;
    return item ? open.value.find((s) => sameItem(s.name, item)) : undefined;
  });
  const warning = computed(() =>
    current.value ? lowball(current.value.price, listing.value, toEx) : null,
  );

  function heard(text: string, when: number) {
    if (!cfg.value.popup || Math.abs(Date.now() - when) > NEWS) return;
    const w = readWhisper(text, Date.now());
    if (!w) return;
    list.value = queue(
      list.value,
      { ...w, id: ++ids },
      { others: cfg.value.others },
    );
  }

  /** The log says that you traded, not what. One waiting buyer: likely that. */
  function maybeSold(when: number) {
    if (Math.abs(Date.now() - when) > NEWS) return;
    const hits = list.value.flatMap((w) => {
      const s = !w.sample && open.value.find((x) => sameItem(x.name, w.item));
      return s ? [{ key: s.key, from: w.from }] : [];
    });
    if (hits.length === 1) traded(hits[0].key, hits[0].from);
  }

  function dismiss() {
    const gone = current.value;
    if (!gone) return;
    list.value = list.value.filter((w) => w !== gone);
    at.value = 0;
    done.value = {};
  }
  function step(by: number) {
    at.value = (at.value + by + list.value.length) % list.value.length;
    done.value = {};
  }
  setInterval(() => {
    const fresh = list.value.filter((w) => Date.now() - w.at < WAITS);
    if (fresh.length !== list.value.length) {
      list.value = fresh;
      at.value = 0;
    }
  }, 15_000);

  function sample() {
    const w = sampleWhisper(Date.now(), AppConfig().leagueId ?? "");
    list.value = [w, ...list.value.filter((x) => !x.sample)];
    at.value = 0;
    done.value = {};
    setTimeout(() => {
      if (!list.value.includes(w)) return;
      list.value = list.value.filter((x) => x !== w);
      at.value = 0;
      done.value = {};
    }, SAMPLE_FOR);
  }

  /** One press, one line in the game's chat */
  function act(what: Act) {
    if (current.value?.sample) {
      done.value = { ...done.value, [what]: Date.now() };
      return;
    }
    const text = chatLine(what, current.value?.from, cfg.value);
    if (!text) return;
    Host.sendEvent({
      name: "CLIENT->MAIN::user-action",
      payload: { action: "chat", text },
    });
    done.value = { ...done.value, [what]: Date.now() };
  }

  Host.onEvent("MAIN->CLIENT::widget-action", ({ target }) => {
    if (target === "trade:dismiss") dismiss();
    else if (target === "trade:sample") sample();
    else if (target.startsWith("trade:")) act(target.slice(6) as Act);
  });

  return {
    cfg,
    list,
    current,
    at,
    done,
    listing,
    warning,
    heard,
    traded: maybeSold,
    act,
    dismiss,
    step,
    sold() {
      if (listing.value) markSold(listing.value.key, true);
      dismiss();
    },
  };
});

/** "Gloom Loop, Sapphire Ring" and "Gloom Loop Sapphire Ring" */
const sameItem = (a: string, b: string) => plain(a) === plain(b);
const plain = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
