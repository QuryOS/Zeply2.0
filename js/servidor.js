/* ===== servidor: relevo + buzón temporal + directorio. Solo ve datos cifrados. ===== */
const BUILD = "28dic-c"; /* version del servidor: aparece en el titulo */
const ROLE = window.ZP_ROLE === "files" ? "files" : "hub"; /* "files": servidor de archivos (musica, videos, Muro, estados) */
let cfg = { fs: { on: false, code: "" }, mhk: "", code: "cuchicheo", ttlH: 48, maxMsgs: 300, maxBytes: 25000000, maxMediaMB: 1500, push: { url: "", token: "", key: "" } };
const lastPing = {};
let users = {};              // id -> { id, name, surname, avatar, number, pubEnc, pubSig, at, banned }
const mail = {};             // id -> [{ env, at, size }]
const online = {};           // id -> conexión
let peer = null, closing = false, retry = 0, wake = null;
const hubId = () => (ROLE === "files" ? "cuch-f-" : "cuch-h-") + cfg.code;
const saveUsers = () => (ROLE === "files" ? 0 : KV.set("users", users));
const timers = {};
function saveMail(id) { clearTimeout(timers[id]); timers[id] = setTimeout(() => KV.set("mail:" + id, mail[id] || []), 700); }
const saveCfg = () => KV.set("cfg", cfg);
function showErr(m) { const e = $("err"); e.textContent = m; e.hidden = false; setTimeout(() => (e.hidden = true), 7000); }
const card = (u) => ({ id: u.id, name: u.name, surname: u.surname, number: u.number, avatar: u.avatar, pubEnc: u.pubEnc, pubSig: u.pubSig });
const rnd3 = () => String(100 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900));
function newNumber() { for (;;) { const n = "+99 " + rnd3() + " " + rnd3() + " " + rnd3(); if (!Object.values(users).some((u) => u.number === n)) return n; } }
const okNumber = (n) => typeof n === "string" && /^\+99 \d{3} \d{3} \d{3}$/.test(n) && !Object.values(users).some((u) => u.number === n);
const validPub = (s) => { try { return typeof s === "string" && s.length < 200 && fromB64(s).length === 65; } catch (e) { return false; } };

/* ---------- servidor de identidad (opcional): asigna numeros y guarda nombre y claves ---------- */
let idConn = null, idRetry = 0; const idWait = {};
const idCfg = () => (cfg.id = cfg.id || { on: false, token: "", imported: false });
const idOn = () => !!(idCfg().on && idConn && idConn.open && idConn._hi);
function idSt(t) { const e = $("id-st"); if (e) e.textContent = t; }
function idConnect() {
  if (!idCfg().on || !peer || closing || !cfg.id.token) return; try { idConn && idConn.close(); } catch (e) {}
  const c = peer.connect("cuch-i-" + slug(CONFIG.SALA), { reliable: true }); idConn = c; idSt("Conectando…");
  c.on("open", () => { try { c.send({ t: "hello", token: cfg.id.token }); } catch (e) {} });
  c.on("data", (d) => {
    if (!d) return; if (d.t === "hi") { c._hi = true; idRetry = 0; idSt("Conectado · " + d.n + " cuentas en identidad"); if (!cfg.id.imported) idImport(); }
    else if (d.t === "no") { idSt("La clave no coincide. Revísala."); cfg.id.on = false; saveCfg(); try { c.close(); } catch (e) {} }
    else if (d.t === "r" && idWait[d.rid]) { idWait[d.rid](d); delete idWait[d.rid]; }
  });
  c.on("close", () => { if (idConn === c) { idConn = null; if (cfg.id.on && !closing) { idSt("Sin conexión con identidad, reintentando…"); setTimeout(idConnect, Math.min(30000, 3000 * ++idRetry)); } } });
  c.on("error", () => {});
}
function idReq(o) { return new Promise((res) => { if (!idOn()) return res(null); const q = rid(); idWait[q] = res; setTimeout(() => { if (idWait[q]) { delete idWait[q]; res(null); } }, 7000); try { idConn.send(Object.assign({ rid: q }, o)); } catch (e) { delete idWait[q]; res(null); } }); }
async function idImport() {
  const all = Object.values(users); let added = 0, ok = true;
  for (let i = 0; i < all.length; i += 40) { const r = await idReq({ t: "import", list: all.slice(i, i + 40).map((u) => Object.assign(card(u), { at: u.at, banned: !!u.banned })) }); if (!r) { ok = false; break; } added += r.added || 0; idSt("Pasando cuentas… " + Math.min(all.length, i + 40) + "/" + all.length); }
  if (ok) { cfg.id.imported = true; saveCfg(); idSt("Conectado · se pasaron " + all.length + " cuentas (" + added + " nuevas en identidad)"); } else idSt("No se pudieron pasar las cuentas. Usa «Reenviar cuentas».");
}

/* ---------- sala ---------- */
let isOpen = false;
function setPill(on, text) { isOpen = on === true; paintRack(); $("pill").className = "pill " + (on ? "on" : "off"); $("pill-t").textContent = text; $("open").hidden = on === true; $("close").hidden = on !== true; }
async function keepAwake() { try { if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); } catch (e) {} }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && peer && !closing) keepAwake(); });
function openServer() {
  if (frozenHub) return;
  const code = slug(CONFIG.SALA);
  if (!code) { showErr("Escribe un código para la sala."); return; }
  if (typeof Peer === "undefined") { showErr("No cargó la conexión directa. Revisa tu internet."); return; }
  cfg.code = code; saveCfg(); closing = false; retry = 0; setPill(false, "Abriendo…"); $("open").hidden = true; startPeer(); keepAwake();
}
function startPeer() {
  try { peer && peer.destroy(); } catch (e) {}
  peer = new Peer(hubId());
  peer.on("open", () => { retry = 0; setPill(true, "Abierto"); showShare(); if (ROLE !== "files") idConnect(); });
  peer.on("connection", onConn);
  peer.on("disconnected", () => { if (!closing) { setPill(false, "Reconectando…"); $("open").hidden = true; setTimeout(() => { try { peer.reconnect(); } catch (e) {} }, 2000); } });
  peer.on("error", (e) => {
    if (closing) return;
    if (e.type === "unavailable-id") {
      if (retry++ < 6) { setPill(false, "Esperando que se libere el código…"); $("open").hidden = true; setTimeout(startPeer, 5000); }
      else { setPill(false, "Cerrado"); showErr("Ya hay otro servidor abierto con esta sala. Ciérralo y vuelve a intentar."); }
    } else if (["network", "server-error", "socket-error", "socket-closed"].includes(e.type)) { setPill(false, "Sin conexión, reintentando…"); $("open").hidden = true; setTimeout(startPeer, 4000); }
  });
}
function freezeApp() { frozenHub = true; closeServer(); setTimeout(() => location.reload(), 180000); }
let frozenHub = false;
function closeServer() { closing = true; try { idConn && idConn.close(); } catch (e) {} idConn = null; try { peer && peer.destroy(); } catch (e) {} peer = null; try { wake && wake.release(); } catch (e) {} Object.keys(online).forEach((k) => delete online[k]); setPill(false, "Cerrado"); $("share").hidden = true; render(); }
function showShare() {
  if (ROLE === "files") return;
  const url = new URL("index.html", location.href).href;
  $("link").textContent = url; $("qr").textContent = ""; $("qr").appendChild(qrCanvas(url, 220)); $("share").hidden = false;
}
/* ---------- bloqueo de pantalla (ignora toques; se desbloquea manteniendo el candado) ---------- */
let lockT = null, lockSt = null;
function lockInfo() { const n = Object.keys(online).length; $("lock-s").textContent = (isOpen ? "Servidor activo" : "Servidor sin conexión") + " · " + n + " conectados"; $("lock").dataset.s = isOpen ? "on" : "off"; }
async function lockOn() {
  $("lock-ico").textContent = ""; $("lock-ico").append(ico("lock")); $("lock").hidden = false; lockInfo();
  clearInterval(lockSt); lockSt = setInterval(lockInfo, 2000);
  keepAwake(); try { if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); } catch (e) {}
}
function lockOff() { clearInterval(lockSt); $("lock").hidden = true; $("lock-btn").classList.remove("hold"); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} }
$("lock-on").onclick = lockOn;
const lb = $("lock-btn");
lb.addEventListener("pointerdown", (e) => { e.preventDefault(); lb.classList.add("hold"); clearTimeout(lockT); lockT = setTimeout(lockOff, 2000); });
["pointerup", "pointerleave", "pointercancel"].forEach((ev) => lb.addEventListener(ev, () => { lb.classList.remove("hold"); clearTimeout(lockT); }));
$("lock").addEventListener("contextmenu", (e) => e.preventDefault());
$("open").onclick = openServer; $("close").onclick = closeServer;
$("copy").onclick = async () => { try { await navigator.clipboard.writeText($("link").textContent); $("copy").textContent = "Copiado"; setTimeout(() => ($("copy").textContent = "Copiar enlace"), 1500); } catch (e) {} };

