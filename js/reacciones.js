/* Menu de mensajes (mantener presionado): reacciones arriba del mensaje, acciones en barras arriba y abajo. */
const RX_ST = 'style="fill:%F;stroke:none"';
const rxs = (f, body) => '<svg viewBox="0 0 24 24">' + body.replace(/%F/g, f) + "</svg>";
const HEART = "M12 21s-7.5-4.6-9.5-9.2C1 8 3.2 4.5 6.7 4.5c2 0 3.5 1 5.3 3 1.8-2 3.3-3 5.3-3 3.5 0 5.7 3.5 4.2 7.3C19.5 16.4 12 21 12 21z";
const THUMB = "M2 21h4V9H2v12zm20-11c0-1.1-.9-2-2-2h-6.3l1-4.6.03-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6C6.2 7.9 6 8.4 6 9v10c0 1.1.9 2 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7c.1-.2.2-.5.2-.8v-2z";
/* reacciones modernas: insignias redondas con degradado, brillo y detalle. Los degradados se definen una sola vez en el documento. */
(function () {
  const d = document.createElement("div"); d.setAttribute("aria-hidden", "true"); d.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  const g = (id, a, b, c) => '<radialGradient id="' + id + '" cx="35%" cy="28%" r="85%"><stop offset="0" stop-color="' + a + '"/><stop offset=".62" stop-color="' + b + '"/><stop offset="1" stop-color="' + c + '"/></radialGradient>';
  d.innerHTML = '<svg width="0" height="0"><defs>' + g("rgY", "#fff0a0", "#ffc928", "#f09a10") + g("rgR", "#ff9b8a", "#ff4d3d", "#c9201a") + g("rgL", "#ff8aa0", "#f1315a", "#b8123a") + g("rgB", "#8fc8ff", "#2f86f5", "#1556c4") + g("rgG", "#c2cad6", "#7d8798", "#505a6b") + g("rgD", "#b86a86", "#8a1d47", "#4e0a26") + "</defs></svg>"; document.body.append(d);
})();
const rxF = (grad, inner) => '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" style="fill:url(#' + grad + ');stroke:none"/><ellipse cx="9" cy="6.2" rx="5.6" ry="3" style="fill:#fff;opacity:.32;stroke:none"/>' + inner + "</svg>";
const W = "fill:#fff;stroke:none", K = "fill:none;stroke:#4a2a08;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round";
const RX = {
  like: { n: "Me gusta", svg: rxF("rgB", '<path style="' + W + '" transform="translate(4.6 4.4) scale(.64)" d="' + THUMB + '"/>') },
  dislike: { n: "No me gusta", svg: rxF("rgG", '<path style="' + W + '" transform="translate(19.4 19.6) rotate(180) scale(.64)" d="' + THUMB + '"/>') },
  love: { n: "Me encanta", svg: rxF("rgL", '<path style="' + W + '" transform="translate(4.7 5) scale(.6)" d="' + HEART + '"/>') },
  haha: { n: "Me hace reír", svg: rxF("rgY", '<path d="M6.6 10q1.8-2.4 3.6 0M13.8 10q1.8-2.4 3.6 0" style="' + K + '"/><path d="M6.4 13h11.2a5.6 5.6 0 0 1-11.2 0z" style="fill:#5a1d12;stroke:none"/><path d="M9.2 17.3q2.8-2.1 5.6 0q-2.8 1.5-5.6 0z" style="fill:#ff7f8e;stroke:none"/><path d="M6.6 13.2h10.8" style="fill:none;stroke:#fff;stroke-width:1.3;stroke-linecap:round;opacity:.9"/>') },
  cry: { n: "Me entristece", svg: rxF("rgY", '<ellipse cx="8.6" cy="10" rx="1.2" ry="1.5" style="fill:#4a2a08;stroke:none"/><ellipse cx="15.4" cy="10" rx="1.2" ry="1.5" style="fill:#4a2a08;stroke:none"/><path d="M8.4 17.4q3.6-3.4 7.2 0" style="' + K + '"/><path d="M7.3 12.2c.1 1.8-1.1 2.5-1.1 3.5a1.1 1.1 0 0 0 2.2 0c0-1-1.1-1.7-1.1-3.5z" style="fill:#5ec3ff;stroke:none"/>') },
  angry: { n: "Me enoja", svg: rxF("rgR", '<path d="M6.4 8.2l4 1.7M17.6 8.2l-4 1.7" style="fill:none;stroke:#3b0d08;stroke-width:1.8;stroke-linecap:round"/><ellipse cx="8.8" cy="11.4" rx="1.2" ry="1.3" style="fill:#3b0d08;stroke:none"/><ellipse cx="15.2" cy="11.4" rx="1.2" ry="1.3" style="fill:#3b0d08;stroke:none"/><path d="M8.2 17q3.8-3 7.6 0" style="fill:none;stroke:#3b0d08;stroke-width:1.7;stroke-linecap:round"/>') },
  broken: { n: "Corazón roto", svg: rxF("rgD", '<path style="' + W + '" transform="translate(4.7 5) scale(.6)" d="' + HEART + '"/><path d="M12.4 6.6l-1.9 3.3 2.6 1.7-2.1 4" style="fill:none;stroke:#8a1d47;stroke-width:1.4;stroke-linejoin:round;stroke-linecap:round"/>') },
};
Object.assign(ICON, {
  reply: '<svg viewBox="0 0 24 24"><path d="M9 7L4 12l5 5M4 12h9a7 7 0 0 1 7 7v1"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
  fwd: '<svg viewBox="0 0 24 24"><path d="M15 7l5 5-5 5M20 12h-9a7 7 0 0 0-7 7v1"/></svg>',
});
const rxIcon = (k) => { const s = document.createElement("span"); s.className = "rxi"; s.innerHTML = RX[k].svg; return s; };

