import { computed } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { useClientLog } from "../client-log/client-log";
import {
  cheapestFix,
  Death,
  KEEP,
  Kind,
  mainKind,
  patternOf,
  resNow,
  SAME,
  Summary,
} from "./deaths";
import { resIn } from "./gains";
import { active } from "./profiles";
import { useOffers } from "./use-offers";
import { useWhatIf } from "./use-whatif";
import { useMoney } from "./useMoney";

export const useDeaths = createGlobalState(() => {
  const { areaLevel, zoneName } = useClientLog();
  const { steps, me } = useOffers();
  const { offered } = useWhatIf();
  const { itemEx } = useMoney();
  const cfg = computed(() => AppConfig().gloam);
  const mine = computed(() =>
    cfg.value.deaths.filter((d) => d.char === cfg.value.charId),
  );
  /** the last ones say more about you now than all of them */
  const recent = computed(() => mine.value.slice(0, 10));
  const pattern = computed(() => patternOf(recent.value));

  function add(more: Partial<Death>, at = Date.now()): Death {
    const c = cfg.value;
    const death: Death = {
      id: at.toString(36),
      at,
      char: c.charId,
      level: c.level,
      zone: "",
      area: null,
      took: {},
      kept: {},
      kind: null,
      seconds: null,
      hits: null,
      who: "",
      res: resNow(c),
      ...more,
    };
    c.deaths = [death, ...c.deaths.filter((d) => d.id !== death.id)]
      .sort((a, b) => b.at - a.at)
      .slice(0, KEEP);
    saveConfig();
    return death;
  }
  /** where you are, when the log is read */
  const here = () => ({
    zone: zoneName.value ?? "",
    area: areaLevel.value ?? null,
  });
  /** the log saw one: only the overlay reads it */
  function fromLog(name: string, at: number) {
    // the log's old lines come by at the start, and others in the party die too
    if (name !== active(cfg.value).name || Date.now() - at > SAME) return;
    if (mine.value.some((d) => Math.abs(d.at - at) < 5000)) return;
    add(here(), at);
  }
  /** Joins the summary to the death it belongs to; gives back what to say */
  function fromScreen(s: Summary): { title: string; text: string } {
    const now = Date.now();
    const { took, kept, seconds, hits, sure } = s;
    // numbers that don't add up to the total would mislead
    const facts = { ...(sure && { took, kept }), seconds, hits };
    const last = mine.value[0];
    if (last && now - last.at < SAME && !Object.keys(last.took).length) {
      Object.assign(last, facts);
      saveConfig();
    } else add({ ...here(), ...facts });
    if (!sure) {
      return {
        title: "Death saved, but its numbers weren't clear",
        text: "Pick what hit you under Character, Play, Deaths.",
      };
    }
    const kind = mainKind(mine.value[0])!;
    const fix = fixFor(kind);
    return {
      title: `${kind[0].toUpperCase()}${kind.slice(1)} did the most damage`,
      text: `${fix.title}. More under Character, Play, Deaths.`,
    };
  }

  const fixFor = (kind: Kind) =>
    cheapestFix(
      kind,
      pattern.value,
      cfg.value,
      steps.value,
      kind === "physical"
        ? []
        : offered.value.flatMap((c) => {
            if (!c.ex || /^Set /.test(c.slots[0])) return [];
            const now = cfg.value.res[kind];
            if (now == null) return [];
            return c.slots.map((slot) => ({
              name: c.name,
              slot,
              ex: c.ex!,
              link: c.link,
              to:
                now +
                resIn(c.worn.mods, kind) -
                resIn(
                  me.value.worn.find((w) => w.slot === slot)?.mods ?? [],
                  kind,
                ),
            }));
          }),
      itemEx,
    );
  const fix = computed(() =>
    pattern.value ? fixFor(pattern.value.kind) : null,
  );

  function change(id: string, to: Partial<Death>) {
    const d = cfg.value.deaths.find((x) => x.id === id);
    if (!d) return;
    Object.assign(d, to);
    saveConfig();
  }
  function drop(id: string) {
    cfg.value.deaths = cfg.value.deaths.filter((d) => d.id !== id);
    saveConfig();
  }
  const named = computed(() => Boolean(active(cfg.value).name));
  return {
    named,
    mine,
    recent,
    pattern,
    fix,
    add,
    fromLog,
    fromScreen,
    change,
    drop,
  };
});
