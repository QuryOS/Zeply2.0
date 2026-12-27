/* Muro: publicaciones con foto y texto. Reacciones y comentarios los cuenta el servidor, asi que todos ven los mismos numeros. */
Object.assign(ICON, {
  feed: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="17" height="16" rx="3"/><path d="M7 9h10M7 13h6"/></svg>',
  chat2: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z"/></svg>',
  imgadd: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 9"/></svg>',
});
const WP = { mine: [], from: {}, ok: false }, WS = {}, WPT = {}, WP_MAX = 40;
/* fondos de color para publicaciones solo de texto (el id viaja, el color lo pone cada telefono) */
const WP_BGS = [["", ""], ["a", "#2b7de9"], ["b", "#8e44ad"], ["c", "#e1306c"], ["d", "#e67e22"], ["e", "#16a085"], ["f", "#34495e"], ["g", "#c0392b"], ["h", "#27ae60"], ["g1", "linear-gradient(135deg,#f093fb,#f5576c)"], ["g2", "linear-gradient(135deg,#4facfe,#00f2fe)"], ["g3", "linear-gradient(135deg,#fa709a,#fee140)"], ["g4", "linear-gradient(135deg,#30cfd0,#330867)"]];
const wpBgCss = (id) => (WP_BGS.find((x) => x[0] === id) || ["", ""])[1];
async function wpLoad() { if (WP.ok) return; const d = (await KV.get("wp")) || {}; WP.mine = d.mine || []; WP.from = d.from || {}; WP.ok = true; }
const wpSave = () => KV.set("wp", { mine: WP.mine, from: WP.from });
const wpPayload = (x) => ({ k: "wpost", id: x.id, ts: x.ts, text: x.text || "", img: x.img || "", w: x.w || 0, h: x.h || 0, bg: x.bg || "", font: x.font || "", vid: x.vid || null });
const wpDrop = (x) => { if (x && x.vid) hubSend({ t: "mdel", id: x.id }); };
async function wpAdd(o) {
  await wpLoad(); const x = Object.assign({ id: rid(), ts: Date.now() }, o); WP.mine.push(x);
  while (WP.mine.length > WP_MAX) { const old = WP.mine.sort((a, b) => a.ts - b.ts).shift(); wpDrop(old); privTargets("posts").forEach((u) => sendRaw(u, { k: "wpostdel", id: old.id })); }
  wpSave(); privTargets("posts").forEach((u) => sendSlow(u, () => wpPayload(x))); return x;
}
async function wpDel(id) { await wpLoad(); wpDrop(WP.mine.find((x) => x.id === id)); WP.mine = WP.mine.filter((x) => x.id !== id); wpSave(); privTargets("posts").forEach((u) => sendRaw(u, { k: "wpostdel", id })); }
async function wpSendAllTo(uid) { await wpLoad(); WP.mine.filter((x) => privAllows("posts", uid)).forEach((x) => sendSlow(uid, () => wpPayload(x))); }
async function wpHandle(env, p) {
  const u = env.from; if (!S.contacts[u]) return; await wpLoad();
  if (p.k === "wpostdel") { if (WP.from[u]) { WP.from[u] = WP.from[u].filter((x) => x.id !== p.id); wpSave(); wpRefresh(); } return; }
  if (typeof p.id !== "string" || p.id.length > 40) return;
  const img = typeof p.img === "string" && p.img.length < 330000 && /^[A-Za-z0-9+/=]*$/.test(p.img) ? p.img : "";
  const bg = WP_BGS.some((x) => x[0] === p.bg) ? p.bg : "", font = ST_FONTS.some((f) => f.id === p.font) ? p.font : "";
  const pv = p.vid; let vid = null;
  if (pv && typeof pv === "object" && /^video\/(webm|mp4)$/.test(pv.mime) && typeof pv.mk === "string" && pv.mk.length < 60 && (pv.n | 0) >= 1 && (pv.n | 0) <= 16 && typeof pv.poster === "string" && pv.poster.length < 60000 && /^[A-Za-z0-9+/=]*$/.test(pv.poster)) vid = { mime: pv.mime, dur: Math.min(+pv.dur || 0, 120), mk: pv.mk, n: pv.n | 0, poster: pv.poster };
  const text = String(p.text || "").slice(0, 1000); if (!text && !img && !vid) return;
  const a = (WP.from[u] = WP.from[u] || []); if (a.some((x) => x.id === p.id)) return;
  a.push({ id: p.id, ts: Math.min(+p.ts || Date.now(), Date.now()), text, img, w: +p.w || 0, h: +p.h || 0, bg, font, vid });
  if (a.length > WP_MAX) { a.sort((x, y) => x.ts - y.ts); a.shift(); }
  wpSave(); wpRefresh();
}

