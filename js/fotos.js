/* Ver fotos con zoom (pellizco, doble toque, arrastre) y editor de marcas antes de enviar. */
Object.assign(ICON, {
  marker: '<svg viewBox="0 0 24 24"><path d="M4 20h6M14 4l6 6-8 8-6-6 8-8zM6 14l-2 6 6-2"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M5 19L19 5M9 5h10v10"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10"/></svg>',
});

function zoomView(src, lk) {
  const img = h("img", { src, alt: "Foto", draggable: false }), st = h("div", { class: "zv" }, img, h("button", { class: "zv-x", type: "button", "aria-label": "Cerrar", onpointerdown: (e) => e.stopPropagation(), onpointerup: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); closeOverlay(); } }, ico("close")), lk ? photoLikeBtn(lk) : null);
  let s = 1, x = 0, y = 0, d0 = 0, s0 = 1, x0 = 0, y0 = 0, c0 = { x: 0, y: 0 }, p0 = { x: 0, y: 0 }, moved = 0, lastTap = 0, tapT = 0;
  const pts = new Map(), MAX = 6;
  const lim = () => { const vw = st.clientWidth, vh = st.clientHeight, mx = Math.max(0, (img.offsetWidth * s - vw) / 2), my = Math.max(0, (img.offsetHeight * s - vh) / 2); x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); };
  const apply = () => { lim(); img.style.transform = "translate(" + x + "px," + y + "px) scale(" + s + ")"; };
  const zoomAt = (px, py, s2) => { s2 = Math.max(1, Math.min(MAX, s2)); const cx = st.clientWidth / 2, cy = st.clientHeight / 2; x = px - cx - (px - cx - x) * s2 / s; y = py - cy - (py - cy - y) * s2 / s; s = s2; if (s === 1) { x = 0; y = 0; } apply(); };
  const mid = () => { const a = [...pts.values()]; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }; };
  const rebase = () => { x0 = x; y0 = y; s0 = s; if (pts.size === 2) { const m = mid(); d0 = m.d || 1; c0 = { x: m.x, y: m.y }; } else if (pts.size === 1) { const a = [...pts.values()][0]; p0 = { x: a.x, y: a.y }; } };
  st.addEventListener("pointerdown", (e) => { try { st.setPointerCapture(e.pointerId); } catch (x) {} pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) moved = 0; rebase(); });
  st.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size >= 2) { const m = mid(); moved = 99; s = Math.max(1, Math.min(MAX, s0 * m.d / d0)); x = x0 + (m.x - c0.x); y = y0 + (m.y - c0.y); if (s === 1) { x = 0; y = 0; } apply(); }
    else if (s > 1) { const dx = e.clientX - p0.x, dy = e.clientY - p0.y; moved = Math.max(moved, Math.hypot(dx, dy)); x = x0 + dx; y = y0 + dy; apply(); }
    else moved = Math.max(moved, Math.hypot(e.clientX - p0.x, e.clientY - p0.y));
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (pts.size) { rebase(); return; }
    if (e.type === "pointercancel" || moved > 8) return;
    const now = Date.now();
    if (now - lastTap < 300) { clearTimeout(tapT); lastTap = 0; zoomAt(e.clientX, e.clientY, s > 1.05 ? 1 : 2.6); return; }
    lastTap = now;
  };
  st.addEventListener("pointerup", up); st.addEventListener("pointercancel", up);
  st.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, s * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); }, { passive: false });
  st.addEventListener("contextmenu", (e) => e.preventDefault());
  openOverlay(st, () => clearTimeout(tapT));
}

