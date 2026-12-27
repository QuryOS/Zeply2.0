/* ===== servidor de identidad: asigna el numero y guarda nombre, clave de seguridad y (mas adelante) el correo. No ve mensajes. ===== */
let cfg = { token: "" };
let users = {};              // id -> { id, name, surname, avatar, number, pubEnc, pubSig, mail, at, banned }
let peer = null, closing = false, retry = 0, wake = null; const links = new Set();
const peerId = () => "cuch-i-" + slug(CONFIG.SALA);
const saveUsers = () => KV.set("idusers", users), saveCfg = () => KV.set("idcfg", cfg);
const showErr = (m) => { const e = $("err"); e.textContent = m; e.hidden = false; setTimeout(() => (e.hidden = true), 7000); };
const card = (u) => ({ id: u.id, name: u.name, surname: u.surname, number: u.number, avatar: u.avatar, pubEnc: u.pubEnc, pubSig: u.pubSig });
const rnd3 = () => String(100 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900));
const numUsed = (n) => Object.values(users).some((u) => u.number === n);
const newNumber = () => { for (;;) { const n = "+99 " + rnd3() + " " + rnd3() + " " + rnd3(); if (!numUsed(n)) return n; } };
const okNumber = (n) => typeof n === "string" && /^\+99 \d{3} \d{3} \d{3}$/.test(n) && !numUsed(n);
const validPub = (s) => { try { return typeof s === "string" && s.length < 200 && fromB64(s).length === 65; } catch (e) { return false; } };
const okAvatar = (a) => typeof a === "string" && a.length < 20000 && (a === "" || a.startsWith("data:image/"));
const send = (c, o) => { try { c.send(o); } catch (e) {} };

function setPill(on, text) { $("pill").className = "pill " + (on ? "on" : "off"); $("pill-t").textContent = text; $("open").hidden = on === true; $("close").hidden = on !== true; }
async function keepAwake() { try { if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); } catch (e) {} }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && peer && !closing) keepAwake(); });
function openServer() {
  if (typeof Peer === "undefined") return showErr("No cargó la conexión directa. Revisa tu internet.");
  closing = false; retry = 0; setPill(false, "Abriendo…"); $("open").hidden = true; startPeer(); keepAwake();
}
function closeServer() { closing = true; try { peer && peer.destroy(); } catch (e) {} peer = null; try { wake && wake.release(); } catch (e) {} links.clear(); setPill(false, "Cerrado"); render(); }
function startPeer() {
  try { peer && peer.destroy(); } catch (e) {}
  peer = new Peer(peerId());
  peer.on("open", () => { retry = 0; setPill(true, "Abierto"); render(); });
  peer.on("connection", onConn);
  peer.on("disconnected", () => { if (!closing) { setPill(false, "Reconectando…"); setTimeout(() => { try { peer.reconnect(); } catch (e) {} }, 2000); } });
  peer.on("error", (e) => {
    if (closing) return;
    if (e.type === "unavailable-id") { if (retry++ < 6) { setPill(false, "Esperando que se libere el código…"); setTimeout(startPeer, 5000); } else { setPill(false, "Cerrado"); showErr("Ya hay otro servidor de identidad abierto. Ciérralo y vuelve a intentar."); } }
    else if (["network", "server-error", "socket-error", "socket-closed"].includes(e.type)) { setPill(false, "Sin conexión, reintentando…"); setTimeout(startPeer, 4000); }
  });
}
function onConn(conn) {
  conn._ok = false; conn._n = 0; conn._w = Date.now();
  conn.on("data", (d) => { try { handle(conn, d); } catch (e) { console.error(e); } });
  conn.on("close", () => { links.delete(conn); render(); }); conn.on("error", () => {});
}
async function handle(conn, d) {
  if (!d || typeof d.t !== "string") return; const now = Date.now();
  if (now - conn._w > 10000) { conn._w = now; conn._n = 0; } if (++conn._n > 400) return;
  if (d.t === "hello") { if (cfg.token && d.token === cfg.token) { conn._ok = true; links.add(conn); send(conn, { t: "hi", n: Object.keys(users).length }); render(); } else send(conn, { t: "no" }); return; }
  if (!conn._ok) return; const rq = d.rid;
  if (d.t === "reg") {
    const u = d.u || {}, name = clean(u.name, 30), surname = clean(u.surname, 30);
    if (!name || !surname || !validPub(u.pubEnc) || !validPub(u.pubSig)) return send(conn, { t: "r", rid: rq, ok: 0 });
    const id = await idFromPubSig(u.pubSig);
    if (!users[id]) { users[id] = { id, name, surname, avatar: okAvatar(u.avatar) ? u.avatar : "", number: okNumber(u.number) ? u.number : newNumber(), pubEnc: u.pubEnc, pubSig: u.pubSig, mail: "", at: now }; saveUsers(); render(); }
    return send(conn, { t: "r", rid: rq, ok: 1, user: card(users[id]) });
  }
  if (d.t === "upd") {
    const u = users[d.id]; if (!u) return send(conn, { t: "r", rid: rq, ok: 0 });
    u.name = clean(d.name, 30) || u.name; u.surname = clean(d.surname, 30) || u.surname; if (okAvatar(d.avatar)) u.avatar = d.avatar; saveUsers(); render(); return send(conn, { t: "r", rid: rq, ok: 1 });
  }
  if (d.t === "get") { const ids = Array.isArray(d.ids) ? d.ids.slice(0, 50) : []; return send(conn, { t: "r", rid: rq, list: ids.map((i) => users[i]).filter((u) => u && !u.banned).map(card) }); }
  if (d.t === "search") {
    const q = norm(String(d.q || "")), digits = q.replace(/\D/g, ""); let list = [];
    if (q.length >= 2) { const isNum = /^[+\d\s-]+$/.test(q) && digits.length >= 4;
      list = Object.values(users).filter((u) => u.id !== d.exclude && !u.banned && (isNum ? u.number.replace(/\D/g, "").includes(digits.replace(/^99/, "")) || u.number.replace(/\D/g, "") === digits : q.split(" ").every((w) => norm(u.name + " " + u.surname).includes(w)))).slice(0, 20).map(card); }
    return send(conn, { t: "r", rid: rq, list });
  }
  if (d.t === "ban") { const u = users[d.id]; if (u) { u.banned = !!d.on; saveUsers(); render(); } return send(conn, { t: "r", rid: rq, ok: 1 }); }
  if (d.t === "import") {
    let add = 0; for (const u of Array.isArray(d.list) ? d.list.slice(0, 100) : []) {
      if (!u || users[u.id] || !validPub(u.pubEnc) || !validPub(u.pubSig) || (await idFromPubSig(u.pubSig)) !== u.id) continue;
      const name = clean(u.name, 30), surname = clean(u.surname, 30); if (!name || !surname) continue;
      users[u.id] = { id: u.id, name, surname, avatar: okAvatar(u.avatar) ? u.avatar : "", number: okNumber(u.number) ? u.number : newNumber(), pubEnc: u.pubEnc, pubSig: u.pubSig, mail: "", at: +u.at || Date.now(), banned: !!u.banned }; add++;
    }
    if (add) { saveUsers(); render(); } return send(conn, { t: "r", rid: rq, ok: 1, added: add, total: Object.keys(users).length });
  }
}