/* ---------- numeros del servidor ---------- */
const wsKey = (x) => x.uid + ":" + x.id;
async function wpStats(list, done) {
  const by = {}; list.forEach((x) => (by[x.uid] = by[x.uid] || []).push(x.id)); if (!S.hubOk) return; let ch = false;
  await Promise.all(Object.keys(by).map(async (u) => {
    if (Date.now() - (WPT[u] || 0) < 6000) return; WPT[u] = Date.now();
    const l = await hubReq({ t: "rstat", uid: u, ids: by[u].slice(0, 50) }); if (!Array.isArray(l)) return;
    l.forEach((r) => { const k = u + ":" + r.id, o = WS[k]; if (!o || JSON.stringify(o) !== JSON.stringify(r)) { WS[k] = r; ch = true; } });
  }));
  if (ch && done) done();
}
function wpReact(x, r) {
  const k = wsKey(x), e = (WS[k] = WS[k] || { id: x.id, rc: {}, mr: "", cc: 0 });
  if (e.mr) { e.rc[e.mr] = Math.max(0, (e.rc[e.mr] || 1) - 1); if (!e.rc[e.mr]) delete e.rc[e.mr]; }
  const nr = e.mr === r ? "" : r; e.mr = nr; if (nr) e.rc[nr] = (e.rc[nr] || 0) + 1;
  hubSend({ t: "rset", uid: x.uid, id: x.id, r: nr });
}
const wpTotal = (e) => Object.values((e && e.rc) || {}).reduce((a, b) => a + b, 0);

/* ---------- selector de reaccion (mantener presionado el boton) ---------- */
function wpPicker(btn, cur, cb) {
  const r = btn.getBoundingClientRect(), scrim = h("div", { class: "wp-scrim" });
  const bar = h("div", { class: "rxbar wp-rx" }, Object.keys(RX).map((k, i) => h("button", { class: "rxpick" + (cur === k ? " on" : ""), type: "button", "aria-label": RX[k].n, title: RX[k].n, style: "animation-delay:" + (0.03 + i * 0.04) + "s", onclick: () => { close(); cb(k); } }, rxIcon(k, true))));
  const close = () => { scrim.remove(); bar.remove(); }; scrim.onclick = close; document.body.append(scrim, bar);
  bar.style.top = Math.max(60, r.top - 64) + "px"; bar.style.left = Math.max(8, Math.min(innerWidth - bar.offsetWidth - 8, r.left)) + "px";
}

