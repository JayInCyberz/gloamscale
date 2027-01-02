// Takes the numbers of the character panel over, from a key press in the game
// or from a picture pasted on the page.
import { needRes } from "./style";
import { shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { readSummary } from "./deaths";
import { views } from "./nav";
import { useDeaths } from "./use-deaths";
import type { SheetText } from "@ipc/types";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import {
  applySheet,
  otherClass,
  readSheet,
  SheetChange,
  SheetRead,
  setStats,
} from "./char-sheet";
import { ELEMENTS } from "./config";
import { stillToRead } from "./gear-read";
import { baseClass } from "./kit";
import { charRows, classNow, editChar, titleOf } from "./profiles";
import { goalOf } from "./suggest";
import { keepReading, keepStart } from "./progress";
import { useProfiles } from "./use-profiles";
import { say } from "./use-loot";
import { aOrAn } from "./words";

const unit = (c: SheetChange) =>
  (ELEMENTS as readonly string[]).includes(c.what) ? "%" : "";
export const changeText = (c: SheetChange) =>
  c.from == null
    ? `${c.what} ${c.to}${unit(c)}`
    : `${c.what} ${c.from}${unit(c)} to ${c.to}${unit(c)}`;
const ATTRS = ["Strength", "Dexterity", "Intelligence"];
/** the attributes only when they change: three more numbers are a lot at once */
export function titleText(changes: SheetChange[]): string {
  const news = changes.filter((c) => c.from != null || !ATTRS.includes(c.what));
  return (news.length ? news : changes).map(changeText).join(", ");
}
const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1);

export const useSheet = createGlobalState(() => {
  const { turnTo } = useProfiles();
  const busy = shallowRef(false);
  const error = shallowRef("");

  /** Gives back what to say about it; throws with what went wrong */
  function take(seen: SheetText): { title: string; text: string } {
    const death = readSummary(seen);
    if (death) {
      const said = useDeaths().fromScreen(death);
      views.character = "deaths";
      return said;
    }
    const read = readSheet(seen);
    const cfg = AppConfig().gloam;
    const found = Object.keys(read.res).length;
    if (!found && !read.unclear.length) {
      throw new Error(
        read.panel
          ? "The resistances are out of sight. Scroll the character panel back to the top and try again."
          : "Nothing found to read. Hold the cursor on a piece you wear, or open the character panel or the Death Summary.",
      );
    }
    rightCharacter(read);
    const missing = ELEMENTS.filter((el) => read.res[el] == null);
    keepStart(cfg);
    const { changes, before } = applySheet(cfg, read);
    cfg.sheet = {
      at: Date.now(),
      char: cfg.charId,
      changes,
      before,
      unclear: missing,
      attrs: read.stats.Dex != null,
    };
    keepReading(cfg);
    saveConfig();
    const res = needRes(cfg);
    const need = ELEMENTS.filter(
      (el) => res[el] != null && res[el]! < goalOf(el),
    ).map((el) => `${el} ${goalOf(el) - res[el]!}%`);
    return {
      title: changes.length ? cap(titleText(changes)) : "Same as before",
      text:
        (missing.length ? `Could not read ${missing.join(" or ")}. ` : "") +
        (need.length
          ? `Still short: ${need.join(", ")}.`
          : "Every resistance you know of is on target."),
    };
  }

  /** The panel names a class: turn to the one character it can be, or stop */
  function rightCharacter(read: SheetRead) {
    const cfg = AppConfig().gloam;
    const now = classNow(cfg);
    // nobody said yet what it is, and the panel does
    if (!now && baseClass(read.className))
      editChar(cfg, cfg.charId, { className: baseClass(read.className) });
    if (!otherClass(read, now)) return;
    const cls = baseClass(read.className);
    const fits = charRows(cfg).filter((r) => baseClass(r.className) === cls);
    if (fits.length !== 1) {
      const me = titleOf(charRows(cfg).find((r) => r.now)!);
      throw new Error(
        `This is ${aOrAn(read.className)}, and ${me} is ${aOrAn(now)}. Pick or add the right character first. Nothing was changed.`,
      );
    }
    turnTo(fits[0].id);
  }

  function undo() {
    const cfg = AppConfig().gloam;
    const s = cfg.sheet;
    if (!s || s.char !== cfg.charId) return;
    cfg.res = { ...s.before.res };
    cfg.level = s.before.level;
    if (s.before.stats) setStats(cfg, { ...s.before.stats });
    cfg.sheet = null;
    if (cfg.progress.length > 1) keepReading(cfg);
    else cfg.progress = [];
    saveConfig();
  }

  /** The overlay's half: what the key press read */
  function listen() {
    Host.onEvent("MAIN->CLIENT::sheet-read", (e) => {
      if (e.state === "looking") {
        say("Reading the panel", "This takes a few seconds.");
      } else if (e.state === "failed") {
        say("Couldn't read the screen", "Try again in a moment.");
      } else {
        try {
          const { title, text } = take(e);
          const { worn, sheetKey } = AppConfig().gloam;
          const left = stillToRead(worn).length;
          say(
            title,
            left
              ? `${text} Next, your gear: hold the cursor on each piece you wear and press ${sheetKey}.`
              : text,
            "fa-user",
            9000,
          );
        } catch (err) {
          say("Nothing was changed", (err as Error).message, "fa-user", 9000);
        }
      }
    });
  }

  async function readPicture(file: Blob) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    try {
      const res = await fetch("/read-sheet", {
        method: "POST",
        headers: { "x-gloamscale": "1" },
        body: file,
      });
      if (!res.ok) {
        throw new Error(
          res.status === 400
            ? "This picture can't be opened. Use a PNG or JPEG."
            : "The picture could not be read. Try again.",
        );
      }
      take((await res.json()) as SheetText);
    } catch (e) {
      error.value = (e as Error).message;
    } finally {
      busy.value = false;
    }
  }
  /** True when the paste held a picture */
  function paste(e: ClipboardEvent): boolean {
    const file = [...(e.clipboardData?.files ?? [])].find((f) =>
      f.type.startsWith("image/"),
    );
    if (!file) return false;
    e.preventDefault();
    readPicture(file);
    return true;
  }

  return { busy, error, listen, readPicture, paste, undo };
});
