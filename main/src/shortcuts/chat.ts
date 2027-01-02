import { uIOhook, UiohookKey as Key } from "uiohook-napi";
import { mayType } from "./chat-rules";
import type { HostClipboard } from "./HostClipboard";

/** One press of yours, one line in the chat */
export function typeInChat(text: string, clipboard: HostClipboard) {
  if (!mayType(text)) return;
  clipboard.restoreShortly((clipboard) => {
    clipboard.writeText(text);
    // the popup's buttons are pressed with Ctrl held, and Ctrl + Enter is the
    // game's answer to the last whisper: the command would go to the buyer
    for (const held of [Key.Ctrl, Key.CtrlRight, Key.Shift, Key.ShiftRight])
      uIOhook.keyToggle(held, "up");
    uIOhook.keyTap(Key.Enter);
    uIOhook.keyTap(Key.V, [Key.Ctrl]);
    uIOhook.keyTap(Key.Enter);
  }, true);
}
