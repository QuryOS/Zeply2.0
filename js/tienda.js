/* Perfil de vendedor: tienda con productos (foto, nombre, precio, descripcion) */
Object.assign(ICON, { store: '<svg viewBox="0 0 24 24"><path d="M4 9l1.5-5h13L20 9"/><path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9"/><path d="M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/></svg>' });
const SHOP_MAX = 30;
const SHOP_CATS = [["tel", "Teléfonos"], ["ele", "Electrónica"], ["ropa", "Ropa y calzado"], ["hogar", "Hogar"], ["comida", "Comida"], ["veh", "Vehículos"], ["belleza", "Belleza y salud"], ["dep", "Deportes"], ["ninos", "Niños y juguetes"], ["serv", "Servicios"], ["otros", "Otros"]];
const CAT_REL = { tel: ["ele"], ele: ["tel"], ropa: ["belleza"], belleza: ["ropa"], hogar: ["ele"], veh: [] };
const catName = (k) => (SHOP_CATS.find((c) => c[0] === k) || [0, ""])[1];
const tagList = (x) => String(x.tags || "").split(",").map((t) => clean(t, 20).toLowerCase()).filter(Boolean).slice(0, 3);
Object.assign(ICON, { starf: '<svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z"/></svg>' });
const starsEl = (v, big) => h("span", { class: "stars" + (big ? " big" : "") }, [1, 2, 3, 4, 5].map((i) => h("span", { class: "st" + (v >= i - 0.25 ? " on" : v >= i - 0.75 ? " half" : "") }, ico("starf"))));
const RV = {}; let rvT = {};
async function rvLoad(owner, items, done) {
  const ids = items.map((x) => x.id); if (!ids.length || !S.hubOk || Date.now() - (rvT[owner] || 0) < 10000) return; rvT[owner] = Date.now();
  const l = await hubReq({ t: "rvstat", uid: owner, ids }); if (!Array.isArray(l)) return; let ch = false;
  l.forEach((r) => { const k = owner + ":" + r.id, o = RV[k]; if (!o || o.n !== r.n || o.avg !== r.avg) { RV[k] = r; ch = true; } }); if (ch && done) done();
}
const rvLine = (owner, x) => { const r = RV[owner + ":" + x.id]; return r && r.n ? h("div", { class: "rv-l" }, starsEl(r.avg), h("small", null, r.avg + " (" + r.n + ")")) : null; };
/* lo que miras define lo que te recomendamos */
async function pvBump(x) { const d = (await KV.get("pview")) || {}; if (x.cat) d[x.cat] = Math.min(60, (d[x.cat] || 0) + 1); tagList(x).forEach((t) => (d["#" + t] = Math.min(60, (d["#" + t] || 0) + 1))); KV.set("pview", d); return d; }
function prodRecs(x, owner, hist) {
  const out = [], push = (u, c, list) => list.forEach((y) => { if (y.kind !== "prod" || (u === owner.id && y.id === x.id)) return; let sc = 0; const tg = tagList(x), tg2 = tagList(y);
    if (x.cat && y.cat === x.cat) sc += 5; else if (x.cat && (CAT_REL[x.cat] || []).includes(y.cat)) sc += 2; tg.forEach((t) => { if (tg2.includes(t)) sc += 3; }); if (u !== owner.id) sc += 1;
    sc += Math.min(2, ((hist && (hist[y.cat] || 0)) || 0) / 4); if (sc > 0) out.push({ x: y, c, sc }); });
  Object.keys(PF.from).forEach((u) => { if (S.contacts[u]) push(u, S.contacts[u], PF.from[u]); }); push(S.me.id, S.me, PF.mine);
  return out.sort((a, b) => b.sc - a.sc || b.x.ts - a.x.ts).slice(0, 8);
}
const validShop = (s) => (s && typeof s.n === "string" && clean(s.n, 40) ? { n: clean(s.n, 40), d: clean(s.d, 200) } : null);
const shopInfo = (c, mine) => (mine ? (S.me.shop && S.me.shop.on !== false && S.me.shop.n ? S.me.shop : null) : c.shop || null);
const prodsOf = (c, mine) => (mine ? PF.mine : PF.from[c.id] || []).filter((x) => x.kind === "prod").sort((a, b) => b.ts - a.ts);
const prodSrc = (x) => "data:" + x.mime + ";base64," + x.data;
const shopSync = () => pushSet();

