/* Musica estilo Spotify: inicio con carruseles (populares al azar con peso por likes), generos, listas, portadas y minirreproductor permanente. */
const MD_GENRES = ["Salsa", "Romántica", "Bachata", "Reggaetón", "Trap", "Pop", "Rock", "Cumbia", "Merengue", "Vallenato", "Balada", "Rap", "Electrónica", "Regional", "Folclor", "Clásica", "Otro"];
const mdKey = (it) => it.uid + ":" + it.id;
function mdCover2(it, cls) {
  if (it.cover) return h("div", { class: cls || "md-cv" }, h("img", { alt: "", src: "data:image/jpeg;base64," + it.cover, style: "width:100%;height:100%;object-fit:cover;border-radius:inherit" }));
  return mdCover(it, cls);
}
function mdWeighted(arr, n) {
  const a = arr.map((x) => ({ x, w: (x.lk || 0) + 1 })), out = [];
  while (out.length < n && a.length) { let r = Math.random() * a.reduce((s, y) => s + y.w, 0), i = 0; for (; i < a.length - 1; i++) { r -= a[i].w; if (r <= 0) break; } out.push(a.splice(i, 1)[0].x); }
  return out;
}
/* todo lo que puedo escuchar: contactos + publico, con likes */
async function mdHomeData() {
  const map = new Map();
  Object.keys(MD.from).forEach((u) => { if (S.contacts[u]) MD.from[u].filter((x) => x.kind === "song").forEach((x) => map.set(u + ":" + x.id, Object.assign({ uid: u }, x))); });
  MD.mine.filter((x) => x.kind === "song").forEach((x) => map.set(S.me.id + ":" + x.id, Object.assign({ uid: S.me.id }, x)));
  const pub = await hubReq({ t: "mfeed", kind: "song" });
  if (Array.isArray(pub)) pub.forEach((x) => { const k = x.uid + ":" + x.id; map.set(k, Object.assign({ hub: 1 }, map.get(k) || {}, x, { up: true })); });
  const all = [...map.values()]; const need = all.filter((x) => x.lk === undefined).slice(0, 80);
  if (need.length) { const st = await hubReq({ t: "mstat", items: need.map((x) => [x.uid, x.id]) }); if (Array.isArray(st)) st.forEach((s) => { const it = map.get(s.uid + ":" + s.id); if (it) { it.lk = s.lk; it.liked = !!s.me; } }); }
  return all;
}
function musicHome() {
  let tab = "h", all = null, rows = [], rnd = null;
  const body = h("div", { class: "md-home-b" }), tbar = h("div", { class: "md-tabs", role: "tablist" }, [["h", "Inicio"], ["m", "Mi música"]].map(([k, t]) => h("button", { type: "button", role: "tab", "data-t": k, onclick: () => { tab = k; paint(); } }, t)));
  const add = h("button", { class: "stc-x md-add", "aria-label": "Añadir canción", onclick: mdPickSong }, icon("plus"));
  const ov = h("div", { class: "sk-ed md-ov music md-home" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), h("span", { class: "stc-n" }, "Música"), add), tbar, body);
  const sync = () => rows.forEach(({ key, el, b }) => { const cur = MP.key === key; el.classList.toggle("on", cur); if (b) b.replaceChildren(icon(cur && mpOn() ? "pause" : "play")); });
  const more = (it) => (it.uid === S.me.id ? h("button", { class: "md-mo", type: "button", "aria-label": "Más", onclick: (e) => { e.stopPropagation(); sheet([{ label: "Eliminar", danger: true, confirm: true, fn: () => { if (MP.key === mdKey(it)) mdStop(); mdDel(it.id); all = null; paint(); } }]); } }, icon("more")) : null);
  const card = (it, list, i, big) => { const el = h("button", { class: "md-card" + (big ? " lg" : ""), type: "button", onclick: () => mpPlay(list, i) }, mdCover2(it, "md-cv card"), h("b", null, it.name || "Canción"), h("span", null, mdWho(it))); rows.push({ key: mdKey(it), el }); return el; };
  const lrow = (it, list, i) => {
    const b = h("button", { class: "md-pb", type: "button", "aria-label": "Reproducir " + it.name }, icon("play")); b.onclick = (e) => { e.stopPropagation(); mpPlay(list, i); };
    const el = h("div", { class: "md-row", onclick: () => mpPlay(list, i) }, h("div", { class: "md-cw" }, mdCover2(it), h("span", { class: "md-ov2" }, b)), h("div", { class: "md-t" }, h("b", null, it.name || "Canción"), h("span", null, it.hub && it.uid === S.me.id && !it.up ? mdUpTxt(it) : [it.text, mdWho(it), it.vw > 0 ? it.vw + (it.vw === 1 ? " reproducción" : " reproducciones") : ""].filter(Boolean).join(" · ") + (it.gn ? " · " + it.gn : ""))), more(it));
    rows.push({ key: mdKey(it), el, b }); return el;
  };
  const sec = (title, node) => h("section", { class: "md-sec" }, h("h3", null, title), node);
  function paint() {
    tbar.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", b.dataset.t === tab ? "true" : "false")); rows = []; body.replaceChildren();
    if (tab === "m") {
      const mine = MD.mine.filter((x) => x.kind === "song").map((x) => Object.assign({ uid: S.me.id }, x)).sort((a, b) => b.ts - a.ts);
      body.append(mine.length ? h("div", { class: "md-lst" }, mine.map((x, i) => lrow(x, mine, i))) : h("p", { class: "md-empty" }, "Nada por aquí todavía.")); sync(); return;
    }
    if (!all) { body.append(h("p", { class: "md-empty" }, "Cargando…")); mdHomeData().then((a) => { all = a; rnd = null; if (tab === "h" && ov.isConnected) paint(); }); return; }
    if (!all.length) { body.append(h("p", { class: "md-empty" }, "Nada por aquí todavía.")); return; }
    if (!rnd) { const pop = mdWeighted(all, 10); rnd = { pop, rest: all.filter((x) => !pop.includes(x)) }; }
    body.append(sec("Populares", h("div", { class: "md-car" }, rnd.pop.map((x, i) => card(x, rnd.pop, i, true)))));
    const fresh = all.slice().sort((a, b) => b.ts - a.ts).slice(0, 5); body.append(sec("Recién añadidas", h("div", { class: "md-lst" }, fresh.map((x, i) => lrow(x, fresh, i)))));
    const gs = {}; all.forEach((x) => { const g = MD_GENRES.includes(x.gn) ? x.gn : ""; (gs[g] = gs[g] || []).push(x); });
    Object.keys(gs).filter(Boolean).sort((a, b) => gs[b].length - gs[a].length).forEach((g, gi) => {
      const l = mdWeighted(gs[g], 12); body.append(sec(g, gi % 2 === 0 ? h("div", { class: "md-car" }, l.map((x, i) => card(x, l, i))) : h("div", { class: "md-lst" }, l.slice(0, 5).map((x, i) => lrow(x, l.slice(0, 5), i)))));
    });
    if (gs[""] && gs[""].length) { const l = mdWeighted(gs[""], 8); body.append(sec("Más música", h("div", { class: "md-lst" }, l.map((x, i) => lrow(x, l, i))))); }
    sync();
  }
  MDV.refresh = () => { if (ov.isConnected) { all = null; paint(); } };
  MPS.add(sync); openOverlay(ov, () => { MDV.refresh = null; MPS.delete(sync); }); paint();
}