function rxSet(cid, m, r) {
  m.re = m.re || {}; const on = m.re[S.me.id] !== r;
  if (on) m.re[S.me.id] = r; else delete m.re[S.me.id];
  persist.msgs(cid); refreshUI();
  buildEnv(cid, { k: "react", id: m.id, r, on }, false).then((env) => queue(env, cid, false)).catch(() => {});
}
function rxApply(cid, from, p) {
  if (typeof p.id !== "string" || p.id.length > 64 || !RX[p.r]) return;
  const m = getMsgs(cid).find((x) => x.id === p.id); if (!m) return;
  m.re = m.re || {}; if (p.on === false) delete m.re[from]; else m.re[from] = p.r;
  persist.msgs(cid); refreshUI();
}
function rxChips(m) {
  const re = m.re || {}, ks = Object.keys(re).filter((u) => RX[re[u]]); if (!ks.length) return null;
  const by = {}; ks.forEach((u) => (by[re[u]] = (by[re[u]] || 0) + 1));
  const box = h("div", { class: "rxrow" });
  Object.keys(by).forEach((r) => box.append(h("button", { class: "rxchip" + (re[S.me.id] === r ? " mine" : ""), type: "button", "aria-label": RX[r].n, onclick: (e) => { e.stopPropagation(); rxWho(m); } }, rxIcon(r), by[r] > 1 ? h("small", null, by[r]) : null)));
  return box;
}
function rxWho(m) {
  const re = m.re || {};
  sheet(Object.keys(re).filter((u) => RX[re[u]]).map((u) => ({ label: (u === S.me.id ? "Tú" : fullName(S.contacts[u]) || "Alguien") + " · " + RX[re[u]].n, fn: () => {} })));
}

