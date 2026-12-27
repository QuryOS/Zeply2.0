/* Muro: publicaciones con foto y texto. Reacciones y comentarios los cuenta el servidor, asi que todos ven los mismos numeros. */
Object.assign(ICON, {
  feed: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="17" height="16" rx="3"/><path d="M7 9h10M7 13h6"/></svg>',
  chat2: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z"/></svg>',
  imgadd: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 9"/></svg>',
});
const WP = { mine: [], from: {}, ok: false }, WS = {}, WPT = {}, WP_MAX = 40;
async function wpLoad() { if (WP.ok) return; const d = (await KV.get("wp")) || {}; WP.mine = d.mine || []; WP.from = d.from || {}; WP.ok = true; }
const wpSave = () => KV.set("wp", { mine: WP.mine, from: WP.from });
const wpPayload = (x) => ({ k: "wpost", id: x.id, ts: x.ts, text: x.text || "", img: x.img || "", w: x.w || 0, h: x.h || 0 });
async function wpAdd(o) {
  await wpLoad(); const x = Object.assign({ id: rid(), ts: Date.now() }, o); WP.mine.push(x);
  while (WP.mine.length > WP_MAX) { const old = WP.mine.sort((a, b) => a.ts - b.ts).shift(); privTargets("posts").forEach((u) => sendRaw(u, { k: "wpostdel", id: old.id })); }
  wpSave(); privTargets("posts").forEach((u) => sendRaw(u, wpPayload(x))); return x;
}
async function wpDel(id) { await wpLoad(); WP.mine = WP.mine.filter((x) => x.id !== id); wpSave(); privTargets("posts").forEach((u) => sendRaw(u, { k: "wpostdel", id })); }
async function wpSendAllTo(uid) { await wpLoad(); WP.mine.filter((x) => privAllows("posts", uid)).forEach((x) => sendSlow(uid, () => wpPayload(x))); }
async function wpHandle(env, p) {
  const u = env.from; if (!S.contacts[u]) return; await wpLoad();
  if (p.k === "wpostdel") { if (WP.from[u]) { WP.from[u] = WP.from[u].filter((x) => x.id !== p.id); wpSave(); wpRefresh(); } return; }
  if (typeof p.id !== "string" || p.id.length > 40) return;
  const img = typeof p.img === "string" && p.img.length < 330000 && /^[A-Za-z0-9+/=]*$/.test(p.img) ? p.img : "";
  const text = String(p.text || "").slice(0, 1000); if (!text && !img) return;
  const a = (WP.from[u] = WP.from[u] || []); if (a.some((x) => x.id === p.id)) return;
  a.push({ id: p.id, ts: Math.min(+p.ts || Date.now(), Date.now()), text, img, w: +p.w || 0, h: +p.h || 0 });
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
  const body = x.text ? h("p", { class: "wp-tx" }, x.text) : null;
  const src = x.img ? "data:image/jpeg;base64," + x.img : "", im = x.img ? h("img", { class: "wp-im", alt: "Foto de la publicación", src, loading: "lazy", style: x.w && x.h ? "aspect-ratio:" + x.w + "/" + x.h : "", onclick: () => lightbox(src) }) : null;
  const sum = tot || e.cc ? h("div", { class: "wp-sum" }, h("span", { class: "wp-ic" }, top3.map((k) => rxIcon(k)), tot ? h("b", null, tot) : null), e.cc ? h("button", { type: "button", onclick: () => wpComments(x, repaint) }, e.cc + (e.cc === 1 ? " comentario" : " comentarios")) : null) : null;
  const rb = h("button", { class: "wp-a wp-rb" + (e.mr ? " on" : ""), type: "button", "aria-label": "Reaccionar" }, e.mr ? rxIcon(e.mr) : ico("heart"), h("span", null, e.mr ? RX[e.mr].n : "Reaccionar"));
  let t = 0, held = false;
  rb.addEventListener("pointerdown", () => { held = false; clearTimeout(t); t = setTimeout(() => { held = true; try { navigator.vibrate && navigator.vibrate(15); } catch (_) {} wpPicker(rb, e.mr, (k) => { wpReact(x, k); repaint(); }); }, 340); });
  ["pointerup", "pointerleave", "pointercancel"].forEach((n) => rb.addEventListener(n, () => clearTimeout(t)));
  rb.addEventListener("contextmenu", (ev) => ev.preventDefault());
  rb.addEventListener("click", () => { if (held) return; if (!S.hubOk) return toast("Sin conexión con el servidor."); wpReact(x, e.mr || "like"); repaint(); });
  const cb = h("button", { class: "wp-a", type: "button", onclick: () => wpComments(x, repaint) }, ico("chat2"), h("span", null, "Comentar"));
  return h("article", { class: "wp-card" }, head, body, im, sum, h("div", { class: "wp-acts2" }, rb, cb));
}
function wpComments(x, repaint) {
  const box = h("div", { class: "cm-sec" }), ov = h("div", { class: "sk-ed md-wp" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("back")), h("span", { class: "stc-n" }, "Comentarios")), h("div", { class: "wp-body" }, box));
  openOverlay(ov, () => { WPT[x.uid] = 0; wpStats([x], repaint); }); vComments(box, Object.assign({ wall: 1 }, x));
}

