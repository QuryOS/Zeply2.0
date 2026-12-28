/* Fotos, videos y archivos de los chats: se suben cifrados al servidor de archivos y quien los recibe los baja al tocar o solos, segun Ajustes */
Object.assign(ICON, {
  dl: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
});
const CM_MIN = 100000; /* desde este tamano (base64) un archivo va al servidor; lo mas chico viaja dentro del mensaje */
const CM_KINDS = ["img", "video", "file"];
const cmRefOk = (r) => (r && typeof r === "object" && typeof r.u === "string" && r.u.length <= 40 && typeof r.id === "string" && r.id.length <= 40 && typeof r.mk === "string" && r.mk.length > 20 && r.mk.length < 60 && r.n >= 1 && r.n <= 16 ? { u: r.u, id: r.id, mk: r.mk, n: r.n | 0, sz: Math.max(0, Math.min(+r.sz || 0, 12e6)) } : null);
const cmThOk = (t) => (typeof t === "string" && t.length > 20 && t.length < 6000 && /^[A-Za-z0-9+\/=]+$/.test(t) ? t : "");
async function cmThumb(p) {
  try {
    const im = new Image(); im.src = "data:" + (p.mime || "image/jpeg") + ";base64," + p.data; await im.decode();
    const w = 32, hh = Math.max(8, Math.round((w * (im.naturalHeight || 3)) / (im.naturalWidth || 4))), c = document.createElement("canvas"); c.width = w; c.height = hh; c.getContext("2d").drawImage(im, 0, 0, w, hh);
    return c.toDataURL("image/jpeg", 0.5).split(",")[1];
  } catch (e) { return ""; }
}
/* sube el archivo y devuelve el mensaje sin los bytes, con la referencia; null = mandarlo dentro del mensaje como antes */
async function cmHost(p) {
  if (!S.fsCode || !S.hubOk || p.tmp || !CM_KINDS.includes(p.k) || typeof p.data !== "string" || p.data.length < CM_MIN) return null;
  try {
    const raw = fromB64(p.data), key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, raw)), bl = new Uint8Array(12 + ct.length); bl.set(iv); bl.set(ct, 12);
    const enc = toB64(bl), n = Math.ceil(enc.length / 600000); if (n > 16) return null;
    const id = rid(); if (enc.length > 900000) toast("Subiendo archivo…");
    for (let i = 0; i < n; i++) { const r = await hubReq({ t: "fput", id, i, n, d: enc.slice(i * 600000, (i + 1) * 600000), to: 45000 }); if (!Array.isArray(r) || r[0] !== 1) return null; }
    const wire = Object.assign({}, p); delete wire.data;
    wire.ref = { u: S.me.id, id, mk: toB64(new Uint8Array(await crypto.subtle.exportKey("raw", key))), n, sz: raw.length };
    if (p.k === "img") wire.th = await cmThumb(p);
    return wire;
  } catch (e) { return null; }
}
const CM_DL = {}, CM_UI = {};
async function cmFetch(m, cid) {
  if (m.data) return true; const rf = m.ref; if (!rf) return false;
  if (CM_DL[m.id]) return CM_DL[m.id];
  return (CM_DL[m.id] = (async () => {
    try {
      const parts = []; let n = rf.n;
      for (let i = 0; i < n; i++) {
        const r = await hubReq({ t: "fget", uid: rf.u, id: rf.id, i, to: 45000 });
        if (Array.isArray(r) && !r.length) { m.gone = 1; persist.msgs(cid); return false; }
        if (!Array.isArray(r) || !r[0]) return false;
        parts.push(r[0].d); n = r[0].n || n; if (CM_UI[m.id]) CM_UI[m.id](Math.round(((i + 1) / n) * 100));
      }
      const bytes = fromB64(parts.join("")), key = await crypto.subtle.importKey("raw", fromB64(rf.mk), "AES-GCM", false, ["decrypt"]);
      m.data = toB64(new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12)))); m.gone = 0; persist.msgs(cid); return true;
    } catch (e) { return false; } finally { delete CM_DL[m.id]; delete CM_UI[m.id]; }
  })());
}
/* descarga automatica segun Ajustes: por tipo, siempre / solo con Wi-Fi / nunca */
const CM_DEF = { img: "always", video: "wifi", file: "never" };
const cmMode = (k) => (S.me.adl && S.me.adl[k]) || CM_DEF[k];
function cmNet() { const c = navigator.connection; if (c && c.saveData) return "save"; return c && c.type === "cellular" ? "cell" : "wifi"; }
function cmAllowed(k) { const md = cmMode(k), net = cmNet(); return md === "always" ? net !== "save" : md === "wifi" && net === "wifi"; }
function cmAuto(cid, m) {
  if (!m || !m.ref || m.data || m.gone || m.tmp || !cmAllowed(m.k)) return;
  cmFetch(m, cid).then((ok) => { if (ok && S.view === "chat" && S.param === cid) paintMsgs(false); refreshUI(); });
}
/* lo que se muestra mientras el archivo no esta en este telefono */
function cmCard(m, cid, b) {
  const sz = m.ref ? m.ref.sz : m.size || 0, go = h("span", { class: "cm-go" }, ico("dl"), h("small", null, m.gone ? "No disponible" : fmtSize(sz)));
  const run = async (e) => {
    e.stopPropagation(); if (m.gone || CM_DL[m.id]) return;
    go.lastChild.textContent = "0%"; CM_UI[m.id] = (p) => { go.lastChild.textContent = p + "%"; };
    const ok = await cmFetch(m, cid);
    if (ok) { if (S.view === "chat" && S.param === cid) paintMsgs(false); } else { go.lastChild.textContent = m.gone ? "No disponible" : "Reintentar"; if (m.gone) refreshUI(); }
  };
  if (m.k === "file") {
    b.append(h("div", { class: "file" }, ico("file"), h("div", { style: "min-width:0" }, h("div", { style: "font-weight:600;overflow-wrap:anywhere" }, m.name || "Archivo"), h("div", { class: "hint" }, fmtSize(sz))), h("button", { class: "cm-btn", type: "button", "aria-label": "Descargar", onclick: run }, go)));
    return;
  }
  const w = m.w || 4, hh = m.h || 3, pic = m.k === "img" ? (m.th ? "data:image/jpeg;base64," + m.th : "") : m.poster ? (/^data:/.test(m.poster) ? m.poster : "data:image/jpeg;base64," + m.poster) : "";
  const box = h("div", { class: "cm-box", style: "aspect-ratio:" + Math.max(w, 1) + "/" + Math.max(hh, 1) + (pic ? ";background-image:url(" + pic + ")" : "") }, h("button", { class: "cm-btn big", type: "button", "aria-label": m.k === "video" ? "Descargar video" : "Descargar foto", onclick: run }, go));
  b.append(box); if (m.text) b.append(h("div", null, m.text));
}
/* almacenamiento: lo descargado por chat y el borrado de esas copias (siguen en el servidor hasta que vencen) */
function cmUsage() {
  const out = [];
  for (const cid of Object.keys(S.chats)) { let bytes = 0, n = 0; getMsgs(cid).forEach((m) => { if (m.ref && m.data) { bytes += Math.round(m.data.length * 0.75); n++; } }); if (n) out.push({ cid, bytes, n }); }
  return out.sort((a, b) => b.bytes - a.bytes);
}
const cmName = (cid) => (cid[0] === "g" ? (S.groups[cid.slice(2)] || {}).name : fullName(S.contacts[cid.slice(2)] || {})) || "Chat";
function cmClear(cids) { cids.forEach((cid) => { getMsgs(cid).forEach((m) => { if (m.ref && m.data) m.data = ""; }); persist.msgs(cid); }); refreshUI(); }
function cmStorage() {
  const paint = () => {
    const u = cmUsage(), tot = u.reduce((t, x) => t + x.bytes, 0);
    const rows = u.map((x) => h("button", { class: "set-row", type: "button", onclick: () => sheet([{ label: "Borrar los archivos de este chat", danger: true, confirm: true, fn: () => { cmClear([x.cid]); paint(); } }]) }, h("span", null, cmName(x.cid)), h("small", null, fmtSize(x.bytes)), ico("next")));
    body.textContent = ""; body.append(h("p", { class: "hint" }, "Descargado en este teléfono: " + fmtSize(tot)), rows.length ? h("div", { class: "set-list" }, rows) : h("p", { class: "hint" }, "No hay archivos descargados."), rows.length ? h("button", { class: "btn", type: "button", onclick: () => sheet([{ label: "Borrar todo lo descargado", danger: true, confirm: true, fn: () => { cmClear(u.map((x) => x.cid)); paint(); } }]) }, "Borrar todo lo descargado") : null);
  };
  const body = h("div", { class: "sk-body pk" });
  openOverlay(h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), h("span", { class: "stc-n" }, "Almacenamiento")), body)); paint();
}
const CM_LABEL = { always: "Siempre", wifi: "Solo con Wi-Fi", never: "Nunca" };
function cmSettingsRows(row, redo) {
  const one = (k, t) => row(t, CM_LABEL[cmMode(k)], () => sheet(Object.keys(CM_LABEL).map((v) => ({ label: CM_LABEL[v], fn: () => { S.me.adl = Object.assign({}, S.me.adl, { [k]: v }); persist.me(); redo(); } }))));
  return [one("img", "Fotos"), one("video", "Videos"), one("file", "Archivos"), row("Almacenamiento", fmtSize(cmUsage().reduce((t, x) => t + x.bytes, 0)), cmStorage)];
}
