/* Videos estilo YouTube: inicio con tarjetas, shorts, favoritos, suscripciones y reproductor que se minimiza y te acompana por toda la app. */
Object.assign(ICON, {
  home: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/></svg>',
  shorts: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="3.5"/><path d="M10.5 9l4 3-4 3z"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z"/></svg>',
  subs: '<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="12" rx="2.5"/><path d="M6 4.5h12M9 12l5 2.5-5 2.5z"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  expand: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>',
});
const VX = { fav: {}, subs: {}, ok: false };
async function vxLoad() { if (VX.ok) return; VX.fav = (await KV.get("vfav")) || {}; VX.subs = (await KV.get("vsubs")) || {}; VX.ok = true; }
const vxSave = () => { KV.set("vfav", VX.fav); KV.set("vsubs", VX.subs); };
const vKey = (it) => it.uid + ":" + it.id;

/* ---------- enlaces: YouTube, Vimeo, Dailymotion, archivos directos u otra pagina ---------- */
function vLinkInfo(u) {
  let x; try { x = new URL(u); } catch (e) { return null; } if (x.protocol !== "https:") return null; const hn = x.hostname.replace(/^(www|m)\./, ""), p = x.pathname;
  let id = "";
  if (hn === "youtu.be") id = p.slice(1).split("/")[0];
  else if (hn === "youtube.com" || hn === "music.youtube.com") id = x.searchParams.get("v") || ((/^\/(shorts|live|embed)\/([\w-]{6,})/.exec(p) || [])[2] || "");
  if (/^[\w-]{6,15}$/.test(id)) return { t: "yt", embed: "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&playsinline=1&rel=0", thumb: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" };
  if (hn === "vimeo.com" || hn === "player.vimeo.com") { const m = /(\d{6,})/.exec(p); if (m) return { t: "vimeo", embed: "https://player.vimeo.com/video/" + m[1] + "?autoplay=1", thumb: "" }; }
  if (hn === "dailymotion.com" || hn === "dai.ly") { const m = /(?:video\/|^\/)([a-z0-9]+)/i.exec(p); if (m) return { t: "dm", embed: "https://www.dailymotion.com/embed/video/" + m[1] + "?autoplay=1", thumb: "" }; }
  if (/\.(mp4|webm|ogv|mov)$/i.test(p)) return { t: "file", embed: u, thumb: "" };
  return { t: "web", embed: u, thumb: "" };
}
const vPoster = (it) => (it.poster ? "data:image/jpeg;base64," + it.poster : it.purl || "");

/* ---------- reproductor global (un solo <video> que pasa de pantalla completa a ventanita) ---------- */
const GV = { v: null, box: null, it: null, list: [], mode: "off", url: "", slot: null, tok: 0 };
function gvEnsure() {
  if (GV.v) return;
  const v = h("video", { playsinline: true, class: "gv" }), pp = h("button", { class: "gv-b c", type: "button", "aria-label": "Pausar" }), ex = h("button", { class: "gv-b tl", type: "button", "aria-label": "Abrir", onclick: (e) => { e.stopPropagation(); gvExpand(); } }, ico("expand")), x = h("button", { class: "gv-b tr", type: "button", "aria-label": "Cerrar video", onclick: (e) => { e.stopPropagation(); gvClose(); } }, ico("close"));
  const fr = h("iframe", { class: "gv-fr", hidden: true, title: "Video", allow: "autoplay; fullscreen; picture-in-picture; encrypted-media; clipboard-write", allowfullscreen: true, referrerpolicy: "strict-origin-when-cross-origin", sandbox: "allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox" }), box = h("div", { class: "gv-box", hidden: true }, v, fr, h("div", { class: "gv-ctl" }, ex, x, pp));
  pp.onclick = (e) => { e.stopPropagation(); if (v.paused) v.play().catch(() => {}); else v.pause(); };
  v.onplay = v.onpause = () => { pp.replaceChildren(ico(v.paused ? "play" : "pause")); pp.setAttribute("aria-label", v.paused ? "Reproducir" : "Pausar"); };
  v.onended = () => { const l = GV.list, i = l.findIndex((y) => vKey(y) === vKey(GV.it || {})); if (i >= 0 && i < l.length - 1) gvPlay(l[i + 1], l); };
  let sx = 0, sy = 0, bx = 0, by = 0, drag = false, down = false;
  box.addEventListener("pointerdown", (e) => { if (GV.mode !== "mini" || e.target.closest("button")) return; down = true; drag = false; sx = e.clientX; sy = e.clientY; const r = box.getBoundingClientRect(); bx = r.left; by = r.top; try { box.setPointerCapture(e.pointerId); } catch (x2) {} });
  box.addEventListener("pointermove", (e) => { if (!down) return; const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.hypot(dx, dy) > 8) drag = true; if (drag) { GV.pos = true; box.style.left = Math.max(4, Math.min(innerWidth - box.offsetWidth - 4, bx + dx)) + "px"; box.style.top = Math.max(40, Math.min(innerHeight - box.offsetHeight - 4, by + dy)) + "px"; box.style.right = "auto"; box.style.bottom = "auto"; } });
  box.addEventListener("pointerup", () => { if (down && !drag && GV.mode === "mini") gvExpand(); down = false; });
  document.body.append(box); GV.v = v; GV.fr = fr; GV.box = box;
}
const VSEEN = new Set();
function vCount(it) { if (!it || !it.hub || !S.hubOk) return; const k = vKey(it); if (VSEEN.has(k)) return; VSEEN.add(k); hubSend({ t: "mview", uid: it.uid, id: it.id }); }
const vViews = (it) => (it.vw > 0 ? it.vw + (it.vw === 1 ? " visualización" : " visualizaciones") : "");
async function gvPlay(it, list) {
  vCount(it);
  gvEnsure(); GV.it = it; GV.list = list || [it]; const my = ++GV.tok; musicStop(); mdStop(); if (typeof MPS !== "undefined") mpEmit();
  if (GV.url) { try { GV.v.pause(); } catch (e) {} URL.revokeObjectURL(GV.url); GV.url = ""; }
  GV.v.removeAttribute("src"); GV.fr.removeAttribute("src"); GV.v.poster = vPoster(it); GV.isFr = false;
  if (it.link) { const li = vLinkInfo(it.link); if (!li) { toast("Enlace no válido."); return; } GV.loading = false;
    if (li.t === "file") { GV.v.src = li.embed; GV.v.play().catch(() => {}); if (window.gvSession) gvSession(it, GV.list); } else { GV.isFr = true; GV.fr.src = li.embed; } gvPaint(); return; }
  GV.loading = true; gvPaint();
  const f = await mdFull(it); if (my !== GV.tok) return; GV.loading = false;
  if (!f) { toast("No se pudo cargar el video."); gvPaint(); return; }
  GV.url = URL.createObjectURL(f.blob || new Blob([fromB64(f.data)], { type: f.mime })); GV.v.src = GV.url; GV.v.play().catch(() => {}); gvPaint(); if (window.gvSession) gvSession(it, GV.list);
}
function gvClose() { GV.tok++; if (window.gvSessionEnd) gvSessionEnd(); try { if (document.pictureInPictureElement) document.exitPictureInPicture(); } catch (e) {} if (GV.fr) GV.fr.src = "about:blank"; GV.isFr = false; if (GV.v) { try { GV.v.pause(); } catch (e) {} GV.v.removeAttribute("src"); } if (GV.url) URL.revokeObjectURL(GV.url); GV.url = ""; GV.it = null; GV.mode = "off"; if (GV.box) GV.box.hidden = true; document.body.classList.remove("has-vmini"); }
function gvFullAt(slot) { GV.mode = "full"; GV.slot = slot; gvPaint(); }
function gvToMini() { if (!GV.it) return gvClose(); GV.mode = "mini"; GV.slot = null; gvPaint(); }
function gvExpand() { if (GV.it) watchVideo(GV.it, GV.list, true); }
function gvPaint() {
  if (!GV.box) return; const b = GV.box; b.hidden = GV.mode === "off"; b.classList.toggle("mini", GV.mode === "mini"); b.classList.toggle("full", GV.mode === "full"); GV.v.controls = GV.mode === "full"; GV.v.hidden = GV.isFr; GV.fr.hidden = !GV.isFr; b.classList.toggle("fr", !!GV.isFr); document.body.classList.toggle("has-vmini", GV.mode === "mini");
  if (GV.mode === "full" && GV.slot) { const r = GV.slot.getBoundingClientRect(); Object.assign(b.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", right: "auto", bottom: "auto" }); }
  else if (GV.mode === "mini" && !GV.pos) Object.assign(b.style, { left: "auto", top: "auto", width: "", height: "", right: "10px", bottom: "calc(84px + env(safe-area-inset-bottom, 0px))" });
  else if (GV.mode === "mini") Object.assign(b.style, { width: "", height: "" });
  const l = document.querySelector(".gv-load"); if (l) l.hidden = !GV.loading;
}
addEventListener("resize", () => { if (GV.mode === "full") gvPaint(); });

/* ---------- pagina de reproduccion ---------- */
async function vLike(it, on) {
  await vxLoad(); const k = vKey(it); it.liked = on; it.lk = Math.max(0, (it.lk || 0) + (on ? 1 : -1));
  if (on) VX.fav[k] = { uid: it.uid, id: it.id, kind: "video", hub: 1, mk: it.mk, n: it.n, mime: it.mime, name: it.name, poster: it.poster, dur: it.dur, ts: it.ts, an: mdWho(it) }; else delete VX.fav[k];
  vxSave(); hubSend({ t: "mlike", uid: it.uid, id: it.id, on });
}
async function vSub(uid, name, on) { await vxLoad(); if (on) VX.subs[uid] = name; else delete VX.subs[uid]; vxSave(); }
function vShare(it) {
  const rows = Object.values(S.chats).filter((c) => c.last).sort((a, b) => b.ts - a.ts).slice(0, 40);
  const its = rows.map((c) => ({ label: "Enviar a " + chatEntity(c.id).title, fn: () => sendMessage(c.id, { k: "share", text: "Video “" + (it.name || "Video") + "” de " + mdWho(it), via: "Videos" }).then(() => toast("Compartido")).catch(() => toast("No se pudo compartir.")) }));
  its.push({ label: "Compartir en mi perfil", fn: () => { if (pfAdd({ kind: "post", text: "Video “" + (it.name || "Video") + "” de " + mdWho(it) })) toast("Publicado en tu perfil."); } });
  sheet(its);
}
async function watchVideo(first, list, reopen) {
  await vxLoad(); const slot = h("div", { class: "gv-slot" }, h("div", { class: "gv-load", hidden: true }, "Cargando…"));
  const cms = h("div", { class: "cm-sec" }), title = h("h2", { class: "wp-t" }), who = h("div", { class: "wp-who" }), more = h("div", { class: "wp-more" }), mh = h("h3", { class: "wp-h" }, "Más videos"), acts = h("div", { class: "wp-acts" });
  const ov = h("div", { class: "sk-ed md-wp gv-wp" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Minimizar", onclick: closeOverlay }, icon("down")), h("span", { class: "stc-n" }, "Video")), slot, h("div", { class: "wp-body" }, title, who, acts, cms, mh, more));
  let cur = null;
  const paintInfo = (it) => {
    cur = it; title.textContent = it.name || "Video"; const mine = it.uid === S.me.id, subd = !!VX.subs[it.uid];
    const sb = mine ? null : h("button", { class: "btn sm" + (subd ? " ghost" : ""), type: "button", onclick: async () => { await vSub(it.uid, mdWho(it), !VX.subs[it.uid]); paintInfo(it); } }, subd ? "Suscrito" : "Suscribirme");
    who.replaceChildren(mdAv(it), h("div", { class: "md-t" }, h("b", null, mdWho(it)), h("span", null, mdAgo(it.ts) + (it.dur ? " · " + mdFmt(it.dur) : it.link ? " · Enlace" : "") + (vViews(it) ? " · " + vViews(it) : ""))), sb);
    const lk = h("button", { class: "wp-a" + (VX.fav[vKey(it)] ? " on" : ""), type: "button", onclick: async () => { if (!S.hubOk) return toast("Sin conexión con el servidor."); await vLike(it, !VX.fav[vKey(it)]); paintInfo(it); } }, ico("star"), h("span", null, VX.fav[vKey(it)] ? "En favoritos" : "Favorito"), it.lk ? h("small", null, it.lk) : null);
    acts.replaceChildren(lk, h("button", { class: "wp-a", type: "button", onclick: () => vShare(it) }, ico("share"), h("span", null, "Compartir")), document.pictureInPictureEnabled && !(it.link && vLinkInfo(it.link) && vLinkInfo(it.link).t !== "file") ? h("button", { class: "wp-a", type: "button", onclick: async () => { if (!(await gvPip())) toast("Primero espera a que cargue el video."); } }, ico("expand"), h("span", null, "Flotar")) : null, it.link ? h("a", { class: "wp-a", href: it.link, target: "_blank", rel: "noopener noreferrer" }, ico("link"), h("span", null, "Abrir enlace")) : null);
    vComments(cms, it);
    const others = (list || []).filter((x) => vKey(x) !== vKey(it)); mh.hidden = !others.length;
    more.replaceChildren(...others.map((x) => h("button", { class: "wp-r", type: "button", onclick: () => { gvPlay(x, list); paintInfo(x); } }, h("div", { class: "wp-rt" }, vPoster(x) ? h("img", { alt: "", src: vPoster(x), referrerpolicy: "no-referrer" }) : null, x.dur ? h("em", null, mdFmt(x.dur)) : null), h("div", { class: "md-t" }, h("b", null, x.name || "Video"), h("span", null, mdWho(x) + " · " + mdAgo(x.ts))))));
  };
  hubReq({ t: "mstat", items: [[first.uid, first.id]] }).then((r) => { const x = Array.isArray(r) && r[0]; if (x && cur && vKey(cur) === vKey(first)) { first.lk = x.lk; first.vw = x.vw; if (x.me) first.liked = true; if (x.me) { VX.fav[vKey(first)] = VX.fav[vKey(first)] || { uid: first.uid, id: first.id, kind: "video", hub: 1, mk: first.mk, n: first.n, mime: first.mime, name: first.name, poster: first.poster, dur: first.dur, ts: first.ts, an: mdWho(first) }; } paintInfo(first); } });
  openOverlay(ov, () => { if (GV.mode === "full") gvToMini(); });
  requestAnimationFrame(() => { gvEnsure(); if (reopen && GV.it) { paintInfo(GV.it); } else { paintInfo(first); gvPlay(first, list); } gvFullAt(slot); setTimeout(gvPaint, 260); });
}

/* ---------- inicio de videos ---------- */
async function vidData(kind) {
  const map = new Map();
  Object.keys(MD.from).forEach((u) => { if (S.contacts[u]) MD.from[u].filter((x) => x.kind === kind).forEach((x) => map.set(u + ":" + x.id, Object.assign({ uid: u }, x))); });
  MD.mine.filter((x) => x.kind === kind).forEach((x) => map.set(S.me.id + ":" + x.id, Object.assign({ uid: S.me.id }, x)));
  const pub = await hubReq({ t: "mfeed", kind }); if (Array.isArray(pub)) pub.forEach((x) => { const k = x.uid + ":" + x.id; map.set(k, Object.assign({ hub: kind === "video" ? 1 : 0 }, map.get(k) || {}, x, { up: true })); });
  return [...map.values()].sort((a, b) => b.ts - a.ts);
}
function videoHome() {
  let tab = "h", cache = {}, obs = null;
  const main = h("div", { class: "yt-main" });
  const tabs = [["h", "home", "Inicio"], ["s", "shorts", "Shorts"], ["a", "plus", "Subir"], ["f", "star", "Favoritos"], ["u", "subs", "Suscripciones"]];
  const nav = h("nav", { class: "yt-nav" }, tabs.map(([k, ic, t]) => h("button", { type: "button", "data-t": k, class: k === "a" ? "plus" : "", onclick: () => { if (k === "a") return sheet([{ label: "Subir video (hasta 100 s)", fn: vidPick }, { label: "Video por enlace", fn: vidLink }, { label: "Subir short (hasta 12 s)", fn: mdPickVideo }]); tab = k; paint(); } }, ico(ic), h("span", null, t))));
  const ov = h("div", { class: "sk-ed md-yt" }, h("div", { class: "yt-top" }, h("img", { class: "yt-logo", src: "icons/icon-192.png", alt: "Zeply" }), h("b", null, "Zeply"), h("span", { style: "flex:1" }), h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close"))), main, nav);
  const menu = (it, reload) => { const mine = it.uid === S.me.id, its = [{ label: "Compartir", fn: () => vShare(it) }]; if (mine) its.push({ label: "Eliminar", danger: true, confirm: true, fn: () => { if (GV.it && vKey(GV.it) === vKey(it)) gvClose(); mdDel(it.id); cache = {}; paint(); } }); else its.push({ label: VX.subs[it.uid] ? "Cancelar suscripción" : "Suscribirme a " + mdWho(it), fn: async () => { await vSub(it.uid, mdWho(it), !VX.subs[it.uid]); if (tab === "u") paint(); } }); sheet(its); };
  const card = (it, list) => h("article", { class: "yt-card" },
    h("button", { class: "yt-th", type: "button", "aria-label": "Ver " + (it.name || "video"), onclick: () => watchVideo(it, list) }, vPoster(it) ? h("img", { alt: "", src: vPoster(it), referrerpolicy: "no-referrer" }) : mdCover(it, "md-cv yt-ph"), it.dur ? h("em", null, mdFmt(it.dur)) : null),
    h("div", { class: "yt-info" }, mdAv(it), h("button", { class: "yt-t", type: "button", onclick: () => watchVideo(it, list) }, h("b", null, it.name || "Video"), h("span", null, mdWho(it) + " · " + mdAgo(it.ts) + (vViews(it) ? " · " + vViews(it) : "") + (it.hub && it.uid === S.me.id && !it.up ? " · " + mdUpTxt(it) : ""))), h("button", { class: "md-mo", type: "button", "aria-label": "Más", onclick: () => menu(it) }, icon("more"))));
  const feed = (list, empty) => (list.length ? h("div", { class: "yt-feed" }, list.map((x) => card(x, list))) : h("p", { class: "md-empty" }, empty || "Nada por aquí todavía."));
  async function shorts(list) {
    if (!list.length) return h("p", { class: "md-empty" }, "Nada por aquí todavía.");
    const wrap = h("div", { class: "yt-shorts" });
    const io = new IntersectionObserver((es) => es.forEach(async (e) => {
      const v = e.target.querySelector("video"), it = e.target._it; if (!v) return;
      if (e.isIntersecting) { if (!v.src) { const f = await mdFull(it); if (!f || !wrap.isConnected) return; v.src = URL.createObjectURL(new Blob([fromB64(f.data)], { type: f.mime })); } v.play().catch(() => {}); } else v.pause();
    }), { threshold: 0.65 }); obs = io;
    list.forEach((it) => { const v = h("video", { playsinline: true, loop: true, muted: true, class: "yt-sv", poster: it.poster ? "data:image/jpeg;base64," + it.poster : "" }); v.muted = true;
      const s = h("section", { class: "yt-short", onclick: () => { v.muted = !v.muted; if (v.paused) v.play().catch(() => {}); } }, v, h("div", { class: "yt-sinfo" }, mdAv(it), h("div", null, h("b", null, mdWho(it)), h("span", null, it.name || "")), h("button", { class: "md-mo", type: "button", "aria-label": "Más", onclick: (e) => { e.stopPropagation(); menu(it); } }, icon("more")))); s._it = it; wrap.append(s); io.observe(s); });
    return wrap;
  }
  async function paint() {
    nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab)); main.replaceChildren(h("p", { class: "md-empty" }, "Cargando…")); if (obs) { obs.disconnect(); obs = null; } await vxLoad(); const my = tab;
    let node;
    if (tab === "h") { cache.v = cache.v || (await vidData("video")); node = feed(cache.v); }
    else if (tab === "s") { cache.c = cache.c || (await vidData("clip")); node = await shorts(cache.c); }
    else if (tab === "f") { const l = Object.values(VX.fav).sort((a, b) => b.ts - a.ts); node = feed(l, "Aún no tienes favoritos."); }
    else { cache.v = cache.v || (await vidData("video")); const ids = Object.keys(VX.subs); const l = cache.v.filter((x) => ids.includes(x.uid)); node = h("div", null, ids.length ? h("div", { class: "yt-subs" }, ids.map((u) => h("span", { class: "yt-chip" }, VX.subs[u]))) : null, feed(l, ids.length ? "Tus suscripciones no tienen videos todavía." : "Aún no tienes suscripciones.")); }
    if (my === tab && ov.isConnected) { main.replaceChildren(node); main.classList.toggle("sh", tab === "s"); }
  }
  MDV.refresh = () => { if (ov.isConnected) { cache = {}; if (tab === "h" || tab === "u") paint(); } };
  openOverlay(ov, () => { MDV.refresh = null; if (obs) obs.disconnect(); }); paint();
}
function vidPick() {
  const inp = h("input", { type: "file", accept: "video/*", style: "display:none" }); document.body.append(inp);
  inp.onchange = () => { const f = inp.files[0]; inp.remove(); if (f) vidForm(f); }; inp.click();
}
function vidForm(file) {
  let busy = false; const tIn = h("input", { id: "vid-title", type: "text", maxlength: 60, placeholder: "Título", "aria-label": "Título", value: clean(file.name.replace(/\.[^.]+$/, ""), 60) });
  const fill = h("i"), txt = h("b", null, "Preparando video… 0%"), busyL = h("div", { class: "song-busy", hidden: true }, h("div", { class: "song-bx" }, ico("video"), txt, h("div", { class: "song-bar on" }, fill)));
  const ok = h("button", { class: "stc-save", type: "button", onclick: async () => {
    if (busy) return; busy = true; S.ov.lock = true; busyL.hidden = false;
    try {
      const r = await compressVideo(file, (x) => { fill.style.transform = "scaleX(" + x + ")"; txt.textContent = "Preparando video… " + Math.round(x * 100) + "%"; }, { maxd: 100, side: 480, vbps: 440000, cap: 6600000 });
      S.ov.lock = false; closeOverlay();
      if (await mdAddVideo({ bytes: fromB64(r.data), mime: r.mime, name: tIn.value, dur: r.dur, poster: r.poster })) { toast("Video añadido."); MDV.refresh && MDV.refresh(); }
    } catch (e) { busy = false; if (S.ov) S.ov.lock = false; busyL.hidden = true; toast(e && e.message === "largo" ? "El video pesa demasiado. Elige uno más corto." : "No se pudo preparar el video."); }
  } }, "Subir");
  openOverlay(h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: () => { if (!busy) closeOverlay(); } }, icon("close")), h("span", { class: "stc-n" }, "Nuevo video")), h("div", { class: "sk-body pk" }, h("div", { class: "song-n" }, ico("video"), h("b", null, clean(file.name, 60))), tIn, ok), busyL));
}