/* ---------- redactar ---------- */
function wpCompose(after) {
  let img = null, busy = false; const ta = h("textarea", { id: "wp-text", rows: 5, maxlength: 1000, placeholder: "Escribe algo", "aria-label": "Texto de la publicación" }), prev = h("div", { class: "wp-prev", hidden: true });
  const pub = h("button", { class: "stc-save", type: "button", onclick: async () => {
    const tx = ta.value.trim(); if (busy || (!tx && !img)) return toast("Escribe algo o añade una foto."); busy = true; pub.disabled = true;
    await wpAdd({ text: tx, img: img ? img.d : "", w: img ? img.w : 0, h: img ? img.h : 0 }); closeOverlay(); toast("Publicado."); after && after();
  } }, "Publicar");
  const paintPrev = () => { prev.hidden = !img; prev.replaceChildren(...(img ? [h("img", { alt: "Vista previa", src: "data:image/jpeg;base64," + img.d }), h("button", { class: "wp-rm", type: "button", "aria-label": "Quitar foto", onclick: () => { img = null; paintPrev(); } }, ico("close"))] : [])); };
  const pick = () => { const inp = h("input", { type: "file", accept: "image/*", style: "display:none" }); document.body.append(inp);
    inp.onchange = async () => { const f = inp.files[0]; inp.remove(); if (!f) return; try { let q = 0.78, max = 1080, r; for (let i = 0; i < 4; i++) { r = await resizeImage(f, max, q); if (r.dataUrl.length < 300000) break; q -= 0.1; max -= 200; } img = { d: r.dataUrl.split(",")[1], w: r.w || 0, h: r.h || 0 }; paintPrev(); } catch (e) { toast("No se pudo abrir la foto."); } }; inp.click(); };
  openOverlay(h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), h("span", { class: "stc-n" }, "Nueva publicación"), pub), h("div", { class: "sk-body pk" }, ta, prev, h("button", { class: "btn ghost", type: "button", onclick: pick }, ico("imgadd"), " Añadir foto"))));
}

/* ---------- el muro ---------- */
let wpRepaint = null; const wpRefresh = () => wpRepaint && wpRepaint();
async function wallView() {
  await wpLoad(); const list = h("div", { class: "wp-feed" });
  const comp = h("button", { class: "wp-comp", type: "button", onclick: () => wpCompose(paint) }, avatarEl(S.me, "av sm"), h("span", null, "Escribe algo para tus contactos"), ico("imgadd"));
  const ov = h("div", { class: "sk-ed md-yt" }, h("div", { class: "yt-top" }, h("b", null, "Muro"), h("span", { style: "flex:1" }), h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close"))), h("div", { class: "yt-main" }, comp, list));
  const all = () => { const a = WP.mine.map((x) => Object.assign({ uid: S.me.id }, x)); Object.keys(WP.from).forEach((u) => { if (S.contacts[u]) WP.from[u].forEach((x) => a.push(Object.assign({ uid: u }, x))); }); return a.sort((a, b) => b.ts - a.ts).slice(0, 60); };
  function paint() { const a = all(); list.replaceChildren(...(a.length ? a.map((x) => wpCard(x, paint)) : [h("p", { class: "md-empty" }, "Aún no hay publicaciones.")])); }
  const refresh = () => { paint(); wpStats(all(), paint); };
  wpRepaint = () => { if (ov.isConnected) refresh(); };
  openOverlay(ov, () => { wpRepaint = null; }); refresh();
}