/* ---------- tarjeta de publicacion ---------- */
function wpCard(x, repaint) {
  const mine = x.uid === S.me.id, c = mine ? S.me : S.contacts[x.uid] || { name: "Alguien" }, e = WS[wsKey(x)] || { rc: {}, mr: "", cc: 0 }, tot = wpTotal(e);
  const top3 = Object.keys(e.rc).sort((a, b) => e.rc[b] - e.rc[a]).slice(0, 3).filter((k) => RX[k]);
  const head = h("div", { class: "wp-h" }, h("button", { class: "wp-au", type: "button", onclick: () => { if (!mine) go("profile", { t: "u", id: x.uid }); } }, avatarEl(c, "av sm"), h("div", { class: "md-t" }, h("b", null, mine ? "Tú" : fullName(c)), h("span", null, mdAgo(x.ts)))),
    mine ? h("button", { class: "md-mo", type: "button", "aria-label": "Más", onclick: () => sheet([{ label: "Eliminar publicación", danger: true, confirm: true, fn: async () => { await wpDel(x.id); repaint(); } }]) }, icon("more")) : null);
  const plain = !x.img && !x.vid && x.bg && x.text, body = plain ? h("div", { class: "wp-bgtx", style: "background:" + wpBgCss(x.bg) + (x.font ? ";font-family:" + stFontCss(x.font) : "") }, h("span", null, x.text)) : x.text ? h("p", { class: "wp-tx" }, linkify(x.text)) : null;
  if (plain && x.font) stFontsLoad();
  const src = x.img ? "data:image/jpeg;base64," + x.img : "", im = x.img ? h("img", { class: "wp-im", alt: "Foto de la publicación", src, loading: "lazy", style: x.w && x.h ? "aspect-ratio:" + x.w + "/" + x.h : "", onclick: () => lightbox(src) }) : x.vid ? h("button", { class: "wp-vid", type: "button", "aria-label": "Reproducir video", onclick: () => wpPlay(x) }, h("img", { alt: "Video", src: "data:image/jpeg;base64," + x.vid.poster }), h("span", { class: "pf-play" }, ico("play")), x.vid.dur ? h("small", null, Voice.fmt(x.vid.dur)) : null) : null;
  const sum = tot || e.cc ? h("div", { class: "wp-sum" }, h("span", { class: "wp-ic" }, top3.map((k) => rxIcon(k)), tot ? h("b", null, tot) : null), e.cc ? h("button", { type: "button", onclick: () => wpComments(x, repaint) }, e.cc + (e.cc === 1 ? " comentario" : " comentarios")) : null) : null;
  const rb = h("button", { class: "wp-a wp-rb" + (e.mr ? " on" : ""), type: "button", "aria-label": "Reaccionar" }, e.mr ? rxIcon(e.mr) : ico("heart"), h("span", null, e.mr ? RX[e.mr].n : "Reaccionar"));
  let t = 0, held = false;
  rb.addEventListener("pointerdown", () => { held = false; clearTimeout(t); t = setTimeout(() => { held = true; try { navigator.vibrate && navigator.vibrate(15); } catch (_) {} wpPicker(rb, e.mr, (k) => { wpReact(x, k); repaint(); }); }, 340); });
  ["pointerup", "pointerleave", "pointercancel"].forEach((n) => rb.addEventListener(n, () => clearTimeout(t)));
  rb.addEventListener("contextmenu", (ev) => ev.preventDefault());
  rb.addEventListener("click", () => { if (held) return; if (!S.hubOk) return toast("Sin conexión con el servidor."); wpReact(x, e.mr || "like"); repaint(); });
  const cb = h("button", { class: "wp-a", type: "button", onclick: () => wpComments(x, repaint) }, ico("chat2"), h("span", null, "Comentar"));
  return h("article", { class: "wp-card" }, head, plain ? null : body, im, plain ? body : null, sum, h("div", { class: "wp-acts2" }, rb, cb));
}
function wpComments(x, repaint) {
  const box = h("div", { class: "cm-sec" }), ov = h("div", { class: "sk-ed md-wp" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("back")), h("span", { class: "stc-n" }, "Comentarios")), h("div", { class: "wp-body" }, box));
  openOverlay(ov, () => { WPT[x.uid] = 0; wpStats([x], repaint); }); vComments(box, Object.assign({ wall: 1 }, x));
}

/* ---------- video del muro: se guarda cifrado en el servidor, igual que los estados con video ---------- */
async function wpPlay(x) {
  const v = x.vid, vd = h("video", { class: "pf-video", controls: true, playsinline: true }), msg = h("div", { class: "wp-ld" }, "Cargando video… 0%");
  const ov = h("div", { class: "pf-vov" }, h("button", { class: "stc-x pf-vx", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), msg, vd); let url = "", dead = false;
  openOverlay(ov, () => { dead = true; try { vd.pause(); } catch (e) {} if (url) URL.revokeObjectURL(url); });
  if (!S.hubOk) { msg.textContent = "Sin conexión con el servidor."; return; }
  const f = await stvFetch(x.uid, { id: x.id, n: v.n, mk: v.mk, mime: v.mime }, (pc) => { msg.textContent = "Cargando video… " + pc + "%"; });
  if (dead) return; if (!f) { msg.textContent = "No se pudo cargar el video."; return; }
  url = URL.createObjectURL(f.blob); vd.src = url; msg.remove(); vd.play().catch(() => {});
}
async function wpUpload(id, r, onp) {
  const kb = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12)), key = await crypto.subtle.importKey("raw", kb, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, fromB64(r.data))), all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
  const enc = toB64(all), n = Math.ceil(enc.length / 600000); if (n > 16) throw new Error("largo");
  for (let i = 0; i < n; i++) {
    const rr = await hubReq({ t: "bput", id, i, n, d: enc.slice(i * 600000, (i + 1) * 600000), meta: i === 0 ? { mime: r.mime, kind: "wall", dur: r.dur } : undefined, to: 45000 });
    if (!Array.isArray(rr) || rr[0] !== 1) throw new Error("subida"); onp && onp(Math.round(((i + 1) / n) * 100));
  }
  STV[id] = { blob: new Blob([fromB64(r.data)], { type: r.mime }) };
  return { mime: r.mime, dur: r.dur, mk: toB64(kb), n, poster: r.poster };
}

