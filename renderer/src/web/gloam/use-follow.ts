// The overlay looks once a day whether the build you follow changed. Only
// links that can change are asked: a character on poe.ninja or a guide page.
import { watch } from "vue";
import { AppConfig } from "../Config";
import { canChange } from "./pob";
import { useTree } from "./use-tree";
import { say } from "./use-loot";

const DAY = 20 * 36e5;

export function keepFollow() {
  const { look } = useTree();
  const tried = new Map<string, number>();
  async function check() {
    const f = AppConfig().gloam.follow;
    const now = Date.now();
    if (!f || !canChange(f.link) || now - f.checkedAt < DAY) return;
    if (now - (tried.get(f.link) ?? 0) < 4 * 36e5) return;
    tried.set(f.link, now);
    try {
      if (await look()) {
        const news = AppConfig().gloam.follow?.news;
        say(
          `${f.name} changed the build`,
          `${news?.lines[0] ?? ""}. See Character, Build, Build checklist.`,
          "fa-user",
          9000,
        );
      }
    } catch (e) {
      console.warn("The followed build could not be read again", e);
    }
  }
  setTimeout(check, 20_000);
  setInterval(check, 36e5);
  watch(() => AppConfig().gloam.charId, check);
}