function shopSetup(after) {
  const cur = S.me.shop || {}, nm = h("input", { type: "text", id: "sh-n", maxlength: 40, value: cur.n || "", placeholder: "Nombre de la tienda", autocomplete: "off" }), ds = h("textarea", { id: "sh-d", maxlength: 200, rows: 3, placeholder: "Qué vendes (opcional)" }, cur.d || "");
  const ok = h("button", { class: "stc-save", type: "button", onclick: () => {
    const n = clean(nm.value, 40); if (!n) { toast("Ponle un nombre a tu tienda."); nm.focus(); return; }
    S.me.shop = { on: true, n, d: clean(ds.value, 200) }; persist.me(); shopSync(); closeOverlay(); toast("Tienda guardada."); after && after();
  } }, "Guardar");
  const items = [h("label", { class: "field", for: "sh-n" }, "Nombre", nm), h("label", { class: "field", for: "sh-d" }, "Descripción", ds), ok];
  if (cur.n) items.push(h("button", { class: "btn ghost danger", type: "button", onclick: () => sheet([{ label: "Cerrar mi tienda", danger: true, confirm: true, fn: () => { S.me.shop = Object.assign({}, S.me.shop, { on: false }); persist.me(); shopSync(); closeOverlay(); toast("Tienda cerrada."); after && after(true); } }]) }, "Cerrar mi tienda"));
  openOverlay(h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), h("span", { class: "stc-n" }, "Mi tienda")), h("div", { class: "sk-body pk" }, items)));
}

function prodEditor(x, after) {
  let img = x ? { data: x.data, mime: x.mime, w: x.w, h: x.h } : null;
  const box = h("button", { class: "pe-img", type: "button", "aria-label": "Elegir foto del producto" }), paint = () => { box.textContent = ""; if (img) box.append(h("img", { src: prodSrc(img), alt: "Producto" })); else box.append(ico("image"), h("span", null, "Foto del producto")); }; paint();
  box.onclick = () => pickImage(async (f) => { try { let q = 0.78, max = 900, r; for (let i = 0; i < 4; i++) { r = await resizeImage(f, max, q); if (r.dataUrl.length < 150000) break; q -= 0.1; max -= 150; } img = { data: r.dataUrl.split(",")[1], mime: "image/jpeg", w: r.w, h: r.h }; paint(); } catch (e) { toast("No pude leer esa imagen."); } });
  const nm = h("input", { type: "text", id: "pe-n", maxlength: 60, value: x ? x.name : "", placeholder: "Nombre del producto", autocomplete: "off" }), pr = h("input", { type: "text", id: "pe-p", maxlength: 20, value: x ? x.price : "", placeholder: "Ej. $5, $12.50 o Consultar", autocomplete: "off" }), ds = h("textarea", { id: "pe-d", maxlength: 400, rows: 4, placeholder: "Describe tu producto" }, x ? x.text : "");
  let cat = x ? x.cat || "" : ""; const tg = h("input", { type: "text", id: "pe-t", maxlength: 60, value: x ? x.tags || "" : "", placeholder: "Ej. iphone, 128gb, usado", autocomplete: "off" });
  const chips = h("div", { class: "cat-chips", role: "group", "aria-label": "Categoría" }, SHOP_CATS.map(([k, n]) => h("button", { class: "cat-c" + (cat === k ? " on" : ""), type: "button", "data-k": k, onclick: () => { cat = k; chips.querySelectorAll(".cat-c").forEach((b) => b.classList.toggle("on", b.dataset.k === k)); } }, n)));
  const ok = h("button", { class: "stc-save", type: "button", onclick: () => {
    const name = clean(nm.value, 60); if (!img) { toast("Agrega una foto."); return; } if (!name) { toast("Ponle nombre al producto."); nm.focus(); return; } if (!cat) { toast("Elige una categoría."); return; }
    const fields = { cat, tags: tg.value.split(",").map((t) => clean(t, 20).toLowerCase()).filter(Boolean).slice(0, 3).join(","), name, price: clean(pr.value, 20), text: clean(ds.value, 400), mime: img.mime, data: img.data, w: img.w, h: img.h };
    if (x) { Object.assign(x, fields); pfSave(); pfTargets("prod").forEach((u) => sendSlow(u, () => pfPayload(x))); }
    else if (!pfAdd(Object.assign({ kind: "prod" }, fields))) return;
    closeOverlay(); after && after();
  } }, "Guardar");
  const items = [box, h("label", { class: "field", for: "pe-n" }, "Nombre", nm), h("label", { class: "field", for: "pe-p" }, "Precio", pr), h("div", { class: "field" }, h("span", null, "Categoría"), chips), h("label", { class: "field", for: "pe-t" }, "Etiquetas (hasta 3, separadas por coma)", tg), h("label", { class: "field", for: "pe-d" }, "Descripción", ds), ok];
  if (x) items.push(h("button", { class: "btn ghost", type: "button", onclick: () => prodView(x, S.me) }, "Ver calificaciones y comentarios"));
  if (x) items.push(h("button", { class: "btn ghost danger", type: "button", onclick: () => sheet([{ label: "Eliminar producto", danger: true, confirm: true, fn: () => { pfDel(x.id); closeOverlay(); after && after(); } }]) }, "Eliminar producto"));
  openOverlay(h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), h("span", { class: "stc-n" }, x ? "Editar producto" : "Nuevo producto")), h("div", { class: "sk-body pk" }, items)));
}