/* ---------- conexiones ---------- */
function onConn(conn) {
  conn._m = { id: null, authed: false, nonce: null, win: Date.now(), n: 0 };
  conn.on("open", () => { try { conn.send({ t: "info", ttlH: cfg.ttlH, vapid: pushKey() }); } catch (e) {} });
  conn.on("data", (d) => { try { handle(conn, d); } catch (e) { console.error(e); } });
  conn.on("close", () => { if (conn._m.id && online[conn._m.id] === conn) { delete online[conn._m.id]; if (users[conn._m.id]) { users[conn._m.id].seen = Date.now(); saveUsers(); } } render(); });
  conn.on("error", () => {});
}
/* identidad del servidor: firma el reto de cada telefono, asi nadie puede hacerse pasar por el servidor cuando esta cerrado */
let HK = null;
async function hubKey() {
  if (HK) return HK;
  if (!cfg.hk) { const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]); cfg.hk = { pub: toB64(await crypto.subtle.exportKey("raw", kp.publicKey)), priv: await crypto.subtle.exportKey("jwk", kp.privateKey) }; saveCfg(); }
  HK = { pub: cfg.hk.pub, priv: await crypto.subtle.importKey("jwk", cfg.hk.priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]) }; return HK;
}
const hubSeal = async (cn, tag) => { const k = await hubKey(); return { hk: k.pub, hs: typeof cn === "string" && cn.length >= 8 && cn.length <= 64 ? await signText(k.priv, "hub|" + cn + "|" + tag) : "" }; };
const pushKey = () => (cfg.push && cfg.push.url && cfg.push.key) || "";
/* envio con cola: los mensajes pesados no se apilan en el canal, asi las confirmaciones y los textos chicos no esperan detras de fotos o reenvios */
const busyConn = (c) => { try { return ((c.dataChannel && c.dataChannel.bufferedAmount) || 0) > 192000 || (c.bufferSize || 0) > 6; } catch (e) { return false; } };
function qDrain(conn) {
  const q = conn._q; if (!q) return; conn._qt = 0;
  while (q.length && !busyConn(conn)) { const it = q.shift(); try { conn.send(it); } catch (e) {} }
  if (q.length) conn._qt = setTimeout(() => qDrain(conn), 120);
}
const send = (conn, o) => {
  try {
    if (o && o.t === "msg" && o.env && o.env.ct && o.env.ct.length > 20000) { const q = (conn._q = conn._q || []); if (!q.some((x) => x.env.id === o.env.id)) q.push(o); if (!conn._qt) qDrain(conn); return; }
    conn.send(o);
  } catch (e) {}
};
const qLen = (c) => (c._q ? c._q.length : 0);
/* reentrega: si un paquete se pierde con la conexion abierta, el mensaje sigue en el buzon y se vuelve a enviar solo (hasta que el telefono confirme) */
let regLog = [];
const RS = Object.assign({ first: 20000, tick: 10000, max: 6, batch: 25 }, window.__RESEND || {});
function flushMail(uid, conn) { const t = Date.now(); (mail[uid] || []).slice().sort((a, b) => a.size - b.size).forEach((it) => { it.ls = t; it.rn = 0; send(conn, { t: "msg", env: it.env }); }); }
function resendSweep() {
  const t = Date.now();
  for (const uid in online) {
    const c = online[uid], box = mail[uid]; if (!c || !box || !box.length || qLen(c) > 2 || busyConn(c)) continue; let n = 0;
    for (const it of box) {
      if (n >= RS.batch) break; const k = it.rn || 0; if (k >= RS.max || t - (it.ls || it.at) < RS.first * (k + 1)) continue;
      it.ls = t; it.rn = k + 1; n++; send(c, { t: "msg", env: it.env });
    }
  }
}
setInterval(resendSweep, RS.tick);
function authed(conn, u) { conn._m.id = u.id; conn._m.authed = true; const old = online[u.id]; if (old && old !== conn) { try { old.close(); } catch (e) {} } online[u.id] = conn; pulse(); send(conn, { t: "authok", number: u.number, ttlH: cfg.ttlH, vapid: pushKey(), fs: cfg.fs && cfg.fs.on ? cfg.fs.code : "" }); flushMail(u.id, conn); render(); }
/* ---------- servidor de archivos ---------- */
const FS_OPS = ["fput", "fget", "fdel", "mclips", "mlist", "blist", "bput", "bpub", "bget", "mput", "mdel", "mfeed", "mlike", "mview", "mstat", "clist", "cput", "cdel", "mget", "accdel", "ping"];
async function fsGate(conn, d, m) {
  if (!d || typeof d.t !== "string") return false;
  if (d.t === "ping") { send(conn, { t: "pong" }); return false; }
  if (d.t === "login") {
    const tk = d.tk || {};
    if (!cfg.mhk) { send(conn, { t: "err", code: "nokey" }); return false; }
    const adm = tk.id === "hub:admin";
    if (typeof tk.id !== "string" || tk.id.length > 40 || !(tk.e > Date.now()) || !(await verifySig(cfg.mhk, "ft|" + tk.id + "|" + tk.e, tk.s))) { send(conn, { t: "err", code: "auth" }); return false; }
    m.authed = true; m.id = tk.id; m.adm = adm;
    if (!adm) { users[tk.id] = Object.assign(users[tk.id] || {}, { id: tk.id, name: clean(tk.name, 30), surname: clean(tk.surname, 30) }); const old = online[tk.id]; if (old && old !== conn) { try { old.close(); } catch (e) {} } online[tk.id] = conn; render(); }
    send(conn, { t: "authok" }); return false;
  }
  if (!m.authed) return false;
  if (d.t === "imp") { if (m.adm) fsImport(conn, d); return false; }
  if (m.adm) return false;
  return FS_OPS.includes(d.t);
}
const IMP_PRE = ["blob:", "med:", "cm:"];
async function fsImport(conn, d) {
  let ok = 1;
  try {
    if (d.k === "kv" && typeof d.key === "string" && IMP_PRE.some((p) => d.key.startsWith(p)) && d.key.length < 160) await KV.set(d.key, d.v);
    else if (d.k === "meta" && Array.isArray(d.items)) { for (const it of d.items) { if (!it || typeof it.id !== "string" || typeof it.uid !== "string") continue; const i = medMeta.findIndex((y) => y.uid === it.uid && y.id === it.id); if (i >= 0) medMeta[i] = it; else medMeta.push(it); } await KV.set("medmeta", medMeta); paintMed(); }
    else ok = 0;
  } catch (e) { ok = 0; }
  send(conn, { t: "imp", rid: d.rid, list: [ok] });
}
let fsMoving = false;
function fsSt(t) { const e = $("fs-st"); if (e) e.textContent = t; }
async function fsMove() {
  if (ROLE === "files" || fsMoving) return; const code = slug($("fs-code").value || ""); if (!code) return fsSt("Escribe el código del servidor de archivos.");
  if (!peer || !isOpen) return fsSt("Abre primero este servidor.");
  fsMoving = true; fsSt("Conectando con el servidor de archivos…");
  try {
    const k = await hubKey(), c = peer.connect("cuch-f-" + code, { reliable: true }), reqs = {}; let ready = false;
    await new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error("No se pudo conectar. ¿Está abierto archivos.html y pegaste la clave?")), 15000);
      c.on("open", async () => { const e = Date.now() + 600000; c.send({ t: "login", tk: { id: "hub:admin", e, s: await signText(k.priv, "ft|hub:admin|" + e) } }); });
      c.on("data", (d) => { if (d && d.t === "authok") { ready = true; clearTimeout(to); res(); } else if (d && d.t === "err") { clearTimeout(to); rej(new Error(d.code === "nokey" ? "Falta pegar la clave del servidor principal en el servidor de archivos." : "El servidor de archivos no aceptó la conexión.")); } else if (d && d.t === "imp" && reqs[d.rid]) { reqs[d.rid](d.list && d.list[0]); delete reqs[d.rid]; } });
      c.on("error", () => { clearTimeout(to); rej(new Error("No se pudo conectar.")); });
    });
    const put = (o) => new Promise((res) => { const r = rid(); reqs[r] = res; setTimeout(() => { if (reqs[r]) { delete reqs[r]; res(0); } }, 40000); c.send(Object.assign({ t: "imp", rid: r }, o)); });
    const keys = (await KV.keys()).filter((x) => IMP_PRE.some((p) => x.startsWith(p))); let n = 0;
    for (const key of keys) { const v = await KV.get(key); if (v === null || v === undefined) continue; if (!(await put({ k: "kv", key, v }))) throw new Error("Falló el traslado de un archivo. Vuelve a intentar."); fsSt("Moviendo archivos… " + (++n) + " de " + keys.length); }
    const items = medMeta.slice(); for (let i = 0; i < items.length; i += 30) if (!(await put({ k: "meta", items: items.slice(i, i + 30) }))) throw new Error("Falló el traslado del índice.");
    items.forEach((x) => { medDrop(x); }); medMeta = medMeta.filter((y) => !items.includes(y)); KV.set("medmeta", medMeta);
    for (const key of keys) KV.set(key, null);
    cfg.fs = { on: true, code }; saveCfg(); try { c.close(); } catch (e) {}
    Object.values(online).forEach((cn) => send(cn, { t: "fs", code })); paintMed(); render(); fsSt("Listo. " + items.length + " elementos movidos. Los teléfonos usan el servidor de archivos desde ahora.");
  } catch (e) { fsSt(e.message || "No se pudo mover."); }
  fsMoving = false;
}
async function handle(conn, d) {
  if (!d || typeof d.t !== "string") return;
  const m = conn._m, now = Date.now();
  if (now - m.win > 10000) { m.win = now; m.n = 0; }
  if (ROLE === "files" && !(await fsGate(conn, d, m))) return;
  if (d.t !== "ack" && d.t !== "send" && d.t !== "ping" && ++m.n > 600) { send(conn, { t: "err", code: "rate", id: d.t === "send" && d.env ? d.env.id : undefined }); return; }
  if (d.t === "ping") { send(conn, { t: "pong" }); return; }
  if (d.t === "send" && m.authed) { if (now - (m.sw || 0) > 60000) { m.sw = now; m.sn = 0; } if (++m.sn > 600) { send(conn, { t: "err", code: "rate", id: d.env && d.env.id }); return; } }
  if (d.t === "register") {
    const hr = Date.now() - 3600e3; regLog = regLog.filter((x) => x > hr);
    if ((m.reg = (m.reg || 0) + 1) > 3 || regLog.length >= (cfg.regPerHour || 60)) { send(conn, { t: "err", code: "rate" }); return; } regLog.push(Date.now());
    const name = clean(d.name, 30), surname = clean(d.surname, 30);
    if (!name || !surname || !validPub(d.pubEnc) || !validPub(d.pubSig)) { send(conn, { t: "err", code: "bad" }); return; }
    const id = await idFromPubSig(d.pubSig);
    if (users[id]) { send(conn, { t: "err", code: "exists" }); return; }
    const avatar = typeof d.avatar === "string" && d.avatar.length < 20000 && d.avatar.startsWith("data:image/") ? d.avatar : "";
    if (idCfg().on) {
      if (!idOn()) { send(conn, { t: "err", code: "idoff" }); return; }
      const r = await idReq({ t: "reg", u: { name, surname, avatar, pubEnc: d.pubEnc, pubSig: d.pubSig, number: d.number } });
      if (!r || !r.ok || !r.user) { send(conn, { t: "err", code: "idoff" }); return; }
      users[id] = Object.assign({}, r.user, { at: now }); saveUsers(); authed(conn, users[id]); return;
    }
    users[id] = { id, name, surname, avatar, number: okNumber(d.number) ? d.number : newNumber(), pubEnc: d.pubEnc, pubSig: d.pubSig, at: now };
    saveUsers(); authed(conn, users[id]); return;
  }
  if (d.t === "login") {
    if (!users[d.id] && idCfg().on && typeof d.id === "string") { const r = await idReq({ t: "get", ids: [d.id] }); if (r && r.list && r.list[0]) { users[d.id] = Object.assign({}, r.list[0], { at: now }); saveUsers(); } }
    const u = users[d.id];
    if (!u) { send(conn, Object.assign({ t: "unknown" }, await hubSeal(d.cn, "unknown"))); return; }
    if (u.banned) { send(conn, { t: "err", code: "banned" }); return; }
    m.pending = u.id; m.nonce = rid() + rid(); send(conn, Object.assign({ t: "challenge", nonce: m.nonce }, await hubSeal(d.cn, m.nonce))); return;
  }
  if (d.t === "auth") {
    const u = users[m.pending];
    if (!u || !m.nonce || !(await verifySig(u.pubSig, "login|" + m.nonce, d.sig))) { send(conn, { t: "err", code: "auth" }); return; }
    m.nonce = null; authed(conn, u); return;
  }
  if (!m.authed) return;
  const me = users[m.id];
  if (!me || me.banned) return;
  if (d.t === "mticket") {
    if (!cfg.fs || !cfg.fs.on) { send(conn, { t: "mticket", rid: d.rid, list: [] }); return; }
    const e = now + 600000, k = await hubKey(), sg = await signText(k.priv, "ft|" + me.id + "|" + e);
    send(conn, { t: "mticket", rid: d.rid, list: [{ id: me.id, name: me.name, surname: me.surname, e, s: sg }] }); return;
  }
  if (d.t === "upd") {
    me.name = clean(d.name, 30) || me.name; me.surname = clean(d.surname, 30) || me.surname;
    if (typeof d.avatar === "string" && d.avatar.length < 20000 && (d.avatar === "" || d.avatar.startsWith("data:image/"))) me.avatar = d.avatar;
    saveUsers(); render(); send(conn, { t: "updok" }); if (idCfg().on) idReq({ t: "upd", id: me.id, name: me.name, surname: me.surname, avatar: me.avatar }); return;
  }
  if (d.t === "search") {
    const q = norm(String(d.q || "")), digits = q.replace(/\D/g, "");
    let list = [];
    if (q.length >= 2 && idCfg().on && idOn()) { const r = await idReq({ t: "search", q: String(d.q || ""), exclude: me.id }); if (r && r.list) { send(conn, { t: "results", rid: d.rid, list: r.list }); return; } }
    if (q.length >= 2) {
      const isNum = /^[+\d\s-]+$/.test(q) && digits.length >= 4;
      list = Object.values(users).filter((u) => u.id !== me.id && !u.banned && (isNum ? u.number.replace(/\D/g, "").includes(digits.replace(/^99/, "")) || u.number.replace(/\D/g, "") === digits : q.split(" ").every((w) => norm(u.name + " " + u.surname).includes(w)))).slice(0, 20).map(card);
    }
    send(conn, { t: "results", rid: d.rid, list }); return;
  }
  if (d.t === "users") {
    const ids = Array.isArray(d.ids) ? d.ids.slice(0, 50) : [];
    const miss = ids.filter((i) => typeof i === "string" && !users[i]); let extra = [];
    if (miss.length && idCfg().on && idOn()) { const r = await idReq({ t: "get", ids: miss }); if (r && r.list) extra = r.list; }
    send(conn, { t: "users", rid: d.rid, list: ids.map((i) => users[i]).filter((u) => u && !u.banned).map(card).concat(extra) }); return;
  }
  if (d.t === "presence") { const ids = Array.isArray(d.ids) ? d.ids.slice(0, 60) : []; send(conn, { t: "presence", rid: d.rid, list: ids.filter((i) => { const c = online[i], u = users[i]; return c && u && !u.hide && !(c._m && c._m.away); }) }); return; }
  if (d.t === "pubput") { const s = d.b ? JSON.stringify(d.b) : ""; if (!s || s.length > 3300000) return; pubs[m.id] = d.b; KV.set("pub:" + m.id, d.b); return; }
  if (d.t === "pubdel") { pubs[m.id] = null; KV.set("pub:" + m.id, null); return; }
  if (d.t === "pubget") { const id = String(d.id || "").slice(0, 40); (async () => { let b = pubs[id]; if (b === undefined) { b = (await KV.get("pub:" + id)) || null; pubs[id] = b; } send(conn, { t: "pubget", rid: d.rid, list: b ? [b] : [] }); })(); return; }
  /* musica y videos publicos: metadatos en un indice, el archivo aparte; el feed no lleva los datos pesados */
  if (d.t === "mclips") { send(conn, { t: "mclips", rid: d.rid, list: medMeta.filter((x) => x.uid === m.id && x.kind === "clip").map((x) => x.id) }); return; }
  if (d.t === "mlist") { send(conn, { t: "mlist", rid: d.rid, list: medMeta.filter((x) => x.uid === m.id && x.kind !== "song").map((x) => x.id) }); return; }
  /* canciones completas: el archivo llega cifrado (el servidor no puede oirlo), en trozos, y se guarda aparte */
  if (d.t === "blist") { const bk = d.kind === "video" ? "video" : "song"; send(conn, { t: "blist", rid: d.rid, list: medMeta.filter((x) => x.uid === m.id && x.kind === bk).map((x) => ({ id: x.id, done: !!x.done, pub: !!x.pub })) }); return; }
  if (d.t === "bput") {
    const id = String(d.id || ""), i = d.i | 0, n = d.n | 0;
    if (!id || id.length > 40 || n < 1 || n > 16 || i < 0 || i >= n || typeof d.d !== "string" || d.d.length > 700000) { send(conn, { t: "bput", rid: d.rid, list: [0, "datos"] }); return; }
    let x = medMeta.find((y) => y.uid === m.id && y.id === id);
    if (i === 0) {
      const mt = d.meta || {}, kd = mt.kind === "story" ? "story" : mt.kind === "wall" ? "wall" : mt.kind === "video" ? "video" : "song", isL = kd === "video" && mt.mime === "link"; if (isL && !(n === 1 && /^https:\/\/[^\s<>"']{4,400}$/.test(String(mt.link || "")))) { send(conn, { t: "bput", rid: d.rid, list: [0, "enlace"] }); return; } if (!isL && !(kd !== "song" ? ["video/webm", "video/mp4"] : ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac", "audio/x-m4a"]).includes(mt.mime)) { send(conn, { t: "bput", rid: d.rid, list: [0, "formato"] }); return; }
      if (!x && medMeta.filter((y) => y.uid === m.id && y.kind === kd && (y.mime === "link") === isL).length >= (kd === "story" ? 6 : kd === "wall" ? 12 : isL ? 30 : kd === "video" ? 10 : 20)) { send(conn, { t: "bput", rid: d.rid, list: [0, "cuota"] }); return; }
      const u = users[m.id], meta = { uid: m.id, id, kind: kd, ts: x ? x.ts : Date.now(), name: String(mt.name || "").slice(0, 60), text: String(mt.text || "").slice(0, 60), dur: Math.min(+mt.dur || 0, 1800), mime: mt.mime, n, done: false, pub: false, poster: kd === "video" && typeof mt.poster === "string" && mt.poster.length <= 40000 ? mt.poster : "", gn: GENRES.includes(mt.gn) ? mt.gn : "", cover: typeof mt.cover === "string" && mt.cover.length <= 40000 && /^[A-Za-z0-9+\/=]*$/.test(mt.cover) ? mt.cover : "", likes: x && x.likes ? x.likes : {}, link: isL ? String(mt.link) : "", purl: isL && /^https:\/\/[^\s<>"']{4,300}$/.test(String(mt.purl || "")) ? String(mt.purl) : "", an: u ? (u.name + " " + (u.surname || "")).trim() : "" };
      if (x) Object.assign(x, meta); else { x = meta; medMeta.push(x); while (medMeta.length > 200) medDrop(medMeta.shift()); } x.bytes = 0;
    }
    if (!x || x.done || x.n !== n) { send(conn, { t: "bput", rid: d.rid, list: [x && x.done ? 1 : 0] }); return; }
    KV.set("blob:" + m.id + ":" + id + ":" + i, d.d); x.bytes = (x.bytes || 0) + d.d.length;
    if (i === n - 1) { x.done = true; KV.set("medmeta", medMeta); medCap(); }
    send(conn, { t: "bput", rid: d.rid, list: [1] }); return;
  }
  if (d.t === "bpub") { const x = medMeta.find((y) => y.uid === m.id && y.id === d.id && (y.kind === "song" || y.kind === "video")); if (x) { x.pub = !!d.pub; x.mk = x.pub && typeof d.mk === "string" && d.mk.length < 60 ? d.mk : ""; if (!x.pub) delete x.mk; KV.set("medmeta", medMeta); } return; }
  if (d.t === "fput") {
    const id = String(d.id || ""), i = d.i | 0, n = d.n | 0;
    if (!id || id.length > 40 || n < 1 || n > 16 || i < 0 || i >= n || typeof d.d !== "string" || d.d.length > 700000) { send(conn, { t: "fput", rid: d.rid, list: [0] }); return; }
    let x = chatMeta.find((y) => y.uid === m.id && y.id === id);
    if (i === 0) {
      if (!x) { x = { uid: m.id, id, n, done: false, ts: Date.now(), bytes: 0 }; chatMeta.push(x); const mine = chatMeta.filter((y) => y.uid === m.id).sort((a, b) => a.ts - b.ts); let tot = mine.reduce((t, y) => t + (y.bytes || 0), 0); while (tot > CHAT_USER_CAP && mine.length > 1) { const o = mine.shift(); tot -= o.bytes || 0; chatDrop(o); chatMeta.splice(chatMeta.indexOf(o), 1); } }
      else { x.n = n; x.done = false; x.bytes = 0; }
    }
    if (!x || x.done || x.n !== n) { send(conn, { t: "fput", rid: d.rid, list: [x && x.done ? 1 : 0] }); return; }
    KV.set("cb:" + m.id + ":" + id + ":" + i, d.d); x.bytes = (x.bytes || 0) + d.d.length;
    if (i === n - 1) { x.done = true; KV.set("chatmeta", chatMeta); medCap(); }
    send(conn, { t: "fput", rid: d.rid, list: [1] }); return;
  }
  if (d.t === "fget") { (async () => { const uid = String(d.uid || "").slice(0, 40), id = String(d.id || "").slice(0, 40), x = chatMeta.find((y) => y.uid === uid && y.id === id && y.done); const c = x ? await KV.get("cb:" + uid + ":" + id + ":" + (d.i | 0)) : null; send(conn, { t: "fget", rid: d.rid, list: c ? [{ d: c, n: x.n }] : [] }); })(); return; }
  if (d.t === "fdel") { const x = chatMeta.find((y) => y.uid === m.id && y.id === String(d.id || "")); if (x) { chatDrop(x); chatMeta.splice(chatMeta.indexOf(x), 1); KV.set("chatmeta", chatMeta); paintMed(); } return; }
  if (d.t === "bget") { (async () => { const uid = String(d.uid || "").slice(0, 40), id = String(d.id || "").slice(0, 40), x = medMeta.find((y) => y.uid === uid && y.id === id && (y.kind === "song" || y.kind === "story" || y.kind === "video" || y.kind === "wall") && y.done); const c = x ? await KV.get("blob:" + uid + ":" + id + ":" + (d.i | 0)) : null; send(conn, { t: "bget", rid: d.rid, list: c ? [{ d: c, n: x.n }] : [] }); })(); return; }
  if (d.t === "mput") {
    const it = d.it || {}, song = it.kind === "song", clip = it.kind === "clip";
    if ((!song && !clip) || typeof it.id !== "string" || it.id.length > 40 || typeof it.data !== "string" || it.data.length > (song ? 720000 : 1700000) || String(it.poster || "").length > 60000) return;
    if (!(song ? ["audio/webm", "audio/ogg", "audio/mp4"] : ["video/webm", "video/mp4"]).includes(it.mime)) return;
    const mine = medMeta.filter((x) => x.uid === m.id); if (mine.some((x) => x.id === it.id)) return; if (mine.filter((x) => x.kind === it.kind).length >= (song ? 30 : 15)) return;
    const u = users[m.id], meta = { uid: m.id, id: it.id, kind: it.kind, ts: Date.now(), name: String(it.name || "").slice(0, 60), text: String(it.text || "").slice(0, 60), dur: Math.min(+it.dur || 0, 120), poster: String(it.poster || ""), an: u ? (u.name + " " + (u.surname || "")).trim() : "" };
    KV.set("med:" + m.id + ":" + it.id, { id: it.id, kind: it.kind, mime: it.mime, data: it.data, poster: meta.poster, dur: meta.dur, name: meta.name, text: meta.text, ts: meta.ts });
    medMeta.push(meta); while (medMeta.length > 200) medDrop(medMeta.shift());
    KV.set("medmeta", medMeta); return;
  }
  if (d.t === "mdel") { const i = medMeta.findIndex((x) => x.uid === m.id && x.id === d.id); if (i >= 0) { medDrop(medMeta[i]); medMeta.splice(i, 1); KV.set("medmeta", medMeta); } return; }
  if (d.t === "mfeed") { const k = d.kind === "clip" ? "clip" : d.kind === "video" ? "video" : "song"; send(conn, { t: "mfeed", rid: d.rid, list: medMeta.filter((x) => x.kind === k && (k === "clip" || (x.pub && x.done))).slice(-60).reverse().map((x) => { const r = Object.assign({}, x, { lk: Object.keys(x.likes || {}).length, vw: Object.keys(x.vw || {}).length }); delete r.likes; delete r.vw_; return r; }) }); return; }
  if (d.t === "mlike") { const x = medMeta.find((y) => y.uid === d.uid && y.id === d.id && (y.kind === "song" || y.kind === "video") && y.done); if (x) { x.likes = x.likes || {}; if (d.on) x.likes[m.id] = 1; else delete x.likes[m.id]; KV.set("medmeta", medMeta); } return; }
  if (d.t === "mview") { const x = medMeta.find((y) => y.uid === d.uid && y.id === d.id && (y.kind === "song" || y.kind === "video") && y.done); if (x) { x.vw = x.vw || {}; if (!x.vw[m.id] && Object.keys(x.vw).length < 20000) { x.vw[m.id] = 1; clearTimeout(medVwT); medVwT = setTimeout(() => KV.set("medmeta", medMeta), 5000); } } return; }
  if (d.t === "mstat") { const l = (Array.isArray(d.items) ? d.items : []).slice(0, 80).map((p) => { const x = medMeta.find((y) => y.uid === p[0] && y.id === p[1] && (y.kind === "song" || y.kind === "video")); return x ? { uid: x.uid, id: x.id, lk: Object.keys(x.likes || {}).length, vw: Object.keys(x.vw || {}).length, me: !!(x.likes && x.likes[m.id]) } : null; }).filter(Boolean); send(conn, { t: "mstat", rid: d.rid, list: l }); return; }
  if (d.t === "clist" || d.t === "cput" || d.t === "cdel") {
    const iu = String(d.uid || "").slice(0, 40), ii = String(d.id || "").slice(0, 40), it = d.w ? (users[iu] ? { uid: iu, id: ii } : null) : medMeta.find((y) => y.uid === iu && y.id === ii && (y.kind === "song" || y.kind === "video") && y.done);
    if (!it) { send(conn, { t: "clist", rid: d.rid, list: [] }); return; }
    (async () => {
      const key = "cm:" + iu + ":" + ii; let l = (await KV.get(key)) || [];
      if (d.t === "cput") { const st = d.rv && [1, 2, 3, 4, 5].includes(+d.s) ? +d.s : 0; if (st) l = l.filter((c) => !(c.u === m.id && c.s)); const tx = String(d.text || "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300); if ((tx || st) && !(l.length && l[l.length - 1].u === m.id && Date.now() - l[l.length - 1].ts < 1500)) { l.push(Object.assign({ u: m.id, n: (me.name + " " + (me.surname || "")).trim().slice(0, 60), t: tx, ts: Date.now() }, st ? { s: st } : {})); if (l.length > 150) l = l.slice(-150); await KV.set(key, l); } }
      if (d.t === "cdel") { const ts = +d.ts; const n0 = l.length; l = l.filter((c) => !(c.ts === ts && (c.u === m.id || iu === m.id))); if (l.length !== n0) await KV.set(key, l); }
      send(conn, { t: "clist", rid: d.rid, list: l.slice(-100) });
    })(); return;
  }
  if (d.t === "plike" || d.t === "pstat") {
    const ou = String(d.uid || "").slice(0, 40); if (!ou || !users[ou]) return;
    (async () => {
      const key = "plk:" + ou; const mp = (await KV.get(key)) || {};
      if (d.t === "plike") { const id = String(d.id || "").slice(0, 40); if (!id || (!mp[id] && Object.keys(mp).length >= 400)) return; const e = (mp[id] = mp[id] || { l: {}, s: {} }), f = d.s ? e.s : e.l; if (d.on) { if (Object.keys(f).length < 3000) f[m.id] = 1; } else delete f[m.id]; await KV.set(key, mp); return; }
      const ids = (Array.isArray(d.ids) ? d.ids : []).slice(0, 120).map((x) => String(x).slice(0, 40));
      send(conn, { t: "pstat", rid: d.rid, list: ids.map((id) => { const e = mp[id]; return { id, lk: e ? Object.keys(e.l).length : 0, sk: e ? Object.keys(e.s).length : 0, me: !!(e && e.l[m.id]), ms: !!(e && e.s[m.id]) }; }) });
    })(); return;
  }
  if (d.t === "rset" || d.t === "rstat") {
    const ou = String(d.uid || "").slice(0, 40); if (!ou || !users[ou]) return; const RK = ["like", "dislike", "love", "haha", "cry", "angry", "broken"];
    (async () => {
      const key = "wr:" + ou, mp = (await KV.get(key)) || {};
      if (d.t === "rset") { const id = String(d.id || "").slice(0, 40); if (!id || (!mp[id] && Object.keys(mp).length >= 500)) return; const e = (mp[id] = mp[id] || {}); if (RK.includes(d.r)) { if (e[m.id] || Object.keys(e).length < 3000) e[m.id] = d.r; } else delete e[m.id]; await KV.set(key, mp); return; }
      const ids = (Array.isArray(d.ids) ? d.ids : []).slice(0, 60).map((x) => String(x).slice(0, 40)), out = [];
      for (const id of ids) { const e = mp[id] || {}, rc = {}; Object.values(e).forEach((r) => (rc[r] = (rc[r] || 0) + 1)); const cm = (await KV.get("cm:" + ou + ":" + id)) || []; out.push({ id, rc, mr: e[m.id] || "", cc: cm.length }); }
      send(conn, { t: "rstat", rid: d.rid, list: out });
    })(); return;
  }
  if (d.t === "rvstat") {
    const ou = String(d.uid || "").slice(0, 40); if (!ou || !users[ou]) return;
    (async () => { const ids = (Array.isArray(d.ids) ? d.ids : []).slice(0, 60).map((x) => String(x).slice(0, 40)), out = [];
      for (const id of ids) { const l = ((await KV.get("cm:" + ou + ":" + id)) || []).filter((c) => c.s); out.push({ id, n: l.length, avg: l.length ? Math.round((l.reduce((a, c) => a + c.s, 0) / l.length) * 10) / 10 : 0 }); }
      send(conn, { t: "rvstat", rid: d.rid, list: out }); })(); return;
  }
  if (d.t === "accdel") {
    const id = m.id; if (!id || !users[id]) return;
    medMeta.filter((y) => y.uid === id).forEach(medDrop); medMeta = medMeta.filter((y) => y.uid !== id); KV.set("medmeta", medMeta); chatMeta.filter((y) => y.uid === id).forEach(chatDrop); chatMeta = chatMeta.filter((y) => y.uid !== id); KV.set("chatmeta", chatMeta);
    pubs[id] = null; KV.set("pub:" + id, null); delete mail[id]; KV.set("mail:" + id, null); KV.set("plk:" + id, null); KV.set("wr:" + id, null);
    delete users[id]; saveUsers(); send(conn, { t: "accdel", rid: d.rid, list: [1] }); delete online[id]; setTimeout(() => { try { conn.close(); } catch (e) {} }, 400); try { render(); } catch (e) {} return;
  }
  if (d.t === "mget") { (async () => { const it = await KV.get("med:" + String(d.uid || "").slice(0, 40) + ":" + String(d.id || "").slice(0, 40)); send(conn, { t: "mget", rid: d.rid, list: it ? [it] : [] }); })(); return; }
  if (d.t === "vis") { me.hide = !!d.hide; saveUsers(); return; }
  if (d.t === "away") { m.away = !!d.v; if (d.v && users[m.id]) { users[m.id].seen = Date.now(); saveUsers(); } return; }
  if (d.t === "mutes") { if (users[m.id]) { users[m.id].mutes = Array.isArray(d.list) ? d.list.slice(0, 300).map((x) => String(x).slice(0, 60)) : []; saveUsers(); } return; }
  if (d.t === "seen") { const ids = Array.isArray(d.ids) ? d.ids.slice(0, 60) : []; send(conn, { t: "seen", rid: d.rid, list: ids.map((i) => users[i]).filter((u) => u && !u.hide && !u.banned && u.seen).map((u) => ({ id: u.id, ts: u.seen })) }); return; }
  if (d.t === "ack") {
    const ids = Array.isArray(d.ids) ? d.ids : [];
    if (mail[me.id]) { mail[me.id] = mail[me.id].filter((it) => !ids.includes(it.env.id)); saveMail(me.id); render(); }
    return;
  }
  if (d.t === "push") {
    const u = users[me.id]; if (!u) return;
    const s = d.sub;
    if (s && typeof s.endpoint === "string" && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1200) u.push = { endpoint: s.endpoint, keys: s.keys && typeof s.keys.p256dh === "string" && typeof s.keys.auth === "string" && s.keys.p256dh.length < 130 && s.keys.auth.length < 40 ? { p256dh: s.keys.p256dh, auth: s.keys.auth } : undefined }; else delete u.push;
    saveUsers(); render(); return;
  }
  if (d.t === "send") {
    pulse();
    const e = d.env;
    if (!e || typeof e.id !== "string" || e.id.length > 40 || e.from !== me.id || !Array.isArray(e.to) || e.to.length > 300 || typeof e.ct !== "string" || e.ct.length > 2300000 || typeof e.iv !== "string" || typeof e.sig !== "string") { send(conn, { t: "err", code: "bad", id: e && e.id }); return; }
    if (e.pv && !(e.pv.iv && e.pv.ct && String(e.pv.iv).length < 40 && String(e.pv.ct).length < 700)) delete e.pv;
    const size = e.ct.length + 300, miss = [];
    for (const uid of e.to) {
      const u = users[uid];
      if (!u || u.banned) { miss.push(uid); continue; }
      const c = online[uid];
      if (e.eph) { if (c) send(c, { t: "msg", env: e }); continue; }
      const box = (mail[uid] = mail[uid] || []);
      if (!box.some((it) => it.env.id === e.id)) {
        box.push({ env: e, at: now, size, ls: now, rn: 0 });
        let total = box.reduce((a, it) => a + it.size, 0);
        while (box.length > cfg.maxMsgs || total > cfg.maxBytes) { total -= box.shift().size; }
        saveMail(uid);
      }
      const quiet = (users[uid].mutes || []).includes(e.g ? "g:" + e.g : e.from);
      if (c) { send(c, { t: "msg", env: e }); if (e.n && !quiet) setTimeout(() => { if ((mail[uid] || []).some((it) => it.env.id === e.id)) ping(uid, false, e); }, 6000); } else if (e.n && !quiet) ping(uid, false, e);
    }
    send(conn, { t: "sent", id: e.id, miss }); render(); return;
  }
}

/* ---------- caducidad del buzón ---------- */
function purge(all) {
  const lim = all ? Infinity : Date.now() - cfg.ttlH * 3600e3, exp = {};
  for (const uid in mail) {
    const keep = [];
    for (const it of mail[uid]) { if (it.at < lim) (exp[it.env.from] = exp[it.env.from] || []).push(it.env.id); else keep.push(it); }
    if (keep.length !== mail[uid].length) { mail[uid] = keep; saveMail(uid); }
  }
  for (const s in exp) if (online[s]) send(online[s], { t: "expired", ids: exp[s] });
  render();
}
setInterval(() => purge(false), 60000);


/* ---------- torres de servidores (visual): cada unidad = 25 usuarios conectados ---------- */
const PER = 25, RACKS = 10, UNITS = 6;
function paintRack() {
  const box = $("rack"); if (!box) return;
  const n = Object.keys(online).length, total = RACKS * UNITS * PER;
  const need = isOpen ? Math.min(RACKS * UNITS, Math.max(1, Math.ceil(n / PER))) : 0;
  const racks = RACKS;
  let out = "";
  for (let r = 0; r < racks; r++) {
    let u = "";
    for (let i = 0; i < UNITS; i++) {
      const k = r * UNITS + i, load = Math.max(0, Math.min(PER, n - k * PER)), y = 14 + i * 34;
      const state = !isOpen ? "off" : k < need ? "on" : "idle";
      u += '<g class="unit ' + state + '" data-k="' + k + '">' +
        '<rect x="12" y="' + y + '" width="116" height="28" rx="3" class="u-body"/>' +
        '<circle cx="26" cy="' + (y + 14) + '" r="5" class="led"/>' +
        '<circle cx="42" cy="' + (y + 14) + '" r="3.5" class="act"/>' +
        '<rect x="56" y="' + (y + 10) + '" width="62" height="8" rx="2" class="u-slot"/>' +
        '<rect x="56" y="' + (y + 10) + '" width="' + (62 * load / PER).toFixed(1) + '" height="8" rx="2" class="u-fill"/>' +
        '<text x="123" y="' + (y + 23) + '" text-anchor="end" class="u-txt">' + (state === "on" ? load : "") + '</text></g>';
    }
    out += '<svg viewBox="0 0 140 ' + (UNITS * 34 + 22) + '" class="rk" role="img" aria-label="Torre ' + (r + 1) + '"><rect x="2" y="2" width="136" height="' + (UNITS * 34 + 18) + '" rx="6" class="rk-frame"/>' + u + '</svg>';
  }
  box.innerHTML = out;
  $("rack-cap").textContent = !isOpen ? "Servidor cerrado: todas las unidades apagadas." :
    n + " conectados · " + need + (need === 1 ? " unidad en servicio" : " unidades en servicio") + (n > total ? " · sobrepasa la referencia de " + total : "");
}
let flashT = null;
function pulse() {
  const b = $("rack"); if (!b) return;
  const on = b.querySelectorAll(".unit.on"); if (!on.length) return;
  const el = on[Math.floor(Math.random() * on.length)]; el.classList.add("flash");
  clearTimeout(flashT); flashT = setTimeout(() => b.querySelectorAll(".flash").forEach((x) => x.classList.remove("flash")), 220);
}

/* ---------- avisos push: solo se manda un ping vacio a la funcion de Cloudflare ---------- */
async function ping(uid, force, env) {
  const u = users[uid], p = cfg.push;
  const lk = uid + "|" + (env ? env.g || env.from : "");
  if (!u || !u.push || !p || !p.url || (!force && Date.now() - (lastPing[lk] || 0) < 8000)) return null;
  lastPing[lk] = Date.now();
  let res = { ok: false, why: "" };
  try {
    const r = await fetch(p.url, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, p.token ? { Authorization: "Bearer " + p.token } : {}), body: JSON.stringify({ endpoint: u.push.endpoint, keys: u.push.keys, pv: env && env.pv, from: env && env.from, g: env && env.g, id: env && env.id }) });
    const j = await r.json().catch(() => ({}));
    if (j.status === 404 || j.status === 410) { delete u.push; saveUsers(); render(); }
    const st = j.status || r.status; res = { ok: r.ok && st < 300, status: st, why: pushWhy(st, j) };
  } catch (e) { res = { ok: false, status: 0, why: "La función no respondió. Casi siempre es porque falló por dentro (claves VAPID mal pegadas) o con código viejo. Pega el worker.js nuevo, revisa las dos claves y vuelve a tocar Conectar." }; }
  if (!res.ok && !force && (!res.status || res.status >= 500 || res.status === 429)) { await new Promise((r) => setTimeout(r, 4000)); delete lastPing[lk]; pushStat.retry = (pushStat.retry || 0) + 1; return ping(uid, true, env); }
  pushStat.sent++; if (!res.ok) { pushStat.fail++; pushStat.last = res; } else pushStat.last = null;
  paintPush(); return res;
}
function pushWhy(st, j) {
  const d = j && j.detail ? " (" + String(j.detail).slice(0, 80) + ")" : "";
  if (st < 300) return "";
  if (j && j.error === "vapid") return "La función no pudo firmar el aviso: VAPID_PRIVATE no corresponde a VAPID_PUBLIC o está mal pegada. Genera claves nuevas aquí y pégalas las dos en la función." + d;
  if (st === 401 && j && j.error === "token") return "El token de la función no coincide.";
  if (st === 401 || st === 403) return "El servicio de avisos rechazó las claves (" + st + "). Las claves VAPID_PUBLIC y VAPID_PRIVATE de la función no son un par, o ese teléfono se suscribió con otra clave. Abre la app en ese teléfono para que se suscriba de nuevo." + d;
  if (st === 400) return "El servicio de avisos rechazó la petición (400)." + d;
  if (st === 404 || st === 410) return "Ese teléfono ya no tiene avisos activos. Debe abrir la app y aceptar las notificaciones.";
  if (st === 413 || st === 429) return "Demasiados avisos seguidos (" + st + "). Se reintenta solo.";
  return "Respuesta " + st + " del servicio de avisos." + d;
}
const pubs = {}; let medMeta = [], medVwT = 0, chatMeta = []; /* chatMeta: fotos, videos y archivos de los chats (cifrados, se borran a los 30 dias) */
const CHAT_USER_CAP = 250e6, CHAT_TTL = 30 * 864e5;
const chatDrop = (o) => { for (let i = 0; i < (o.n || 0); i++) KV.set("cb:" + o.uid + ":" + o.id + ":" + i, null); };
function medDrop(o) { if (o.kind === "song" || o.kind === "story" || o.kind === "video" || o.kind === "wall") for (let i = 0; i < (o.n || 0); i++) KV.set("blob:" + o.uid + ":" + o.id + ":" + i, null); else KV.set("med:" + o.uid + ":" + o.id, null); }
/* tope total de musica y videos: al pasarse se borra lo mas antiguo hasta dejar un 10 % libre */
const medUse = () => medMeta.reduce((t, x) => t + (x.mime === "link" ? 0 : x.bytes || (x.n || 0) * 450000), 0) + chatMeta.reduce((t, x) => t + (x.bytes || 0), 0);
function medCap() {
  const lim = (cfg.maxMediaMB || 1500) * 1e6; let tot = medUse(); if (tot <= lim) { paintMed(); return; }
  for (const x of chatMeta.slice().sort((a, b) => a.ts - b.ts)) { if (tot <= lim * 0.9) break; tot -= x.bytes || 0; chatDrop(x); chatMeta.splice(chatMeta.indexOf(x), 1); } KV.set("chatmeta", chatMeta);
  for (const x of medMeta.filter((y) => y.done && y.mime !== "link").sort((a, b) => a.ts - b.ts)) { if (tot <= lim * 0.9) break; tot -= x.bytes || (x.n || 0) * 450000; medDrop(x); medMeta.splice(medMeta.indexOf(x), 1); }
  KV.set("medmeta", medMeta); paintMed();
}
function paintMed() { const e = $("med-use"); if (e) e.textContent = "En uso: " + Math.round(medUse() / 1e6) + " MB de " + (cfg.maxMediaMB || 1500) + " MB"; }
const GENRES = ["Salsa", "Romántica", "Bachata", "Reggaetón", "Trap", "Pop", "Rock", "Cumbia", "Merengue", "Vallenato", "Balada", "Rap", "Electrónica", "Regional", "Folclor", "Clásica", "Otro"];
const pushStat = { sent: 0, fail: 0, last: null };
function paintPush() {
  const p = cfg.push || {}, n = Object.values(users).filter((u) => u.push).length;
  if (!$("pk-st")) return;
  $("pk-st").textContent = (p.url && p.key ? "Conectado a la función. " : "Sin conectar. ") + n + " dispositivo(s) con avisos · enviados " + pushStat.sent + ", fallidos " + pushStat.fail + (pushStat.last ? ". Último fallo: " + pushStat.last.why : "");
}
async function genVapid() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
  const pub = b64u(new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey))), jwk = await crypto.subtle.exportKey("jwk", k.privateKey);
  $("pk-out").textContent = "VAPID_PUBLIC\n" + pub + "\n\nVAPID_PRIVATE\n" + jwk.d; $("pk-out").hidden = false;
}
$("pk-gen").onclick = genVapid;
$("pk-test").onclick = async () => {
  const ids = Object.keys(users).filter((i) => users[i].push); if (!cfg.push || !cfg.push.url) { $("pk-st").textContent = "Primero conecta la función."; return; }
  if (!ids.length) { $("pk-st").textContent = "Ningún teléfono tiene avisos activos. Abre la app en el teléfono y acepta las notificaciones."; return; }
  $("pk-st").textContent = "Enviando aviso de prueba…"; let ok = 0, last = "";
  for (const i of ids) { const r = await ping(i, true); if (r && r.ok) ok++; else if (r) last = r.why; }
  $("pk-st").textContent = "Prueba: " + ok + " de " + ids.length + " avisos aceptados." + (last ? " " + last : ok ? " Si el teléfono tiene la app cerrada, debe sonar." : "");
};
$("pk-url").value = (cfg.push && cfg.push.url) || ""; $("pk-token").value = (cfg.push && cfg.push.token) || "";
/* ---------- panel: servidor de identidad ---------- */
(() => {
  const tk = $("id-token"), on = $("id-on"), off = $("id-off"), re = $("id-resend");
  const paint = () => { const c = idCfg(); on.hidden = !!c.on; off.hidden = !c.on; re.hidden = !c.on; if (!c.on) idSt(c.token ? "Desconectado: este servidor usa su propia lista de cuentas." : "No conectado: este servidor usa su propia lista de cuentas."); };
  on.onclick = () => { const t = tk.value.trim(); if (t.length < 12) return showErr("Pega la clave que muestra el servidor de identidad."); idCfg().on = true; cfg.id.token = t; cfg.id.imported = false; saveCfg(); paint(); idConnect(); };
  off.onclick = () => { idCfg().on = false; saveCfg(); try { idConn && idConn.close(); } catch (e) {} idConn = null; paint(); };
  re.onclick = () => { if (idOn()) idImport(); else showErr("Aún no hay conexión con el servidor de identidad."); };
  window.idPanel = () => { tk.value = idCfg().token || ""; paint(); };
})();
$("pk-save").onclick = async () => {
  const url = $("pk-url").value.trim(), token = $("pk-token").value.trim();
  if (!url) { cfg.push = { url: "", token: "", key: "" }; saveCfg(); paintPush(); return; }
  try {
    const r = await fetch(url); const j = await r.json();
    if (!j.key) throw new Error("sin clave");
    if (j.check && j.check !== "ok") throw new Error("claves");
    const t = await fetch(url, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, token ? { Authorization: "Bearer " + token } : {}), body: "{}" });
    if (t.status === 401) throw new Error("token");
    cfg.push = { url, token, key: j.key }; saveCfg(); $("pk-st").textContent = "Conectado a la función."; paintPush();
  } catch (e) { showErr(String(e.message) === "claves" ? "La función tiene las claves VAPID mal: la privada no corresponde a la pública o está mal pegada. Genera claves nuevas con el botón, pega las dos en la función y publícala." : String(e.message) === "token" ? "La función respondió que el token no coincide." : "No pude conectar con esa dirección. Revisa que la función esté publicada y tenga VAPID_PUBLIC."); }
};

