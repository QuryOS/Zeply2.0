/* Estados: historias de 24 horas (texto con color o foto). Se envian cifradas a cada contacto; nadie mas las ve. */
const ST = { mine: [], from: {} };
const ST_MS = 24 * 3600e3;
const ST_BG = ["#2b7de9", "#8e44ad", "#e1306c", "#e67e22", "#16a085", "#34495e", "#c0392b", "#27ae60"];
const ST_FONTS = [{ id: "n", n: "Normal", f: "" }, { id: "pac", n: "Pacifico", f: "Pacifico" }, { id: "lob", n: "Lobster", f: "Lobster" }, { id: "beb", n: "Bebas Neue", f: "Bebas Neue" }, { id: "per", n: "Permanent Marker", f: "Permanent Marker" }, { id: "pla", n: "Playfair Display", f: "Playfair Display" }, { id: "cou", n: "Courier Prime", f: "Courier Prime" }, { id: "dan", n: "Dancing Script", f: "Dancing Script" }, { id: "osw", n: "Oswald", f: "Oswald" }, { id: "cav", n: "Caveat", f: "Caveat" }, { id: "rig", n: "Righteous", f: "Righteous" }];
const stFontCss = (id) => { const f = ST_FONTS.find((x) => x.id === id); return f && f.f ? '"' + f.f + '", system-ui, sans-serif' : ""; };
let stFontsOn = false;
function stFontsLoad() { if (stFontsOn) return; stFontsOn = true; try { document.head.append(h("link", { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Pacifico&family=Lobster&family=Bebas+Neue&family=Permanent+Marker&family=Playfair+Display:wght@700&family=Courier+Prime:wght@700&family=Dancing+Script:wght@700&family=Oswald:wght@600&family=Caveat:wght@700&family=Righteous&display=swap" })); } catch (e) {} }
const stSave = () => KV.set("stories", { mine: ST.mine, from: ST.from });
async function stLoad() { const d = (await KV.get("stories")) || {}; ST.mine = d.mine || []; ST.from = d.from || {}; stPurge(true); }
function stPurge(silent) {
  const lim = Date.now() - ST_MS; let ch = false;
  const n0 = ST.mine.length; ST.mine = ST.mine.filter((s) => s.ts > lim); if (ST.mine.length !== n0) ch = true;
  for (const u of Object.keys(ST.from)) { const a = ST.from[u].filter((s) => s.ts > lim); if (a.length !== ST.from[u].length) ch = true; if (a.length) ST.from[u] = a; else delete ST.from[u]; }
  if (ch) { stSave(); if (!silent && S.view === "list") paintStrip(); }
}
setInterval(() => stPurge(false), 60000);
const stAgo = (ts) => { const m = Math.max(0, Math.round((Date.now() - ts) / 60000)); return m < 1 ? "ahora" : m < 60 ? "hace " + m + " min" : "hace " + Math.floor(m / 60) + " h"; };
const stPayload = (s) => ({ k: "story", id: s.id, ts: s.ts, kind: s.kind, text: s.text || "", bg: s.bg || "", mime: s.mime || "", data: s.data || "", cap: s.cap || "", font: s.font || "", dur: s.dur || 0, mk: s.mk || "", n: s.n || 0, poster: s.poster || "" });
const stTargets = () => privTargets("stories");
function stPublish(s) {
  const st = Object.assign({ id: rid(), ts: Date.now(), views: {} }, s); ST.mine.push(st); stSave();
  const pl = stPayload(st); stTargets().forEach((u) => sendRaw(u, pl)); return st;
}
function stDelete(id) {
  const gone = ST.mine.find((s) => s.id === id); if (gone && gone.kind === "vid") hubSend({ t: "mdel", id }); ST.mine = ST.mine.filter((s) => s.id !== id); stSave(); stTargets().forEach((u) => sendRaw(u, { k: "storydel", id }));
}
/* al hacer amistad nueva se le manda lo que sigue vigente */
function stSendActiveTo(uid) { if (!privAllows("stories", uid)) return; ST.mine.forEach((s) => sendRaw(uid, stPayload(s))); }
/* recibir */
function stHandle(env, p) {
  const u = env.from;
  if (p.k === "story") {
    if (!S.contacts[u]) return;
    const ts = Math.min(+p.ts || env.ts, Date.now()); if (Date.now() - ts > ST_MS) return;
    if (p.kind !== "text" && p.kind !== "img" && p.kind !== "vid") return;
    if (p.kind === "vid" && (!/^video\/(webm|mp4)$/.test(p.mime) || typeof p.mk !== "string" || p.mk.length > 60 || !((p.n | 0) >= 1 && (p.n | 0) <= 16) || String(p.poster || "").length > 60000)) return;
    if (typeof p.id !== "string" || p.id.length > 40 || String(p.data || "").length > 500000) return;
    const a = (ST.from[u] = ST.from[u] || []); if (a.some((x) => x.id === p.id)) return;
    a.push({ id: p.id, ts, kind: p.kind, text: String(p.text || "").slice(0, 400), bg: /^#[0-9a-f]{6}$/i.test(p.bg || "") ? p.bg : ST_BG[0], mime: p.kind === "vid" ? p.mime : p.mime === "image/png" ? "image/png" : "image/jpeg", data: p.kind === "img" ? String(p.data || "") : "", cap: String(p.cap || "").slice(0, 200), font: ST_FONTS.some((f) => f.id === p.font) ? p.font : "", dur: p.kind === "vid" ? Math.min(+p.dur || 0, 65) : 0, mk: p.kind === "vid" ? p.mk : "", n: p.kind === "vid" ? p.n | 0 : 0, poster: p.kind === "vid" ? String(p.poster || "") : "", seen: false });
    a.sort((x, y) => x.ts - y.ts); stSave(); if (S.view === "list") paintStrip(); return;
  }
  if (p.k === "storydel") { if (ST.from[u]) { ST.from[u] = ST.from[u].filter((x) => x.id !== p.id); if (!ST.from[u].length) delete ST.from[u]; stSave(); if (S.view === "list") paintStrip(); } return; }
  if (p.k === "storyview") { const s = ST.mine.find((x) => x.id === p.id); if (s && S.contacts[u]) { s.views = s.views || {}; if (!s.views[u]) { s.views[u] = Date.now(); stSave(); if (S.stv) S.stv.refreshFoot(); } } }
}

/* ---------- superposiciones con boton Atras de Android ---------- */
function openOverlay(el, onClose) {
  history.pushState({ v: "ov" }, ""); S.ov = { el, onClose, prev: S.ov }; document.body.append(el);
}
function closeOverlay() { if (S.ov) history.back(); }
function teardownOverlay() { const o = S.ov; if (!o) return; S.ov = o.prev || null; o.el.remove(); try { o.onClose && o.onClose(); } catch (e) {} }

/* ---------- franja de estados en la lista ---------- */
function paintStrip() {
  const bar = S.ui.strip; if (!bar) return;
  const sg = [S.me.name, S.me.surname, (S.me.avatar || "").length, ST.mine.length, Object.keys(ST.from).map((u) => { const c = S.contacts[u], l = ST.from[u]; return c && l.length ? [u, c.name, (c.avatar || "").length, l.some((s) => !s.seen), l[l.length - 1].ts].join(":") : ""; }).join(",")].join("|");
  if (sg === S.stripSig && bar.firstChild) return; S.stripSig = sg;
  const keep = bar.scrollLeft; bar.textContent = "";
  const tile = (label, av, ring, onclick, plus) => h("div", { class: "st-tile" },
    h("button", { class: "st-av", "aria-label": label, onclick }, h("span", { class: "ringw " + ring }, av), plus ? h("span", { class: "st-plus", onclick: (e) => { e.stopPropagation(); stNewSheet(); } }, ico("plus")) : null),
    h("span", { class: "st-lb" }, label));
  const me = S.me;
  bar.append(tile("Mi estado", avatarEl({ name: me.name, surname: me.surname, avatar: me.avatar, id: me.id }, "av"), ST.mine.length ? "new" : "none", () => (ST.mine.length ? stOpen("me") : stNewSheet()), true));
  Object.keys(ST.from).map((u) => ({ u, c: S.contacts[u], list: ST.from[u] })).filter((x) => x.c && x.list.length)
    .map((x) => Object.assign(x, { unseen: x.list.some((s) => !s.seen), last: x.list[x.list.length - 1].ts }))
    .sort((a, b) => (b.unseen - a.unseen) || (b.last - a.last))
    .forEach((x) => bar.append(tile(x.c.name, avatarEl(x.c, "av"), x.unseen ? "new" : "seen", () => stOpen(x.u))));
  bar.scrollLeft = keep;
}

/* ---------- elegir tipo ---------- */
function stNewSheet() {
  sheet([{ label: "Estado de texto", fn: () => stCreateText() }, { label: "Estado con foto", fn: () => stPickPhoto() }, { label: "Estado con video", fn: () => stPickVideo() }]);
}
function stPickPhoto() {
  const inp = h("input", { type: "file", accept: "image/*", style: "display:none" });
  inp.onchange = async () => {
    const f = inp.files[0]; inp.remove(); if (!f) return;
    try {
      let q = 0.74, max = 1080, r;
      for (let i = 0; i < 4; i++) { r = await resizeImage(f, max, q); if (r.dataUrl.length * 0.75 < 160000) break; q -= 0.1; max -= 180; }
      stCreatePhoto(r.dataUrl);
    } catch (e) { toast("No se pudo abrir la foto."); }
  };
  document.body.append(inp); inp.click();
}

/* ---------- crear: texto ---------- */
function stCreateText() {
  let bi = Math.floor(Math.random() * ST_BG.length);
  const ta = h("textarea", { class: "stc-ta", placeholder: "Escribe tu estado", maxlength: 280, rows: 1, "aria-label": "Texto del estado" });
  const fit = () => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; ta.style.fontSize = ta.value.length > 120 ? "1.3rem" : ta.value.length > 50 ? "1.7rem" : "2.1rem"; };
  const send = h("button", { class: "stc-send", "aria-label": "Publicar", disabled: true }, icon("send"));
  const sw = h("button", { class: "stc-sw", "aria-label": "Cambiar color" });
  const ov = h("div", { class: "stc" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), h("span", { class: "stc-n" }, "Lo verán " + stTargets().length + " contactos por 24 horas"), sw),
    h("div", { class: "stc-mid" }, ta), h("div", { class: "stc-foot" }, send));
  let fi = 0; stFontsLoad(); const fb = h("button", { class: "stc-fn", type: "button", "aria-label": "Cambiar tipografía" }, "Aa"); ov.querySelector(".stc-top").append(fb);
  const paintF = () => { const f = ST_FONTS[fi]; ta.style.fontFamily = stFontCss(f.id); fb.style.fontFamily = stFontCss(f.id); fb.title = f.n; };
  fb.onclick = () => { fi = (fi + 1) % ST_FONTS.length; paintF(); fit(); }; paintF();
  const paint = () => { ov.style.background = ST_BG[bi]; sw.style.background = ST_BG[(bi + 1) % ST_BG.length]; };
  sw.onclick = () => { bi = (bi + 1) % ST_BG.length; paint(); }; paint();
  ta.oninput = () => { fit(); send.disabled = !ta.value.trim(); };
  send.onclick = () => { const t = ta.value.trim(); if (!t) return; stPublish({ kind: "text", text: t, bg: ST_BG[bi], font: ST_FONTS[fi].id }); closeOverlay(); toast("Estado publicado."); if (S.view === "list") paintStrip(); };
  openOverlay(ov, () => { if (S.view === "list") paintStrip(); }); setTimeout(() => ta.focus(), 250);
}
/* ---------- crear: foto ---------- */
function stCreatePhoto(dataUrl) {
  const cap = h("input", { class: "stc-cap", type: "text", placeholder: "Añade un texto (opcional)", maxlength: 120, "aria-label": "Texto de la foto" });
  const send = h("button", { class: "stc-send", "aria-label": "Publicar" }, icon("send"));
  const ov = h("div", { class: "stc photo" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), h("span", { class: "stc-n" }, "Lo verán " + stTargets().length + " contactos por 24 horas")),
    h("img", { class: "stc-img", src: dataUrl, alt: "Vista previa" }), h("div", { class: "stc-foot" }, cap, send));
  send.onclick = () => { stPublish({ kind: "img", mime: "image/jpeg", data: dataUrl.split(",")[1], cap: cap.value.trim() }); closeOverlay(); toast("Estado publicado."); };
  openOverlay(ov, () => { if (S.view === "list") paintStrip(); });
}

/* ---------- ver ---------- */
function stOpen(owner) {
  const mine = owner === "me", list = (mine ? ST.mine : ST.from[owner] || []).slice().sort((a, b) => a.ts - b.ts);
  if (!list.length) return;
  let i = mine ? 0 : Math.max(0, list.findIndex((s) => !s.seen));
  const c = mine ? S.me : S.contacts[owner];
  const bars = list.map(() => h("div", { class: "stv-seg" }, h("i")));
  const stage = h("div", { class: "stv-stage" }), time = h("span", { class: "stv-time" });
  const eyeN = h("span", null, "0"), likeN = h("span", null, "0"), sunN = h("span", null, "0"), foot = h("div", { class: "stv-foot" + (mine ? "" : " vw") });
  let heartSync = () => {};
  const ov = h("div", { class: "stv" }, stage, h("div", { class: "stv-top" }, h("div", { class: "stv-bars" }, bars),
    h("div", { class: "stv-head" }, avatarEl({ name: c.name, surname: c.surname, avatar: c.avatar, id: c.id }, "av sm"), h("div", { class: "stv-who" }, h("b", null, mine ? "Mi estado" : fullName(c)), time), h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")))), foot);
  let vready = true, vtok = 0, vurl = "";
  let t0 = 0, acc = 0, dur = 5000, raf = 0, paused = false, holdT = 0, held = false, sy = 0, dead = false;
  const cur = () => list[i];
  const step = (now) => {
    if (dead) return; if (!t0) t0 = now; const vd = stage._v; if (vd) { if (paused && !vd.paused) vd.pause(); else if (!paused && vd.paused && !vd.ended && vd.readyState > 2) vd.play().catch(() => {}); }
    if (!paused && vready) { acc += now - t0; } t0 = now;
    bars[i].firstChild.style.transform = "scaleX(" + Math.min(1, acc / dur) + ")";
    if (acc >= dur) return next(); raf = requestAnimationFrame(step);
  };
  const refreshFoot = () => { const s = cur(); if (mine && s) { eyeN.textContent = Object.keys(s.views || {}).length; likeN.textContent = Object.keys(s.likes || {}).length; sunN.textContent = Object.keys(s.suns || {}).length; } };
  const show = () => {
    cancelAnimationFrame(raf); const s = cur(); acc = 0; t0 = 0; vtok++; stage._v = null; if (vurl) { URL.revokeObjectURL(vurl); vurl = ""; } stage.textContent = ""; stage.classList.remove("in"); void stage.offsetWidth; stage.classList.add("in");
    bars.forEach((b, k) => { b.firstChild.style.transform = "scaleX(" + (k < i ? 1 : 0) + ")"; });
    time.textContent = stAgo(s.ts);
    if (s.kind === "text") { stage.style.background = s.bg; dur = 5000; stFontsLoad(); const t = h("div", { class: "stv-text" }, linkify(s.text)); if (s.font) t.style.fontFamily = stFontCss(s.font); t.style.fontSize = s.text.length > 120 ? "1.35rem" : s.text.length > 50 ? "1.8rem" : "2.2rem"; stage.append(t); }
    else if (s.kind === "vid") {
      stage.style.background = "#000"; vready = false; dur = ((s.dur || 30) + 20) * 1000;
      if (s.poster) stage.append(h("img", { class: "stv-img", src: "data:image/jpeg;base64," + s.poster, alt: "" }));
      const sp = h("div", { class: "stv-wait" }, "0%"); stage.append(sp); const mySid = s.id, my = ++vtok;
      stvFetch(owner === "me" ? S.me.id : owner, s, (pc) => { if (my === vtok) sp.textContent = pc + "%"; }).then((f) => {
        if (my !== vtok || dead) return; if (!f) { sp.textContent = "No se pudo cargar"; return; }
        vurl = URL.createObjectURL(f.blob); const vd = h("video", { class: "stv-img", src: vurl, autoplay: true, playsinline: true, loop: false }); vd.onloadedmetadata = () => { dur = Math.max(2000, (isFinite(vd.duration) && vd.duration > 0 ? vd.duration : s.dur || 10) * 1000); acc = 0; t0 = 0; vready = true; sp.remove(); stage.querySelectorAll("img.stv-img").forEach((x) => x.remove()); };
        vd.onended = () => { if (my === vtok && !dead) next(); }; stage._v = vd; stage.append(vd); vd.play().catch(() => {});
      });
      if (s.cap) stage.append(h("div", { class: "stv-cap" }, s.cap));
    }
    else { stage.style.background = "#000"; dur = 7000; stage.append(h("img", { class: "stv-img", src: "data:" + s.mime + ";base64," + s.data, alt: "Estado" })); if (s.cap) stage.append(h("div", { class: "stv-cap" }, s.cap)); }
    if (!mine) { s.seen = true; stSave(); if (!s.vsent) { s.vsent = true; sendRaw(owner, { k: "storyview", id: s.id }); } }
    refreshFoot(); heartSync(); raf = requestAnimationFrame(step);
  };
  const next = () => { if (i < list.length - 1) { i++; show(); } else closeOverlay(); };
  const prev = () => { if (i > 0) i--; show(); };
  if (mine) {
    foot.append(h("button", { class: "stv-eye", "aria-label": "Quién lo vio", onclick: () => { paused = true; const s = cur(), v = Object.entries(s.views || {}).sort((a, b) => b[1] - a[1]);
        sheet(v.length ? v.map(([u, ts]) => ({ label: fullName(S.contacts[u]) + " · " + fmtHM(ts), fn: () => {} })) : [{ label: "Nadie lo ha visto todavía", fn: () => {} }]); const w = setInterval(() => { if (!document.querySelector(".sheet")) { paused = false; clearInterval(w); } }, 300); } }, ico("eye"), eyeN),
      h("button", { class: "stv-like", "aria-label": "Quién le dio corazón", onclick: () => { paused = true; const s = cur(), v = Object.keys(s.likes || {});
        sheet(v.length ? v.map((u) => ({ label: fullName(S.contacts[u]), fn: () => {} })) : [{ label: "Nadie le ha dado corazón todavía", fn: () => {} }]); const w = setInterval(() => { if (!document.querySelector(".sheet")) { paused = false; clearInterval(w); } }, 300); } }, ico("heart"), likeN),
      h("button", { class: "stv-like", "aria-label": "Quién le dio girasol", onclick: () => { paused = true; const s = cur(), v = Object.keys(s.suns || {});
        sheet(v.length ? v.map((u) => ({ label: fullName(S.contacts[u]), fn: () => {} })) : [{ label: "Nadie le ha dado girasol todavía", fn: () => {} }]); const w = setInterval(() => { if (!document.querySelector(".sheet")) { paused = false; clearInterval(w); } }, 300); } }, sunImg(), sunN),
      h("button", { class: "stv-del", "aria-label": "Eliminar estado", onclick: () => { paused = true; sheet([{ label: "Eliminar este estado", danger: true, confirm: true, fn: () => { const id = cur().id; stDelete(id); list.splice(i, 1); if (!list.length) { closeOverlay(); return; } bars.pop().remove(); if (i >= list.length) i = list.length - 1; show(); } }]); const w = setInterval(() => { if (!document.querySelector(".sheet")) { paused = false; clearInterval(w); } }, 300); } }, ico("trash")),
      h("button", { class: "stv-add", "aria-label": "Nuevo estado", onclick: () => { closeOverlay(); setTimeout(stNewSheet, 120); } }, ico("plus")));
  }
  if (!mine) {
    const hb = h("button", { class: "stv-heart", "aria-label": "Me gusta", onclick: (e) => { e.stopPropagation(); const s = cur(); s.liked = !s.liked; stSave(); sendRaw(owner, { k: "heart", t: "story", id: s.id, on: !!s.liked }); heartSync(); } }, ico("heart"));
    const sb = h("button", { class: "stv-heart sun", "aria-label": "Dar girasol", onclick: (e) => { e.stopPropagation(); const s = cur(); s.sunned = !s.sunned; stSave(); sendRaw(owner, { k: "heart", t: "story", id: s.id, on: !!s.sunned, s: 1 }); heartSync(); } }, sunImg());
    heartSync = () => { hb.classList.toggle("on", !!cur().liked); sb.classList.toggle("on", !!cur().sunned); }; foot.append(hb, sb);
  }
  const area = h("div", { class: "stv-tap" });
  area.addEventListener("pointerdown", (e) => { sy = e.clientY; held = false; clearTimeout(holdT); holdT = setTimeout(() => { held = true; paused = true; ov.classList.add("hold"); }, 220); });
  area.addEventListener("pointerup", (e) => {
    clearTimeout(holdT); const dy = e.clientY - sy; ov.classList.remove("hold");
    if (held) { paused = false; held = false; if (dy > 90) closeOverlay(); return; }
    if (dy > 90) { closeOverlay(); return; }
    const r = area.getBoundingClientRect(); if (e.clientX - r.left < r.width * 0.33) prev(); else next();
  });
  area.addEventListener("pointercancel", () => { clearTimeout(holdT); paused = false; held = false; ov.classList.remove("hold"); });
  area.addEventListener("contextmenu", (e) => e.preventDefault());
  ov.insertBefore(area, ov.querySelector(".stv-top"));
  S.stv = { refreshFoot };
  openOverlay(ov, () => { dead = true; vtok++; if (vurl) URL.revokeObjectURL(vurl); cancelAnimationFrame(raf); clearTimeout(holdT); S.stv = null; if (S.view === "list") paintStrip(); });
  show();
}

/* ---------- estado con video (hasta 1 minuto, se guarda cifrado en el servidor 24 horas) ---------- */
const STV = {};
async function stvFetch(uid, s, onp) {
  if (STV[s.id]) return STV[s.id];
  const parts = []; let n = s.n || 1;
  for (let i = 0; i < n; i++) {
    const r = await hubReq({ t: "bget", uid, id: s.id, i, to: 45000 }); if (!Array.isArray(r) || !r[0]) return null;
    parts.push(r[0].d); n = r[0].n || n; onp && onp(Math.round(((i + 1) / n) * 100));
  }
  try {
    const bytes = fromB64(parts.join("")), key = await crypto.subtle.importKey("raw", fromB64(s.mk), "AES-GCM", false, ["decrypt"]);
    const f = { blob: new Blob([await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12))], { type: s.mime }) };
    STV[s.id] = f; return f;
  } catch (e) { return null; }
}
function stPickVideo() {
  if (!S.hubOk) { toast("Necesitas conexión con el servidor para subir un video."); return; }
  const inp = h("input", { type: "file", accept: "video/*", style: "display:none" });
  inp.onchange = () => { const f = inp.files[0]; inp.remove(); if (f) stCreateVideo(f); };
  document.body.append(inp); inp.click();
}
function stCreateVideo(file) {
  const msg = h("div", { class: "stc-n" }, "Preparando el video… 0%"), ov = h("div", { class: "stc photo" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cancelar", onclick: () => { dead = true; closeOverlay(); } }, icon("close")), msg));
  let dead = false; openOverlay(ov);
  compressVideo(file, (p) => { msg.textContent = "Preparando el video… " + Math.round(p * 100) + "%"; }, { maxd: 60, side: 480, vbps: 520000, cap: 6500000 }).then((r) => {
    if (dead) return;
    const url = URL.createObjectURL(new Blob([fromB64(r.data)], { type: r.mime }));
    const cap = h("input", { class: "stc-cap", type: "text", placeholder: "Añade un texto (opcional)", maxlength: 120, "aria-label": "Texto del video" });
    const send = h("button", { class: "stc-send", "aria-label": "Publicar" }, icon("send"));
    ov.append(h("video", { class: "stc-img", src: url, autoplay: true, loop: true, playsinline: true, muted: true }), h("div", { class: "stc-foot" }, cap, send)); msg.textContent = "Lo verán " + stTargets().length + " contactos por 24 horas · " + Math.round(r.dur) + " s";
    send.onclick = async () => {
      if (send.disabled) return; if (!S.hubOk) { toast("Sin conexión con el servidor."); return; } send.disabled = true; cap.disabled = true;
      try {
        const id = rid(), kb = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12)), key = await crypto.subtle.importKey("raw", kb, "AES-GCM", false, ["encrypt"]);
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, fromB64(r.data))), all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
        const enc = toB64(all), n = Math.ceil(enc.length / 600000);
        if (n > 16) throw new Error("largo");
        for (let i = 0; i < n; i++) {
          const rr = await hubReq({ t: "bput", id, i, n, d: enc.slice(i * 600000, (i + 1) * 600000), meta: i === 0 ? { mime: r.mime, kind: "story", dur: r.dur } : undefined, to: 45000 });
          if (!Array.isArray(rr) || rr[0] !== 1) throw new Error("subida"); msg.textContent = "Subiendo… " + Math.round(((i + 1) / n) * 100) + "%";
        }
        stPublish({ id, kind: "vid", mime: r.mime, dur: r.dur, mk: toB64(kb), n, poster: r.poster, cap: cap.value.trim() });
        URL.revokeObjectURL(url); closeOverlay(); toast("Estado publicado."); if (S.view === "list") paintStrip();
      } catch (e) { send.disabled = false; cap.disabled = false; msg.textContent = "No se pudo subir. Inténtalo otra vez."; }
    };
  }).catch((e) => { if (dead) return; closeOverlay(); toast(String(e && e.message) === "largo" ? "El video pesa demasiado. Prueba con uno más corto." : "No se pudo preparar el video."); });
}