/* disco de vinilo flotante: toque abre una barrita junto al disco (cambiar cancion), mantener presionado lo mueve */
(function () {
  const cv = h("div", { class: "g-cv" }), disc = h("div", { class: "g-disc" }, h("div", { class: "g-lb" }, cv), h("i", { class: "g-hole" }), h("i", { class: "g-sheen" }));
  const ttl = h("b"), sub = h("span"), bar = h("i", { class: "g-bar" }), fill = h("u"); bar.append(fill);
  const pp = h("button", { class: "g-b", type: "button", "aria-label": "Reproducir o pausar", onclick: (e) => { e.stopPropagation(); keep(); if (MP.a) { if (MP.a.paused) MP.a.play().catch(() => {}); else MP.a.pause(); mpEmit(); } } });
  const pv = h("button", { class: "g-b", type: "button", "aria-label": "Anterior", onclick: (e) => { e.stopPropagation(); keep(); mpStep(-1); } }, ico("skipb")), nx = h("button", { class: "g-b", type: "button", "aria-label": "Siguiente", onclick: (e) => { e.stopPropagation(); keep(); mpStep(1); } }, ico("skipf"));
  const cl = h("button", { class: "g-b g-c", type: "button", "aria-label": "Quitar música", onclick: (e) => { e.stopPropagation(); sheet([{ label: "Detener y quitar la música", danger: true, confirm: true, fn: () => mdStop() }]); } }, ico("close"));
  const info = h("button", { class: "g-info", type: "button", "aria-label": "Abrir reproductor", onclick: (e) => { e.stopPropagation(); open(false); nowPlaying(); } }, ttl, sub);
  const pane = h("div", { class: "g-pane" }, info, h("div", { class: "g-btns" }, pv, pp, nx, cl), bar);
  const el = h("div", { class: "g-mini", hidden: true }, pane, disc); document.body.append(el);
  let last = "", pos = null, isOpen = false, idle = 0; try { pos = JSON.parse(localStorage.getItem("zp-disc") || "null"); } catch (e) {}
  const keep = () => { clearTimeout(idle); idle = setTimeout(() => open(false), 6000); };
  const open = (v) => { isOpen = v; el.classList.toggle("open", v); clearTimeout(idle); if (v) keep(); place(); };
  const place = () => { const w = 66, hh = 66; let x, y; const r = el.getBoundingClientRect(); if (pos) { x = pos.x; y = pos.y; } else { x = innerWidth - w - 12; y = innerHeight - hh - 92; }
    x = Math.max(4, Math.min(innerWidth - w - 4, x)); y = Math.max(40, Math.min(innerHeight - hh - 4, y)); el.style.left = x + "px"; el.style.top = y + "px"; el.style.right = el.style.bottom = "auto"; const lf = x > innerWidth / 2 - 20; el.classList.toggle("lft", lf); el.style.setProperty("--pw", Math.max(150, Math.min(268, (lf ? x + 33 : innerWidth - x - 33) - 8)) + "px"); };
  let t = 0, drag = false, sx = 0, sy = 0, ox = 0, oy = 0, down = false;
  disc.addEventListener("pointerdown", (e) => { down = true; drag = false; sx = e.clientX; sy = e.clientY; const r = el.getBoundingClientRect(); ox = r.left; oy = r.top; clearTimeout(t); t = setTimeout(() => { drag = true; el.classList.add("drag"); try { navigator.vibrate && navigator.vibrate(18); } catch (_) {} try { disc.setPointerCapture(e.pointerId); } catch (_) {} }, 380); });
  disc.addEventListener("pointermove", (e) => { if (!down) return; if (!drag) { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clearTimeout(t); return; } pos = { x: ox + e.clientX - sx, y: oy + e.clientY - sy }; place(); });
  const end = () => { clearTimeout(t); if (drag) { el.classList.remove("drag"); try { localStorage.setItem("zp-disc", JSON.stringify(pos)); } catch (_) {} } down = false; };
  disc.addEventListener("pointerup", (e) => { const was = drag, moved = Math.hypot(e.clientX - sx, e.clientY - sy) > 10; end(); if (!was && !moved) open(!isOpen); });
  disc.addEventListener("pointercancel", end); el.addEventListener("contextmenu", (e) => e.preventDefault());
  addEventListener("resize", place);
  MPS.add(() => {
    const hide = !MP.key || !!document.querySelector(".md-np, .md-yt"); el.hidden = hide; document.body.classList.toggle("has-mini", !hide); if (hide || !MP.it) { if (hide && isOpen) open(false); return; }
    if (last !== MP.key) { last = MP.key; cv.replaceChildren(mdCover2(MP.it, "md-cv sm")); ttl.textContent = MP.it.name || "Canción"; sub.textContent = mdWho(MP.it); place(); }
    const on = mpOn() && !MP.loading; disc.classList.toggle("spin", on); disc.classList.toggle("ld", !!MP.loading);
    pp.replaceChildren(ico(on ? "pause" : "play")); const a = MP.a; fill.style.transform = "scaleX(" + (a && a.duration ? Math.min(1, a.currentTime / a.duration) : 0) + ")";
  });
  new MutationObserver(() => mpEmit()).observe(document.body, { childList: true });
})();

/* me gusta de canciones (los cuenta el servidor, asi cuentan todos) */
async function mdLike(it, on) { it.liked = on; it.lk = Math.max(0, (it.lk || 0) + (on ? 1 : -1)); hubSend({ t: "mlike", uid: it.uid, id: it.id, on }); }