/* comentarios (los guarda el servidor, asi los ven todos) */
async function vComments(box, it) {
  const tok = (box._t = (box._t || 0) + 1), head = h("h3", null, "Comentarios"), list = h("div", { class: "cm-sec", style: "padding:0" }), inp = h("input", { id: "cm-in", type: "text", maxlength: 300, placeholder: "Escribe un comentario", "aria-label": "Comentario" });
  const paint = (l) => { if (box._t !== tok) return; head.textContent = "Comentarios" + (l.length ? " (" + l.length + ")" : ""); list.replaceChildren(...(l.length ? l.slice().reverse().map((c) => { const mine = c.u === S.me.id, ct = S.contacts[c.u]; return h("div", { class: "cm-r" }, avatarEl(mine ? S.me : ct || { name: c.n, id: c.u }, "av sm"), h("div", null, h("b", null, mine ? "Tú" : ct ? fullName(ct) : c.n, h("small", null, mdAgo(c.ts))), h("span", null, c.t)), mine || it.uid === S.me.id ? h("button", { class: "md-mo", type: "button", "aria-label": "Borrar comentario", onclick: async () => { paint((await hubReq({ t: "cdel", uid: it.uid, id: it.id, ts: c.ts, w: it.wall ? 1 : 0 })) || l); } }, icon("trash")) : null); }) : [h("p", { class: "md-empty", style: "padding:6px 0" }, "Sé el primero en comentar.")]));  };
  const send = async () => { const tx = inp.value.trim(); if (!tx) return; if (!S.hubOk) return toast("Sin conexión con el servidor."); inp.value = ""; const r = await hubReq({ t: "cput", uid: it.uid, id: it.id, text: tx, w: it.wall ? 1 : 0 }); if (Array.isArray(r)) paint(r); else toast("No se pudo comentar."); };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
  box.replaceChildren(head, h("div", { class: "cm-in" }, inp, h("button", { type: "button", onclick: send }, "Enviar")), list);
  const l = await hubReq({ t: "clist", uid: it.uid, id: it.id, w: it.wall ? 1 : 0 }); paint(Array.isArray(l) ? l : []);
}