/* ---------- panel ---------- */
let renderT = 0;
function render() { if (renderT) return; renderT = setTimeout(() => { renderT = 0; renderNow(); }, 500); }
function renderNow() {
  paintRack(); paintPush();
  const us = Object.values(users);
  $("st-users").textContent = us.length; $("st-online").textContent = Object.keys(online).length;
  let n = 0, bytes = 0; for (const k in mail) for (const it of mail[k]) { n++; bytes += it.size; }
  $("st-mail").textContent = n; $("st-size").textContent = fmtSize(bytes);
  $("users-empty").hidden = us.length > 0;
  const box = $("users"); box.textContent = "";
  us.sort((a, b) => a.at - b.at).forEach((u) => {
    const pend = (mail[u.id] || []).length;
    box.append(h("div", { class: "kv", style: "align-items:center;padding:6px 0;border-bottom:1px solid var(--line)" },
      h("span", { style: "min-width:0" }, h("b", { style: "text-align:left;display:block" }, h("i", { class: "dot" + (online[u.id] ? " on" : "") }), u.name + " " + u.surname), h("span", { class: "hint" }, u.number + (pend ? " · " + pend + " en espera" : "") + (u.banned ? " · bloqueado" : ""))),
      h("span", { style: "display:flex;gap:6px;flex:0 0 auto" },
        h("button", { class: "btn ghost", style: "width:auto;padding:6px 10px", onclick: () => { u.banned = !u.banned; if (u.banned && online[u.id]) { try { online[u.id].close(); } catch (e) {} } saveUsers(); render(); } }, u.banned ? "Desbloquear" : "Bloquear"),
        h("button", { class: "btn danger", style: "width:auto;padding:6px 10px", onclick: (ev) => confirmTwice(ev.currentTarget, "¿Seguro?", () => { delete users[u.id]; delete mail[u.id]; KV.set("mail:" + u.id, null); saveUsers(); render(); }) }, "Quitar"))));
  });
}
function confirmTwice(btn, text, fn) {
  if (btn.dataset.sure) { fn(); return; }
  const old = btn.textContent; btn.dataset.sure = "1"; btn.textContent = text;
  setTimeout(() => { delete btn.dataset.sure; btn.textContent = old; }, 3000);
}
$("ttl").onchange = () => { cfg.ttlH = +$("ttl").value; saveCfg(); };
$("maxmsgs").onchange = () => { cfg.maxMsgs = +$("maxmsgs").value; saveCfg(); };
$("maxmedia").onchange = () => { cfg.maxMediaMB = +$("maxmedia").value; saveCfg(); medCap(); };
$("purge").onclick = (e) => confirmTwice(e.currentTarget, "Toca otra vez para vaciar", () => { purge(true); $("purge").textContent = "Vaciar el buzón ahora"; delete $("purge").dataset.sure; });
$("wipe").onclick = (e) => confirmTwice(e.currentTarget, "Toca otra vez para borrar todo", async () => {
  for (const k of Object.keys(mail)) { KV.set("mail:" + k, null); delete mail[k]; }
  users = {}; saveUsers(); render(); $("wipe").textContent = "Borrar todo (usuarios y mensajes)"; delete $("wipe").dataset.sure;
});
setInterval(render, 5000);