/* ---------- pantalla ---------- */
function render() {
  const l = Object.values(users).sort((a, b) => (b.at || 0) - (a.at || 0)), q = norm($("find").value || "");
  $("st-users").textContent = l.length; $("st-links").textContent = links.size;
  const sh = l.filter((u) => !q || norm(u.name + " " + u.surname + " " + u.number).includes(q)).slice(0, 80);
  $("users").replaceChildren(...sh.map((u) => h("div", { class: "kv" }, h("span", { style: "min-width:0" }, h("b", null, u.name + " " + u.surname), h("span", { class: "hint" }, " " + u.number + (u.banned ? " · bloqueado" : ""))), h("button", { class: "btn ghost", type: "button", style: "padding:6px 12px", onclick: () => { u.banned = !u.banned; saveUsers(); render(); } }, u.banned ? "Desbloquear" : "Bloquear"))));
  $("users-empty").hidden = l.length > 0; $("token").textContent = cfg.token || "";
}
$("open").onclick = openServer; $("close").onclick = closeServer; $("find").oninput = render;
$("copy").onclick = async () => { try { await navigator.clipboard.writeText(cfg.token); $("copy").textContent = "Copiado"; setTimeout(() => ($("copy").textContent = "Copiar clave"), 1500); } catch (e) {} };
$("regen").onclick = () => { if ($("regen").dataset.s) { cfg.token = rid() + rid() + rid(); saveCfg(); links.forEach((c) => { try { c.close(); } catch (e) {} }); links.clear(); delete $("regen").dataset.s; $("regen").textContent = "Cambiar clave"; render(); return; } $("regen").dataset.s = "1"; $("regen").textContent = "Toca otra vez: los servidores conectados tendrán que poner la nueva"; setTimeout(() => { delete $("regen").dataset.s; $("regen").textContent = "Cambiar clave"; }, 4000); };
(async () => {
  await KV.open("zeply-identidad"); users = (await KV.get("idusers")) || {}; cfg = Object.assign(cfg, (await KV.get("idcfg")) || {});
  if (!cfg.token) { cfg.token = rid() + rid() + rid(); saveCfg(); }
  setPill(false, "Cerrado"); render(); if (!KV.ok()) showErr("Este navegador no deja guardar datos. No cierres ni recargues la página.");
  for (let i = 0; i < 40 && typeof Peer === "undefined"; i++) await new Promise((r) => setTimeout(r, 500));
  if (!peer && !closing) openServer();
})();
