// The last checked item, as the overlay sends it to pages and windows.
import { onUnmounted, shallowRef } from "vue";
import Sockette from "sockette";
import type { PanelAction, PanelMessage, PanelState } from "@ipc/panel";

/**
 * Only a page you can see counts as showing prices. With the tab in the
 * background or closed the overlay goes back to working alone.
 */
export function usePanel() {
  const state = shallowRef<PanelState>();
  let socket: Sockette | null = null;
  const follow = () => {
    const seen = document.visibilityState === "visible";
    if (seen && !socket) {
      socket = new Sockette(
        `ws://${window.location.host}/panel-events?browser`,
        {
          onmessage: (e) => {
            const msg = JSON.parse(e.data as string) as PanelMessage;
            if (msg.type === "state") state.value = msg.state;
          },
        },
      );
    } else if (!seen && socket) {
      socket.close();
      socket = null;
    }
  };
  follow();
  document.addEventListener("visibilitychange", follow);
  onUnmounted(() => {
    document.removeEventListener("visibilitychange", follow);
    socket?.close();
  });
  const act = (a: PanelAction) =>
    socket?.send(JSON.stringify({ type: "act", act: a }));
  return { state, act };
}