function prodView(x, c) {
  const mine = c.id === S.me.id, hist0 = KV.get("pview");
  const ask = async () => {
    const blob = await (await fetch(prodSrc(x))).blob(), f = new File([blob], "producto.jpg", { type: x.mime });
    closeOverlay(); closeOverlay(); ensureChat("u:" + c.id); go("chat", "u:" + c.id);
    setTimeout(() => attachPreview("u:" + c.id, f, false, "Hola, me interesa: " + x.name + (x.price ? " (" + x.price + ")" : "")), 350);
  };
  const rv = h("div", { class: "pv-rv" }), recs = h("div", { class: "pv-recs" });
  const chipsRow = h("div", { class: "pv-tags" }, x.cat ? h("span", { class: "cat-c on" }, catName(x.cat)) : null, tagList(x).map((t) => h("span", { class: "cat-c" }, "#" + t)));
  const seller = h("button", { class: "pv-sel", type: "button", onclick: () => { if (!mine) { closeOverlay(); openShop(c, false); } } }, avatarEl(c, "av sm"), h("div", null, h("b", null, mine ? "Tu tienda" : (shopInfo(c, false) || {}).n || fullName(c)), h("span", null, mine ? "Así lo ven los demás" : "Vendedor: " + fullName(c))));
  const body = h("div", { class: "sk-body pk" }, h("img", { class: "pv-big", src: prodSrc(x), alt: x.name, onclick: () => lightbox(prodSrc(x)) }), h("div", { class: "pd-h" }, h("b", null, x.name), x.price ? h("span", { class: "pd-pr" }, x.price) : null), chipsRow, rvLine(c.id, x), x.text ? h("p", { class: "pd-t" }, linkify(x.text)) : null, seller,
    mine ? null : h("button", { class: "stc-save", type: "button", onclick: ask }, ico("chat2"), " Chatear con el vendedor"), rv, h("h3", { class: "pv-h" }, "Más como esto"), recs);
  const ov = h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), h("span", { class: "stc-n" }, clean(x.name, 40))), body);
  openOverlay(ov);
  pvBump(x).then((hist) => { const rs = prodRecs(x, c, hist); recs.replaceChildren(...(rs.length ? [h("div", { class: "pv-row" }, rs.map((r) => h("button", { class: "prod rec", type: "button", onclick: () => { closeOverlay(); prodView(r.x, r.c); } }, h("img", { src: prodSrc(r.x), alt: r.x.name, loading: "lazy" }), h("b", null, r.x.name), r.x.price ? h("span", null, r.x.price) : null, h("small", null, r.c.id === S.me.id ? "Tú" : fullName(r.c)))))] : [h("p", { class: "md-empty", style: "padding:6px 0" }, "Cuando otros vendedores publiquen productos parecidos, aparecerán aquí.")])); const ids = rs.reduce((m, r) => ((m[r.c.id] = m[r.c.id] || []).push(r.x), m), {}); Object.keys(ids).forEach((u) => rvLoad(u, ids[u], () => {})); });
  prodReviews(rv, x, c, mine);
}
/* calificaciones con estrellas y comentarios (los guarda el servidor: los ve todo el que mira el producto) */
async function prodReviews(box, x, c, mine) {
  const tok = (box._t = (box._t || 0) + 1); let sel = 0;
  const summary = h("div", { class: "rv-sum" }), pick = h("div", { class: "rv-pick" }), inp = h("input", { id: "rv-in", type: "text", maxlength: 300, placeholder: mine ? "Responde a tus clientes" : "Cuenta tu experiencia (opcional)", "aria-label": "Comentario" }), list = h("div", { class: "cm-sec", style: "padding:0" });
  const paintPick = () => pick.replaceChildren(...[1, 2, 3, 4, 5].map((i) => h("button", { class: "st" + (sel >= i ? " on" : ""), type: "button", "aria-label": i + (i === 1 ? " estrella" : " estrellas"), onclick: () => { sel = sel === i ? 0 : i; paintPick(); } }, ico("starf"))));
  paintPick();
  const paint = (l) => { if (box._t !== tok) return; const rs = l.filter((r) => r.s), avg = rs.length ? Math.round((rs.reduce((a, r) => a + r.s, 0) / rs.length) * 10) / 10 : 0;
    RV[c.id + ":" + x.id] = { id: x.id, n: rs.length, avg }; summary.replaceChildren(...(rs.length ? [h("b", { class: "rv-n" }, avg), starsEl(avg, true), h("small", null, rs.length + (rs.length === 1 ? " calificación" : " calificaciones"))] : [h("small", null, "Aún sin calificaciones")]));
    const my = l.find((r) => r.u === S.me.id && r.s); if (my && !sel) { sel = my.s; paintPick(); }
    list.replaceChildren(...(l.length ? l.slice().reverse().map((r) => { const me = r.u === S.me.id, ct = S.contacts[r.u]; return h("div", { class: "cm-r" }, avatarEl(me ? S.me : ct || { name: r.n, id: r.u }, "av sm"), h("div", null, h("b", null, me ? "Tú" : ct ? fullName(ct) : r.n, h("small", null, mdAgo(r.ts))), r.s ? starsEl(r.s) : null, r.t ? h("span", null, r.t) : null), me || mine ? h("button", { class: "md-mo", type: "button", "aria-label": "Borrar", onclick: async () => { const n = await hubReq({ t: "cdel", uid: c.id, id: x.id, ts: r.ts, w: 1 }); if (Array.isArray(n)) { if (me) sel = 0, paintPick(); paint(n); } } }, icon("trash")) : null); }) : [h("p", { class: "md-empty", style: "padding:6px 0" }, "Sé el primero en opinar.")])); };
  const send = async () => { const tx = inp.value.trim(); if (!tx && !sel) return toast("Elige estrellas o escribe un comentario."); if (!S.hubOk) return toast("Sin conexión con el servidor."); const r = await hubReq({ t: "cput", uid: c.id, id: x.id, text: tx, rv: 1, s: mine ? 0 : sel, w: 1 }); if (Array.isArray(r)) { inp.value = ""; paint(r); toast("Listo."); } else toast("No se pudo enviar."); };
  box.replaceChildren(h("h3", { class: "pv-h" }, "Calificaciones y comentarios"), summary, mine ? null : h("div", { class: "rv-me" }, h("span", null, "Tu calificación"), pick), h("div", { class: "cm-in" }, inp, h("button", { type: "button", onclick: send }, "Enviar")), list);
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
  const l = await hubReq({ t: "clist", uid: c.id, id: x.id, w: 1 }); paint(Array.isArray(l) ? l : []);
}