/* ---------- inicio ---------- */
(async function () {
  await KV.open(ROLE === "files" ? "cuchicheo-archivos" : "cuchicheo-servidor");
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  const c = await KV.get("cfg"); if (c) cfg = Object.assign(cfg, c);
  if (!cfg.push) cfg.push = { url: "", token: "", key: "" }; $("pk-url").value = cfg.push.url || ""; $("pk-token").value = cfg.push.token || "";
  if (ZP_OLD && (await KV.get("migrated"))) { movedHub(); return; }
  users = (await KV.get("users")) || {};
  medMeta = (await KV.get("medmeta")) || [];
  chatMeta = (await KV.get("chatmeta")) || []; setInterval(() => { const l2 = Date.now() - CHAT_TTL; let c2 = false; for (let i = chatMeta.length - 1; i >= 0; i--) if (chatMeta[i].ts < l2) { chatDrop(chatMeta[i]); chatMeta.splice(i, 1); c2 = true; } if (c2) { KV.set("chatmeta", chatMeta); paintMed(); } }, 3600e3);
  setInterval(() => { const lim = Date.now() - 26 * 3600e3; let ch = false; for (let i = medMeta.length - 1; i >= 0; i--) if (medMeta[i].kind === "story" && medMeta[i].ts < lim) { medDrop(medMeta[i]); medMeta.splice(i, 1); ch = true; } if (ch) KV.set("medmeta", medMeta); }, 600000);
  for (const id of Object.keys(users)) mail[id] = (await KV.get("mail:" + id)) || [];
  cfg.code = slug(CONFIG.SALA); if (window.idPanel) idPanel(); $("ttl").value = String(cfg.ttlH); $("maxmsgs").value = String(cfg.maxMsgs); $("maxmedia").value = String(cfg.maxMediaMB || 1500); setInterval(medCap, 3600e3); setTimeout(() => { medCap(); hubKey().then(async (k) => { const e = $("hk"); if (e) e.textContent = "Huella del servidor: " + hex(await crypto.subtle.digest("SHA-256", fromB64(k.pub))).slice(0, 16); }); }, 4000);
  { const t = document.querySelector("h1"); if (t) t.title = "versión " + BUILD; const v = document.createElement("small"); v.textContent = " v" + BUILD; v.style.cssText = "font-size:.6em;opacity:.6;font-weight:400"; if (t) t.append(v); }
  if (ROLE === "files") {
    $("fk-key").value = cfg.mhk || ""; $("fk-st").textContent = cfg.mhk ? "Clave guardada." : "Falta la clave: sin ella nadie puede conectarse.";
    $("fk-save").onclick = () => { const v = $("fk-key").value.trim(); if (v.length < 80 || v.length > 120) { $("fk-st").textContent = "Esa clave no parece válida."; return; } cfg.mhk = v; saveCfg(); $("fk-st").textContent = "Clave guardada."; };
  } else if ($("fs-code")) {
    $("fs-code").value = (cfg.fs && cfg.fs.code) || slug(CONFIG.SALA); $("fs-go").onclick = fsMove;
    hubKey().then((k) => { $("fs-pub").textContent = k.pub; $("fs-copy").onclick = async () => { try { await navigator.clipboard.writeText(k.pub); $("fs-copy").textContent = "Copiada"; setTimeout(() => ($("fs-copy").textContent = "Copiar clave"), 1500); } catch (e) {} }; });
    if (cfg.fs && cfg.fs.on) fsSt("Activo: la música, los videos y los estados están en el servidor de archivos «" + cfg.fs.code + "».");
  }
  setPill(false, "Cerrado"); render(); purge(false);
  if (!KV.ok()) showErr("Este navegador no deja guardar datos. No cierres ni recargues la página.");
  if (!ZP_OLD && !Object.keys(users).length) { const p = $("mig-panel"); p.hidden = false; p.append(migrateButton("Traer los datos del servidor anterior", "servidor", () => location.reload(), true)); return; }
  /* se abre solo al cargar la pagina; espera a que cargue PeerJS */
  for (let i = 0; i < 40 && typeof Peer === "undefined"; i++) await new Promise((r) => setTimeout(r, 500));
  if (!peer && !closing) openServer();
})();

