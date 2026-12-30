import { uIOhook, UiohookKey as Key } from "uiohook-napi";
import { mayType } from "./chat-rules";
import type { HostClipboard } from "./HostClipboard";

/** One press of yours, one line in the chat */
export function typeInChat(text: string, clipboard: HostClipboard) {
  if (!mayType(text)) return;
  clipboard.restoreShortly((clipboard) => {
    clipboard.writeText(text);
    uIOhook.keyTap(Key.Enter);
    uIOhook.keyTap(Key.V, [Key.Ctrl]);
    uIOhook.keyTap(Key.Enter);
  }, true);
}