/* ---------- editor de marcas ---------- */
const PE_COLORS = ["#ff3b30", "#ffd60a", "#34c759", "#0a84ff", "#ffffff", "#111111"];
function photoEdit(file, cb) {
  const url = URL.createObjectURL(file), im = new Image();
  im.onload = () => {
    const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), W = Math.round(im.naturalWidth * k), H = Math.round(im.naturalHeight * k);
    const cv = h("canvas", { width: W, height: H, class: "pe-cv" }), g = cv.getContext("2d"), strokes = []; let tool = "pen", color = PE_COLORS[0], cur = null;
    const base = Math.max(W, H) / 105;
    const draw = () => {
      g.globalAlpha = 1; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H);
      for (const t of strokes) {
        g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = t.color; g.fillStyle = t.color; g.lineWidth = t.w; g.globalAlpha = t.tool === "hl" ? 0.38 : 1;
        const p = t.pts; if (!p.length) continue;
        if (t.tool === "arrow") {
          const a = p[0], b = p[p.length - 1], ang = Math.atan2(b.y - a.y, b.x - a.x), hl = t.w * 4.2;
          if (Math.hypot(b.x - a.x, b.y - a.y) < 4) continue;
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
          g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - hl * Math.cos(ang - 0.45), b.y - hl * Math.sin(ang - 0.45)); g.moveTo(b.x, b.y); g.lineTo(b.x - hl * Math.cos(ang + 0.45), b.y - hl * Math.sin(ang + 0.45)); g.stroke();
        } else {
          g.beginPath(); g.moveTo(p[0].x, p[0].y); if (p.length === 1) g.lineTo(p[0].x + 0.01, p[0].y); for (let i = 1; i < p.length; i++) g.lineTo(p[i].x, p[i].y); g.stroke();
        }
      }
      g.globalAlpha = 1;
    };
    const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
    cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); cur = { tool, color, w: base * (tool === "hl" ? 4 : tool === "arrow" ? 1.3 : 1), pts: [pos(e)] }; strokes.push(cur); draw(); });
    cv.addEventListener("pointermove", (e) => { if (!cur) return; cur.pts.push(pos(e)); draw(); });
    const end = () => { cur = null; }; cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
    const fit = () => { const box = body.getBoundingClientRect(), r = Math.min((box.width - 14) / W, (box.height - 14) / H); cv.style.width = Math.floor(W * r) + "px"; cv.style.height = Math.floor(H * r) + "px"; };
    const tb = (ic, label, fn) => { const b = h("button", { class: "pe-t", type: "button", "aria-label": label, title: label, onclick: () => fn(b) }, ico(ic)); return b; };
    const tools = {}, sel = (k) => { tool = k; Object.keys(tools).forEach((n) => tools[n].classList.toggle("on", n === k)); };
    tools.pen = tb("pen", "Lápiz", () => sel("pen")); tools.hl = tb("marker", "Resaltador", () => sel("hl")); tools.arrow = tb("arrow", "Flecha", () => sel("arrow")); tools.pen.classList.add("on");
    const sw = PE_COLORS.map((c) => h("button", { class: "pe-c" + (c === color ? " on" : ""), type: "button", "aria-label": "Color", style: "background:" + c, onclick: (e) => { color = c; sw.forEach((s) => s.classList.toggle("on", s === e.currentTarget)); } }));
    let done = false;
    const finish = () => { if (done) return; done = true; if (!strokes.length) { closeOverlay(); return; } cv.toBlob((bl) => { closeOverlay(); if (bl) cb(new File([bl], (file.name || "foto").replace(/\.[a-z0-9]+$/i, "") + "-marcas.jpg", { type: "image/jpeg" })); }, "image/jpeg", 0.92); };
    const body = h("div", { class: "pe-body" }, cv);
    const ov = h("div", { class: "sk-ed pe" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cancelar", onclick: () => { done = true; closeOverlay(); } }, icon("close")), h("span", { style: "flex:1" }), tb("undo", "Deshacer", () => { strokes.pop(); draw(); }), h("button", { class: "ib send", type: "button", "aria-label": "Listo", onclick: finish }, ico("check"))),
      body, h("div", { class: "pe-bar" }, h("div", { class: "pe-row" }, Object.values(tools)), h("div", { class: "pe-row" }, sw)));
    openOverlay(ov, () => URL.revokeObjectURL(url)); draw(); fit(); addEventListener("resize", fit);
  };
  im.onerror = () => { URL.revokeObjectURL(url); toast("No se pudo abrir la foto."); }; im.src = url;
}

/* me gusta de la foto de perfil o portada: lo cuenta el servidor y lo ve cualquiera que abra la foto */
function photoLikeBtn(lk) {
  const mine = lk.o === S.me.id, num = h("span"), b = h("button", { class: "zv-lk", type: "button", "aria-label": "Me gusta", onpointerdown: (e) => e.stopPropagation(), onpointerup: (e) => e.stopPropagation() }, ico("heart"), num);
  const paint = () => { const st = psGet(lk.o, lk.k) || {}; b.classList.toggle("on", !!st.me); num.textContent = st.lk || ""; };
  b.onclick = (e) => { e.stopPropagation(); if (mine) return toast("Así te ven los demás."); if (!S.hubOk) return toast("Sin conexión con el servidor."); const st = psGet(lk.o, lk.k) || {}; psSet(lk.o, { id: lk.k }, false, !st.me); paint(); };
  paint(); delete psTm[lk.o]; psLoad(lk.o, [{ id: lk.k }], paint); return b;
}
