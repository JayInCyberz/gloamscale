import { createGlobalState } from "@vueuse/core";
import { readonly, shallowRef } from "vue";
import { Host } from "@/web/background/IPC";
import { ClientLogEvent } from "@ipc/types";
import { logRun } from "@/web/gloam/run-log";
import { logWhere } from "@/web/gloam/use-where";
import {
  ClientLogInfoType,
  getClientLogParseVersion,
  parseClientLogText,
} from "./client-log-parser";

/** What the characters add: whose level-up it is, and a new one's first steps */
export const logRules = {
  named: (_name: string, _event: ClientLogEvent) => {},
  mine: (_event: { charName: string; charClass: string; level: number }) =>
    true,
  isNew: () => true,
  died: (_name: string, _at: number) => {},
  /** every line that means something */
  parsed: (_event: ClientLogEvent) => {},
  /** a trade with another player went through */
  traded: (_at: number) => {},
  /** every line, with when it was written */
  heard: (_text: string, _at: number) => {},
};

const LogRegex =
  /^(?<datetime>\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}) (?<millis>\d+) (?<source>[a-f0-9]+) \[\S+ \S+ \S+\] (?<text>.*)$/;

export const useClientLog = createGlobalState(() => {
  const areaLevel = shallowRef<number>(1);
  const zoneName = shallowRef<string>("G1_1"); // default to riverbank
  const playerLevel = shallowRef<number>(1);
  const lastCharacter = shallowRef<string>("");
  let gameStartMillis = 0;
  let logParseVersion = 0; // UPDATE ME IF GAME LOG FORMAT CHANGES, so the default is correct for current game version

  let currentDateTime = 0;

  function handleLine(line: string) {
    const wholeLineMatch = line.match(LogRegex);
    if (!wholeLineMatch) return;
    const { text, datetime, millis } = wholeLineMatch.groups!;
    const millisNum = Number.parseInt(millis, 10);

    const data = parseClientLogText(text, datetime, millisNum, logParseVersion);
    if (text[0] === "@") logRules.heard(text, data.ts);
    if (text === ": Trade accepted.") logRules.traded(data.ts);
    updateRefsFromData(data);
    logRun(data);
    logWhere(data);
    if (data.ts < currentDateTime) {
      console.warn(`time just went backwards: ${data.ts} < ${currentDateTime}`);
    }
    currentDateTime = data.ts;

    if (data.type !== ClientLogInfoType.Log) logRules.parsed(data);
  }

  function updateRefsFromData(data: ClientLogEvent) {
    if (data.type === ClientLogInfoType.GameStart) {
      gameStartMillis = data.ms;
    } else if (data.type === ClientLogInfoType.LoadZone) {
      // ignore town/hideout for purpose of level tracking
      if (!(data.zone.includes("town") || data.zone.includes("hideout"))) {
        if (data.zone === "g1_1" && logRules.isNew()) {
          // can only be on riverbank if new character
          playerLevel.value = 1;
        }

        areaLevel.value = data.areaLevel;
        zoneName.value = data.zone;
      }
    } else if (data.type === ClientLogInfoType.PlayerDeath) {
      logRules.died(data.charName, data.ts);
    } else if (data.type === ClientLogInfoType.LevelUp) {
      logRules.named(data.charName, data);
      // players near you show up in the log too
      if (logRules.mine(data)) playerLevel.value = data.level;
      lastCharacter.value = data.charName;
    } else if (data.type === ClientLogInfoType.PermanentBonus) {
      logRules.named(data.charName, data);
    } else if (data.type === ClientLogInfoType.GameVersion) {
      logParseVersion = getClientLogParseVersion(data.version);
    }

    if (data.ms < gameStartMillis) {
      console.warn("Millis rolled over");
    }
  }

  function setPlayerLevel(level: number | "") {
    if (level === "") {
      return;
    }
    playerLevel.value = level;
  }

  function testOnlyResetGameMillis() {
    gameStartMillis = 0;
  }

  return {
    handleLine,
    playerLevel: readonly(playerLevel),
    areaLevel: readonly(areaLevel),
    zoneName: readonly(zoneName),
    setPlayerLevel,
    testOnlyResetGameMillis,
  };
});