/* ---------- QR del enlace de la sala ---------- */
function qrCanvas(text, px) {
  const q = new QRCodeLib.QRCode(-1, QRCodeLib.ECL.M); q.addData(unescape(encodeURIComponent(text))); q.make();
  const n = q.getModuleCount(), quiet = 3, cell = Math.max(2, Math.floor(px / (n + quiet * 2))), size = cell * (n + quiet * 2);
  const c = document.createElement("canvas"); c.width = c.height = size; c.style.cssText = "max-width:100%;height:auto;border-radius:12px";
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, size, size); x.fillStyle = "#0b1f1b";
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
  return c;
}

function movedHub() {
  document.querySelectorAll(".view").forEach((v) => (v.hidden = true));
  document.body.append(h("div", { class: "view on", style: "display:grid;place-items:center;text-align:center;padding:24px" }, h("div", { style: "display:grid;gap:12px;justify-items:center;max-width:340px" },
    h("h1", { style: "margin:0;font-size:1.3rem" }, "Este servidor se mudó"), h("p", { class: "hint" }, "Ábrelo en la nueva dirección:"), h("div", { class: "panel mono", style: "font-size:.85rem;word-break:break-all" }, ZP.nuevo + "/servidor.html"),
    h("button", { class: "btn", type: "button", onclick: () => { location.href = ZP.nuevo + "/servidor.html"; } }, "Abrir"))));
}


