// Turns the browser page to a boss's sheet when you walk into the fight, and
// back to where you were when you leave.
import { watch } from "vue";
import { AppConfig } from "../Config";
import { show, wanted } from "./nav";
import { useNav } from "./use-nav";
import { useWhere } from "./use-where";
import { sheetFor } from "./where";

const FRESH_MS = 60_000;
const BOSSES = "farm/bosses";
/** these wait for you to do something there */
const BUSY = ["health", "setup", "phone"];

export function followFights() {
  const { where } = useWhere();
  const { here, open } = useNav();
  /** where you were before, while the sheet is there because of the fight */
  let before: { page: string; boss: string } | null = null;
  watch(where, ({ zone, at }, was) => {
    if (zone === was.zone && at === was.at) return;
    // the page reads the whole day's log when it opens
    if (Date.now() - at > FRESH_MS) return;
    const boss = sheetFor(zone);
    if (boss) {
      if (!AppConfig().gloam.followBosses || BUSY.includes(here.value)) return;
      if (here.value !== BOSSES) before = { page: here.value, boss };
      show({ tab: "farm", view: "bosses" }, boss);
    } else if (before) {
      // you went somewhere else yourself, or opened another sheet: stay there
      if (here.value === BOSSES && wanted.boss === before.boss)
        open(before.page);
      before = null;
    }
  });
}
