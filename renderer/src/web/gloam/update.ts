import type { UpdateInfo } from "@ipc/types";

/** Empty when there is nothing to say over the menu */
export function updateText(u: UpdateInfo): string {
  switch (u.state) {
    case "ready":
      return `Version ${u.version} is out (${u.mb} MB). The app restarts, your settings stay.`;
    case "downloading":
      return `Downloading ${u.version}: ${u.percent}%`;
    case "installing":
      return `Installing ${u.version}. It restarts by itself.`;
    case "failed":
      return `The update did not work: ${u.why}. You still have the old version.`;
    default:
      return "";
  }
}

export async function askUpdate(what: "install" | "check" | "page") {
  await fetch(`/update/${what}`, {
    method: "POST",
    headers: { "x-gloamscale": "1" },
  });
}