/* ---------- redactar ---------- */
function wpCompose(after, mode) {
  let img = null, vid = null, bg = "", font = "", busy = false; stFontsLoad();
  const ta = h("textarea", { id: "wp-text", rows: 6, maxlength: 1000, placeholder: "¿Qué estás pensando?", "aria-label": "Texto de la publicación" }), stage = h("div", { class: "wp-stage" }, ta), prev = h("div", { class: "wp-prev", hidden: true });
  const bgRow = h("div", { class: "wp-bgs", role: "group", "aria-label": "Color de fondo" }, WP_BGS.map(([id, css]) => h("button", { class: "wp-bgc", type: "button", "data-id": id, "aria-label": id ? "Fondo de color" : "Sin fondo", style: css ? "background:" + css : "", onclick: () => { bg = id; paint(); } }, id ? null : ico("close"))));
  const fontRow = h("div", { class: "wp-fonts", role: "group", "aria-label": "Tipografía" }, ST_FONTS.map((f) => h("button", { class: "wp-fc", type: "button", "data-id": f.id, style: f.f ? "font-family:" + stFontCss(f.id) : "", onclick: () => { font = f.id; paint(); } }, f.n)));
  const pub = h("button", { class: "stc-save", type: "button", onclick: async () => {
    const tx = ta.value.trim(); if (busy || (!tx && !img && !vid)) return toast("Escribe algo o añade una foto o un video."); busy = true; pub.disabled = true;
    try {
      const o = { text: tx };
      if (img) Object.assign(o, { img: img.d, w: img.w, h: img.h });
      else if (vid) { if (!S.hubOk) throw new Error("hub"); const id = rid(); o.id = id; o.vid = await wpUpload(id, vid, (pc) => { pub.textContent = "Subiendo " + pc + "%"; }); }
      else if (bg && tx) { o.bg = bg; o.font = font; }
      await wpAdd(o); closeOverlay(); toast("Publicado."); after && after();
    } catch (e) { busy = false; pub.disabled = false; pub.textContent = "Publicar"; toast(e && e.message === "hub" ? "Sin conexión con el servidor." : e && e.message === "largo" ? "El video pesa demasiado. Prueba con uno más corto." : "No se pudo publicar. Inténtalo otra vez."); }
  } }, "Publicar");
  function paint() {
    const plain = !img && !vid; stage.classList.toggle("col", plain && !!bg); stage.style.background = plain && bg ? wpBgCss(bg) : ""; ta.style.fontFamily = plain ? stFontCss(font) : "";
    bgRow.hidden = fontRow.hidden = !plain; bgRow.querySelectorAll(".wp-bgc").forEach((b) => b.classList.toggle("on", b.dataset.id === bg)); fontRow.querySelectorAll(".wp-fc").forEach((b) => b.classList.toggle("on", b.dataset.id === font));
    prev.hidden = plain; prev.replaceChildren(...(img ? [h("img", { alt: "Vista previa", src: "data:image/jpeg;base64," + img.d })] : vid ? [h("img", { alt: "Vista previa del video", src: "data:image/jpeg;base64," + vid.poster }), h("span", { class: "pf-play" }, ico("play"))] : []), ...(plain ? [] : [h("button", { class: "wp-rm", type: "button", "aria-label": "Quitar", onclick: () => { img = null; vid = null; paint(); } }, ico("close"))]));
  }
  const pickImg = () => { const inp = h("input", { type: "file", accept: "image/*", style: "display:none" }); document.body.append(inp);
    inp.onchange = async () => { const f = inp.files[0]; inp.remove(); if (!f) return; try { let q = 0.78, max = 1080, r; for (let i = 0; i < 4; i++) { r = await resizeImage(f, max, q); if (r.dataUrl.length < 300000) break; q -= 0.1; max -= 200; } img = { d: r.dataUrl.split(",")[1], w: r.w || 0, h: r.h || 0 }; vid = null; paint(); } catch (e) { toast("No se pudo abrir la foto."); } }; inp.click(); };
  const pickVid = () => { if (!S.hubOk) return toast("Necesitas conexión con el servidor para subir un video."); const inp = h("input", { type: "file", accept: "video/*", style: "display:none" }); document.body.append(inp);
    inp.onchange = async () => { const f = inp.files[0]; inp.remove(); if (!f) return; const msg = h("div", { class: "pf-prog" }, h("div", { class: "pf-prog-b" }, h("i")), h("span", null, "Preparando video…")); document.body.append(msg); const bar = msg.querySelector("i"), lb = msg.querySelector("span");
      try { const r = await compressVideo(f, (pc) => { bar.style.transform = "scaleX(" + pc + ")"; lb.textContent = "Preparando video… " + Math.round(pc * 100) + "%"; }, { maxd: 60, side: 480, vbps: 520000, cap: 6500000 }); msg.remove(); vid = r; img = null; paint(); }
      catch (e) { msg.remove(); toast(e && e.message === "largo" ? "El video es muy pesado. Elige uno más corto." : "No se pudo preparar el video."); } }; inp.click(); };
  openOverlay(h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), h("span", { class: "stc-n" }, "Nueva publicación"), pub), h("div", { class: "sk-body pk" }, stage, prev, bgRow, fontRow, h("div", { class: "wp-media" }, h("button", { class: "btn ghost", type: "button", onclick: pickImg }, ico("imgadd"), " Foto"), h("button", { class: "btn ghost", type: "button", onclick: pickVid }, ico("video"), " Video")))));
  paint(); if (mode === "img") setTimeout(pickImg, 60); else if (mode === "vid") setTimeout(pickVid, 60); else if (mode === "txt") { bg = "a"; paint(); }
}