function fwdPick(m) {
  const rows = Object.values(S.chats).filter((c) => c.last).sort((a, b) => b.ts - a.ts).slice(0, 40);
  if (!rows.length) { toast("No hay chats a donde reenviar."); return; }
  sheet(rows.map((c) => ({ label: chatEntity(c.id).title, fn: () => {
    const p = {}; Object.keys(m).forEach((k) => { if (!["id", "mine", "from", "ts", "to", "rc", "st", "re", "rp", "tmp", "opened", "pop"].includes(k)) p[k] = m[k]; });
    sendMessage(c.id, p).then(() => toast("Reenviado")).catch(() => toast("No se pudo reenviar."));
  } })));
}
function pinMsg(cid, m) {
  const ch = S.chats[cid]; if (!ch) return; if (ch.pinMsg && ch.pinMsg.id === m.id) delete ch.pinMsg; else ch.pinMsg = { id: m.id };
  persist.chats(); refreshUI();
}
function pinBar(cid) {
  const ch = S.chats[cid], pm = ch && ch.pinMsg; if (!pm) return null;
  const m = getMsgs(cid).find((x) => x.id === pm.id); if (!m) { delete ch.pinMsg; persist.chats(); return null; }
  return h("div", { class: "pinbar", onclick: () => { const t = S.ui.msgs && S.ui.msgs.querySelector('[data-id="' + CSS.escape(m.id) + '"]'); if (t) { t.scrollIntoView({ block: "center", behavior: "smooth" }); t.classList.remove("hl"); void t.offsetWidth; t.classList.add("hl"); } } },
    ico("pin"), h("span", null, previewOf(m)), h("button", { class: "ib sm", type: "button", "aria-label": "Quitar fijado", onclick: (e) => { e.stopPropagation(); pinMsg(cid, m); } }, ico("close")));
}

function msgMenu(m, cid, bb) {
  if (m.k === "sys" || m.k === "call") return;
  const r = bb ? bb.getBoundingClientRect() : { left: 20, top: innerHeight / 2, width: 200, height: 40 };
  const ch = S.chats[cid], pinned = !!(ch && ch.pinMsg && ch.pinMsg.id === m.id);
  const canCopy = (m.k === "text" && !m.tmp && m.text) || m.k === "loc", canFwd = !m.tmp && ["text", "img", "file", "voice", "video", "loc", "sticker"].includes(m.k);
  const close = () => closeOverlay();
  const act = (ic, label, fn, danger) => h("button", { class: "mact" + (danger ? " danger" : ""), type: "button", "aria-label": label, title: label, onclick: () => { close(); setTimeout(fn, 60); } }, ico(ic));
  const top = h("div", { class: "mtop" }, act("trash", "Borrar", () => sheet([{ label: "Borrar para mí", danger: true, confirm: true, fn: () => delLocal(cid, [m.id]) }].concat(m.mine ? [{ label: "Borrar para todos", danger: true, confirm: true, fn: () => delAll(cid, m.id) }] : [])), true),
    canCopy ? act("copy", "Copiar", () => copyText(m.k === "loc" ? m.lat + ", " + m.lon : m.text)) : null,
    m.k === "sticker" && !m.tmp ? act("sticker", "Guardar sticker", () => stkSaveFrom(m)) : null,
    m.tmp ? null : act("pin", pinned ? "Quitar fijado" : "Fijar", () => pinMsg(cid, m)));
  const bottom = h("div", { class: "mbot" }, act("reply", "Responder", () => setReply(m, cid)), canFwd ? act("fwd", "Reenviar", () => fwdPick(m)) : null);
  const mine = (m.re || {})[S.me.id];
  const bar = h("div", { class: "rxbar" }, Object.keys(RX).map((k, i) => h("button", { class: "rxpick" + (mine === k ? " on" : ""), type: "button", "aria-label": RX[k].n, title: RX[k].n, style: "animation-delay:" + (0.05 + i * 0.045) + "s", onclick: () => { close(); rxSet(cid, m, k); } }, rxIcon(k))));
  const ghost = bb ? bb.cloneNode(true) : h("div");
  ghost.classList.remove("pop"); ghost.classList.add("mghost"); ghost.style.cssText = "left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;max-height:" + Math.min(r.height, innerHeight * 0.5) + "px";
  const ov = h("div", { class: "mmenu", onclick: (e) => { if (e.target === ov || e.target === ghost) close(); } }, top, ghost, bar, bottom);
  const place = () => {
    const bh = 54, gh = ghost.getBoundingClientRect().height, topLimit = 84 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sat")) || 0), botLimit = innerHeight - 96;
    let y = r.top; if (y + gh > botLimit) y = botLimit - gh; if (y - bh - 10 < topLimit) y = topLimit + bh + 10; ghost.style.top = y + "px";
    bar.style.top = y - bh - 8 + "px"; bar.style.left = Math.max(10, Math.min(innerWidth - bar.offsetWidth - 10, m.mine ? r.left + r.width - bar.offsetWidth : r.left)) + "px";
  };
  openOverlay(ov); place();
}
