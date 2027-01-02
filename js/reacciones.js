/* Menu de mensajes (mantener presionado): reacciones arriba del mensaje, acciones en barras arriba y abajo. */
const RX_ST = 'style="fill:%F;stroke:none"';
const rxs = (f, body) => '<svg viewBox="0 0 24 24">' + body.replace(/%F/g, f) + "</svg>";
const HEART = "M12 21s-7.5-4.6-9.5-9.2C1 8 3.2 4.5 6.7 4.5c2 0 3.5 1 5.3 3 1.8-2 3.3-3 5.3-3 3.5 0 5.7 3.5 4.2 7.3C19.5 16.4 12 21 12 21z";
const THUMB = "M2 21h4V9H2v12zm20-11c0-1.1-.9-2-2-2h-6.3l1-4.6.03-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6C6.2 7.9 6 8.4 6 9v10c0 1.1.9 2 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7c.1-.2.2-.5.2-.8v-2z";
/* reacciones con el emoji del propio telefono: se abren al instante y no gastan datos */
const RX = {
  like: { n: "Me gusta", e: "\u{1F44D}", cp: "1f44d" },
  dislike: { n: "No me gusta", e: "\u{1F44E}", cp: "1f44e" },
  love: { n: "Me encanta", e: "\u2764\uFE0F", cp: "2764_fe0f" },
  haha: { n: "Me hace reír", e: "\u{1F602}", cp: "1f602" },
  cry: { n: "Me entristece", e: "\u{1F622}", cp: "1f622" },
  angry: { n: "Me enoja", e: "\u{1F621}", cp: "1f621" },
  broken: { n: "Corazón roto", e: "\u{1F494}", cp: "1f494" },
};
/* emoji del telefono al instante; la version animada de Noto se baja una sola vez en segundo plano y queda guardada, asi el selector abre sin esperar */
const RXA = {}, rxUrl = (k) => "https://fonts.gstatic.com/s/e/notoemoji/latest/" + RX[k].cp + "/512.webp";
function rxPreload() {
  try { if ((navigator.connection && navigator.connection.saveData) || localStorage.getItem("zp-rxa") === "off") return; } catch (e) {}
  Object.keys(RX).forEach((k, i) => setTimeout(() => { const im = new Image(); im.decoding = "async"; im.onload = () => { RXA[k] = true; }; im.src = rxUrl(k); }, i * 1500));
}
addEventListener("load", () => setTimeout(rxPreload, 7000));
const rxIcon = (k, anim) => {
  const x = RX[k], sp = document.createElement("span"); sp.className = "rxi txt"; sp.textContent = x.e;
  if (anim && RXA[k]) { const im = new Image(); im.className = "rxi"; im.alt = x.n; im.decoding = "async"; im.onerror = () => sp.replaceChildren(x.e); im.src = rxUrl(k); sp.className = "rxi"; sp.replaceChildren(im); }
  return sp;
};
Object.assign(ICON, {
  redo: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  reply: '<svg viewBox="0 0 24 24"><path d="M10 6L4 12l6 6M4 12h10a6 6 0 0 1 6 6v1"/></svg>',
  fwd: '<svg viewBox="0 0 24 24"><path d="M14 6l6 6-6 6M20 12H10a6 6 0 0 0-6 6v1"/></svg>',
});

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
  if (m.k === "sys" || m.k === "call" || m.k === "relq") return;
  const r = bb ? bb.getBoundingClientRect() : { left: 20, top: innerHeight / 2, width: 200, height: 40 };
  const ch = S.chats[cid], pinned = !!(ch && ch.pinMsg && ch.pinMsg.id === m.id);
  const canCopy = (m.k === "text" && !m.tmp && m.text) || m.k === "loc", canFwd = !m.tmp && ["text", "img", "file", "voice", "video", "loc", "sticker"].includes(m.k);
  const close = () => closeOverlay();
  const act = (ic, label, fn, danger) => h("button", { class: "mact" + (danger ? " danger" : ""), type: "button", "aria-label": label, title: label, onclick: () => { close(); setTimeout(fn, 60); } }, ico(ic));
  const top = h("div", { class: "mtop" }, act("trash", "Borrar", () => sheet([{ label: "Borrar para mí", danger: true, confirm: true, fn: () => delLocal(cid, [m.id]) }].concat(m.mine ? [{ label: "Borrar para todos", danger: true, confirm: true, fn: () => delAll(cid, m.id) }] : [])), true),
    canCopy ? act("copy", "Copiar", () => copyText(m.k === "loc" ? m.lat + ", " + m.lon : m.text)) : null,
    m.k === "sticker" && !m.tmp ? act("sticker", "Guardar sticker", () => stkSaveFrom(m)) : null,
    m.tmp ? null : act("pin", pinned ? "Quitar fijado" : "Fijar", () => pinMsg(cid, m)));
  const stuck = m.mine && !m.tmp && (m.st === "fail" || (m.st === "wait" && Date.now() - m.ts > 120000 && !S.outbox.some((x) => x.mid === m.id)));
  if (stuck) toast(whyText(m));
  const bottom = h("div", { class: "mbot" }, stuck ? act("redo", "Enviar de nuevo", () => resendFailed(cid, m)) : null, act("reply", "Responder", () => setReply(m, cid)), canFwd ? act("fwd", "Reenviar", async () => { if (m.ref && !m.data && !(await cmFetch(m, cid))) return toast("Primero descarga el archivo."); fwdPick(m); }) : null);
  const mine = (m.re || {})[S.me.id];
  const bar = h("div", { class: "rxbar" }, Object.keys(RX).map((k, i) => h("button", { class: "rxpick" + (mine === k ? " on" : ""), type: "button", "aria-label": RX[k].n, title: RX[k].n, style: "animation-delay:" + (0.05 + i * 0.045) + "s", onclick: () => { close(); rxSet(cid, m, k); } }, rxIcon(k, true))));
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

/* mensaje que se quedo en el reloj o fallo: se vuelve a mandar como nuevo y se quita el viejo */
/* reintento automatico: un mensaje reciente que quedo en rojo se vuelve a mandar solo (hasta 3 veces); los viejos quedan en rojo para decidir a mano */
const whyText = (m) => ({ bad: "El servidor rechazó este mensaje.", ttl: "No llegó al servidor a tiempo.", exp: "El servidor lo descartó sin entregarlo." })[m.why] || "Se perdió antes de salir de tu teléfono.";
let arBusy = false;
async function autoRetry() {
  if (arBusy || !S.me || !S.hubOk) return; arBusy = true;
  try {
    for (const cid of Object.keys(S.chats)) for (const m of getMsgs(cid).slice()) {
      if (!m.mine || m.tmp || (m.ar || 0) >= 3 || Date.now() - m.ts > 1800000 || ["sys", "call", "relq", "lv"].includes(m.k)) continue;
      const stuck = m.st === "fail" || (m.st === "wait" && Date.now() - m.ts > 120000 && !S.outbox.some((x) => x.mid === m.id));
      if (!stuck) continue;
      m.ar = (m.ar || 0) + 1; await resendFailed(cid, m, true);
    }
  } catch (e) {} arBusy = false;
}
async function resendFailed(cid, m, quiet) {
  const p = Object.assign({}, m); ["id", "mine", "from", "ts", "to", "rc", "st", "rp", "re"].forEach((k) => delete p[k]);
  msgsCache[cid] = getMsgs(cid).filter((x) => x.id !== m.id); persist.msgs(cid); S.outbox = S.outbox.filter((x) => x.mid !== m.id); persist.outbox();
  await sendMessage(cid, p); if (!quiet) toast("Enviando de nuevo.");
}
