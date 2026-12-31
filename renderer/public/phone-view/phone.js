// The page on the phone. It only shows what the PC sends; every text goes in as
// text, never as HTML.
const $ = (id) => document.getElementById(id);
const el = (tag, cls, ...kids) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter((k) => k !== "" && k != null));
  return e;
};
const TONE = { good: "good", low: "bad" };
let source, last, retry;

function ago(at) {
  const min = Math.floor((Date.now() - at) / 6e4);
  return min < 1 ? "Checked just now" : min < 60 ? `Checked ${min} min ago` : `Checked ${Math.floor(min / 60)} h ago`;
}
const row = (left, right) => el("li", "", left, right);
const list = (rows) => el("ul", "lines", ...rows);

function drawItem(s) {
  const to = $("item");
  if (s.unreadable) return to.replaceChildren(el("p", "ink", "That item couldn't be read. Hover it and press your price key again."));
  if (!s.item) return to.replaceChildren(el("h2", "", "No item yet"), el("p", "", "Hover an item in the game and press your price key. It shows up here."));
  const i = s.item;
  const out = [];
  const name = el("div", "", el("b", "", i.name), i.base && el("span", "dim", i.base));
  const head = el("div", `head r-${/^(rare|magic|unique)$/i.test(i.rarity) ? i.rarity.toLowerCase() : "plain"}`, name);
  if (/^https:\/\/(web\.poecdn|raw\.githubusercontent)\.com\//.test(i.icon)) {
    const img = el("img");
    img.alt = "";
    img.onerror = () => img.remove();
    img.src = i.icon;
    head.prepend(img);
  }
  out.push(head);
  if (s.label) out.push(el("p", `call ${TONE[s.tone] || "ink"}`, s.label));
  if (s.price) out.push(el("p", "price", s.price));
  for (const t of [s.range, s.quick, s.trend]) if (t) out.push(el("p", "", t));
  if (s.busy) out.push(el("p", "ink", "Looking up listings."));
  if (s.error) out.push(el("p", "bad", s.error));
  if (s.why) out.push(el("p", "", s.why));
  if (s.at) out.push(el("p", "dim", ago(s.at)));
  if (s.craft) out.push(el("h2", "", "Craft on it?"), el("p", "", s.craft));
  if (i.res.length)
    out.push(el("h2", "", "On your character"), list(i.res.map((r) =>
      row(el("span", "", `${r.el[0].toUpperCase()}${r.el.slice(1)} resistance`), el("span", r.gain > 0 ? "good" : "bad", `${r.gain > 0 ? "+" : ""}${r.gain}%, to ${r.after}%`)))));
  if (i.stats.length)
    out.push(el("h2", "", "Rolls"), list(i.stats.map((m) =>
      row(el("span", m.strong ? "ink" : "", m.text), m.tier ? el("span", "dim", `T${m.tier}`) : ""))));
  if (s.rows.length)
    out.push(el("h2", "", "Listed like it"), list(s.rows.map((r) =>
      row(el("span", "ink", r.price, r.same && el("small", "", r.same)), el("span", "dim", r.mine ? `yours, ${r.age}` : r.age)))));
  to.replaceChildren(...out);
}

function drawLists(s) {
  $("selling").replaceChildren(
    el("h2", "", "On sale"),
    s.selling.length
      ? list(s.selling.map((x) => row(el("span", "ink", x.name, el("small", x.act ? "bad" : "", [x.advice, x.age && `priced ${x.age} ago`].filter(Boolean).join(", "))), el("span", "ink", x.price))))
      : el("p", "", "Nothing on sale that Gloamscale knows of. Price check your own listed items on the PC."),
  );
  $("checked").replaceChildren(
    el("h2", "", "Checked this session"),
    s.total && el("p", "ink", s.total),
    s.checked.length
      ? list(s.checked.map((x) => row(el("span", "ink", x.name, el("small", "", x.call)), el("span", "ink", x.price))))
      : el("p", "", "Nothing yet."),
  );
  $("rates").textContent = s.rates;
}

function draw() {
  if (!last) return;
  drawItem(last);
  drawLists(last);
}
function show(id) {
  for (const n of ["pair", "view"]) $(n).hidden = n !== id;
  $("tabs").hidden = id !== "view";
}

async function connect() {
  clearTimeout(retry);
  source?.close();
  source = undefined;
  if (document.visibilityState !== "visible") return;
  const mine = (source = new EventSource("/live"));
  mine.onopen = () => {
    if (mine !== source) return;
    $("gone").hidden = true;
    show("view");
    if (!last) drawItem({});
  };
  mine.onmessage = (e) => {
    last = JSON.parse(e.data);
    draw();
  };
  mine.onerror = async () => {
    if (mine !== source) return;
    // closed for good means not paired; otherwise the browser tries again itself
    const refused = mine.readyState === 2;
    if (refused) {
      mine.close();
      const known = await fetch("/live", { method: "HEAD" }).then(() => true, () => false);
      if (known) {
        last = undefined;
        return show("pair"), fromLink();
      }
      retry = setTimeout(connect, 3000);
    }
    $("gone").hidden = false;
  };
}

async function pair(code) {
  const said = $("said");
  said.textContent = "";
  try {
    const r = await fetch("/pair", { method: "POST", body: code });
    if (r.ok) {
      show("view");
      return connect();
    }
    said.textContent = r.status === 403
      ? "That code isn't right. Try again."
      : "That code is no longer good. Press Pair a phone on your PC for a new one.";
  } catch {
    said.textContent = "Your PC doesn't answer. Is Gloamscale open and your phone on the same Wi-Fi?";
  }
}
/** the QR code on the PC holds the code behind a #, which never goes over the network */
function fromLink() {
  const code = /^#(\d{6})$/.exec(location.hash)?.[1];
  if (!code) return;
  history.replaceState(null, "", "/");
  pair(code);
}

$("pair").querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  const code = $("code").value.replace(/\D/g, "");
  if (code.length === 6) pair(code);
  else $("said").textContent = "The code has six numbers.";
};
for (const b of $("tabs").children)
  b.onclick = () => {
    for (const o of $("tabs").children) {
      o.setAttribute("aria-pressed", String(o === b));
      $(o.dataset.tab).hidden = o !== b;
    }
    scrollTo(0, 0);
  };
$("leave").onclick = async () => {
  await fetch("/leave", { method: "POST" }).catch(() => {});
  last = undefined;
  source?.close();
  show("pair");
};
document.addEventListener("visibilitychange", connect);
setInterval(() => last && document.visibilityState === "visible" && drawItem(last), 60000);
connect();