/* ---------- el muro vive en el perfil ---------- */
let wpRepaint = null; const wpRefresh = () => wpRepaint && wpRepaint();
/* c: dueño del perfil; oldPosts/oldCard: publicaciones de texto antiguas, que se siguen mostrando */
function wpProfile(c, mine, oldPosts, oldCard) {
  const box = h("div", { class: "wp-feed pf" }), all = () => (mine ? WP.mine : WP.from[c.id] || []).map((x) => Object.assign({ uid: c.id }, x));
  function paint() {
    const items = all().map((x) => ({ ts: x.ts, el: () => wpCard(x, paint) })).concat((oldPosts || []).map((x) => ({ ts: x.ts, el: () => oldCard(x) }))).sort((a, b) => b.ts - a.ts);
    box.replaceChildren(...(items.length ? items.map((i) => i.el()) : [h("p", { class: "md-empty" }, mine ? "Aún no publicaste nada." : "Aún no hay publicaciones.")]));
  }
  const refresh = () => { paint(); wpStats(all(), paint); };
  wpRepaint = () => { if (box.isConnected) refresh(); };
  const go2 = (m) => () => wpCompose(() => wpRefresh(), m);
  const top = mine ? h("div", { class: "wp-comp2" }, avatarEl(S.me, "av sm"), h("button", { class: "wp-t", type: "button", onclick: go2("") }, "¿Qué estás pensando?"), h("button", { class: "wp-i", type: "button", "aria-label": "Publicar una foto", onclick: go2("img") }, ico("imgadd")), h("button", { class: "wp-i", type: "button", "aria-label": "Publicar un video", onclick: go2("vid") }, ico("video")), h("button", { class: "wp-i aa", type: "button", "aria-label": "Publicar texto con color", onclick: go2("txt") }, "Aa")) : null;
  wpLoad().then(refresh);
  return h("div", { class: "wp-pfbox" }, top, box);
}
const wpCount = (c, mine) => (mine ? WP.mine : WP.from[c.id] || []).length;