/* ---------- respaldo: guarda todo lo del servidor en un archivo y lo vuelve a cargar ---------- */
async function backupExport(withMedia) {
  const st = $("bk-st"); st.textContent = "Preparando el respaldo…"; const keys = await KV.keys(), parts = ['{"v":1,"at":' + Date.now() + ',"media":' + !!withMedia + ',"kv":{']; let first = true, n = 0;
  for (const k of keys) {
    if (typeof k !== "string") continue; if (!withMedia && (k.startsWith("blob:") || k.startsWith("med:") || k.startsWith("cb:"))) continue;
    const v = await KV.get(k); if (v == null) continue; parts.push((first ? "" : ",") + JSON.stringify(k) + ":" + JSON.stringify(v)); first = false; n++;
  }
  parts.push("}}"); const blob = new Blob(parts, { type: "application/json" }), a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "respaldo-zeply-" + new Date().toISOString().slice(0, 10) + (withMedia ? "-completo" : "") + ".json"; document.body.append(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 4000);
  st.textContent = "Respaldo listo: " + n + " registros (" + Math.round(blob.size / 1e5) / 10 + " MB). Guárdalo en un lugar privado: incluye las claves del servidor.";
}
async function backupImport(file) {
  const st = $("bk-st");
  try {
    st.textContent = "Leyendo el archivo…"; const d = JSON.parse(await file.text()); if (!d || d.v !== 1 || !d.kv || typeof d.kv !== "object") throw new Error("formato");
    const ks = Object.keys(d.kv); if (!ks.includes("users")) throw new Error("sin cuentas");
    if (!confirm("Esto reemplaza los datos actuales del servidor (" + ks.length + " registros). ¿Continuar?")) { st.textContent = "Cancelado."; return; }
    let i = 0; for (const k of ks) { await KV.set(k, d.kv[k]); if (++i % 50 === 0) st.textContent = "Cargando… " + i + "/" + ks.length; }
    st.textContent = "Listo. Recargando…"; setTimeout(() => location.reload(), 1200);
  } catch (e) { st.textContent = "No se pudo cargar el respaldo: " + (e && e.message === "formato" ? "el archivo no es un respaldo de Zeply." : e && e.message === "sin cuentas" ? "no tiene cuentas." : "archivo dañado."); }
}
$("bk-light").onclick = () => backupExport(false); $("bk-full").onclick = () => backupExport(true);
$("bk-file").onchange = () => { const f = $("bk-file").files[0]; $("bk-file").value = ""; if (f) backupImport(f); };
