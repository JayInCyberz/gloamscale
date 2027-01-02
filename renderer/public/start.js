const $ = (id) => document.getElementById(id);
function row(id, state, title, text) {
  const li = $(id);
  li.className = state;
  li.querySelector("b").textContent = title;
  li.querySelector("span").textContent = text;
}
async function tick() {
  let s;
  try {
    s = await (await fetch("/status")).json();
  } catch {
    $("headline").textContent = "Gloamscale has stopped. Start it again.";
    return;
  }
  const key = (s.copyKey || "the price check key").replace("Equal", "=").replace("Minus", "-");
  if (s.game === "no-access") {
    row("game", "bad", "The game runs as administrator", "Quit, then right-click Gloamscale and choose Run as administrator.");
  } else if (s.game === "attached") {
    row("game", "ok", "Path of Exile 2 found", "The overlay sits on top of it. Windowed Fullscreen is right.");
  } else {
    row("game", "", "Waiting for Path of Exile 2", "Start the game in Windowed Fullscreen, or click into it.");
  }
  if (s.failedKeys.length) {
    row("keys", "bad", `${s.failedKeys.join(" and ")} is taken`, "Another program uses it. Close Exiled Exchange 2 if it is running.");
  } else if (s.gameFocusedOnce) {
    row("keys", "ok", "Hotkeys ready", `${key} for a price check, ${s.overlayKey} for the menu.`);
  } else {
    row("keys", "", "Hotkeys turn on with the game", `${key} for a price check, ${s.overlayKey} for the menu.`);
  }
  if (!s.lastCopy) {
    row("copy", "", "No item read yet", `Point at an item in the game and press ${key}.`);
  } else if (s.lastCopy.ok) {
    row("copy", "ok", "Item read", s.lastCopy.name);
  } else {
    row("copy", "bad", "The game copied nothing", "Keep the cursor on the item until its tooltip shows, then press again.");
  }
  $("headline").textContent =
    s.game === "no-access" || s.failedKeys.length
      ? "Something needs fixing before it can work."
      : s.lastCopy?.ok
        ? "Working. You can hide this window."
        : s.game === "attached"
          ? "Running. Try it on an item."
          : "Running. It appears on top of the game once the game is open.";
  $("foot").textContent = `Version ${s.version}. Closing this window keeps it running in the tray. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.`;
}
const HEAD = { "x-gloamscale": "1" };
/** while it downloads or installs, its progress is worth a look every second */
let updating = false;
async function update() {
  const u = await (await fetch("/update")).json().catch(() => null);
  if (!u) return;
  updating = u.state === "downloading" || u.state === "installing";
  const [text, button] = {
    ready: () => [`Version ${u.version} is out (${u.mb} MB).`, "Update"],
    downloading: () => [`Downloading ${u.version}: ${u.percent}%`, ""],
    installing: () => [`Installing ${u.version}. It restarts by itself.`, ""],
    done: () => ["Updated. Your settings are as you left them.", ""],
    failed: () => [`The update did not work: ${u.why}. You still have the old version.`, "Get it by hand"],
  }[u.state]?.() ?? ["", ""];
  $("update").className = text ? "on" : "";
  $("update").querySelector("span").textContent = text;
  const b = $("update").querySelector("button");
  b.textContent = button;
  b.style.display = button ? "" : "none";
  b.dataset.do = u.state === "failed" ? "page" : "install";
}
$("update").addEventListener("click", async (e) => {
  if (!e.target.dataset?.do) return;
  await fetch(`/update/${e.target.dataset.do}`, { method: "POST", headers: HEAD });
  update().catch(() => {});
});
update().catch(() => {});
document.body.addEventListener("click", async (e) => {
  if (e.target.id === "see") {
    const { text } = await (await fetch("/status/report")).json();
    $("report").querySelector("pre").textContent = text;
    $("report").className = "on";
  } else if (e.target.id === "back") $("report").className = "";
  const what = e.target.dataset?.do;
  if (!what || e.target.closest("#update")) return;
  await fetch(`/status/${what}`, { method: "POST", headers: HEAD });
  if (what === "report") {
    e.target.textContent = "Copied";
    setTimeout(() => (e.target.textContent = "Copy"), 1500);
  }
});
tick();
let turn = 0;
setInterval(() => {
  // minimized, nobody reads it
  if (document.hidden) return;
  turn += 1;
  if (turn % 2 === 0) tick();
  if (updating || turn % 5 === 0) update().catch(() => {});
}, 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) tick();
});