function vidLink() {
  let busy = false; const u = h("input", { id: "vl-url", type: "url", inputmode: "url", placeholder: "Pega el enlace (https://…)", "aria-label": "Enlace del video", autocomplete: "off" }), t = h("input", { id: "vl-title", type: "text", maxlength: 60, placeholder: "Título", "aria-label": "Título" }), note = h("p", { class: "vl-n" });
  let tk = 0; const probe = async () => {
    const li = vLinkInfo(u.value.trim()); note.textContent = li ? (li.t === "yt" ? "YouTube" : li.t === "vimeo" ? "Vimeo" : li.t === "dm" ? "Dailymotion" : li.t === "file" ? "Archivo de video" : "Página web: puede que no permita verse aquí y se abra en el navegador.") : (u.value.trim() ? "El enlace debe empezar con https://" : ""); if (!li || t.value) return;
    const my = ++tk; try { const r = await fetch("https://noembed.com/embed?url=" + encodeURIComponent(u.value.trim())); const j = await r.json(); if (my === tk && j && j.title && !t.value) t.value = clean(j.title, 60); } catch (e) {}
  };
  u.addEventListener("input", probe); u.addEventListener("change", probe);
  const ok = h("button", { class: "stc-save", type: "button", onclick: async () => {
    if (busy) return; const url = u.value.trim(), li = vLinkInfo(url); if (!li) return toast("Pega un enlace que empiece con https://"); busy = true;
    if (await mdAddLink({ link: url, name: t.value || "Video", purl: li.thumb })) { closeOverlay(); toast("Video añadido."); MDV.refresh && MDV.refresh(); } else busy = false;
  } }, "Subir");
  openOverlay(h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), h("span", { class: "stc-n" }, "Video por enlace")), h("div", { class: "sk-body pk" }, u, t, note, ok)));
}