function openShop(c, mine) {
  const body = h("div", { class: "sk-body pk shop" }), title = h("span", { class: "stc-n" });
  const paint = () => {
    const info = shopInfo(c, mine); body.textContent = "";
    if (!info) { if (mine) { closeOverlay(); } return; }
    title.textContent = info.n;
    if (info.d) body.append(h("p", { class: "shop-d" }, linkify(info.d)));
    if (mine) body.append(h("div", { class: "shop-acts" }, h("button", { class: "btn", type: "button", onclick: () => prodEditor(null, paint) }, ico("plus"), "Agregar producto"), h("button", { class: "btn ghost", type: "button", onclick: () => shopSetup(paint) }, ico("pen"), "Editar")));
    const ps = prodsOf(c, mine);
    body.append(ps.length ? h("div", { class: "shop-grid" }, ps.map((x) => h("button", { class: "prod", type: "button", onclick: () => (mine ? prodEditor(x, paint) : prodView(x, c)) }, h("img", { src: prodSrc(x), alt: x.name, loading: "lazy" }), h("b", null, x.name), x.price ? h("span", null, x.price) : null, rvLine(c.id, x)))) : h("div", { class: "shop-empty" }, ico("store"), h("span", null, mine ? "Agrega tu primer producto." : "Todavía no hay productos para mostrar.")));
  };
  paint(); rvLoad(c.id, prodsOf(c, mine), paint);
  openOverlay(h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("close")), title), body));
}
const shopOpenOwn = () => { if (shopInfo(S.me, true)) openShop(S.me, true); else shopSetup(() => { if (shopInfo(S.me, true)) setTimeout(() => openShop(S.me, true), 200); }); };
