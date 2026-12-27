/* Fuegos artificiales de fin de año.
   Libreria: fireworks-js (MIT, https://github.com/crashmax-dev/fireworks-js), cargada solo cuando se necesita.
   Sin internet se usa un respaldo propio mas sencillo. */
const NY = { lib: null, run: null };
const nyLoad = () => NY.lib || (NY.lib = new Promise((ok) => {
  let done = false; const end = (v) => { if (!done) { done = true; ok(v); } };
  const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/fireworks-js@2.10.8/dist/index.umd.js"; s.crossOrigin = "anonymous";
  s.onload = () => end((window.Fireworks && window.Fireworks.default) || null); s.onerror = () => end(null); document.head.append(s); setTimeout(() => end(null), 9000);
}));
function nyFallback(box) { /* cohetes y chispas en un canvas, por si la libreria no carga */
  const cv = document.createElement("canvas"), cx = cv.getContext("2d"); box.append(cv); let W = 0, H = 0, raf = 0, rk = [], pt = [], last = 0, live = true;
  const fit = () => { W = cv.width = box.clientWidth; H = cv.height = box.clientHeight; }; fit(); addEventListener("resize", fit);
  const boom = (x, y) => { const hue = Math.random() * 360, n = 60; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, v = 1 + Math.random() * 3.2; pt.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, hue }); } };
  const frame = (t) => {
    if (!live) return; raf = requestAnimationFrame(frame); cx.globalCompositeOperation = "destination-out"; cx.fillStyle = "rgba(0,0,0,.22)"; cx.fillRect(0, 0, W, H); cx.globalCompositeOperation = "lighter";
    if (t - last > 380) { last = t; rk.push({ x: W * (0.15 + Math.random() * 0.7), y: H, vy: -(H / 70) * (0.9 + Math.random() * 0.5), ty: H * (0.18 + Math.random() * 0.35) }); }
    rk = rk.filter((r) => { r.y += r.vy; cx.fillStyle = "#ffd9a0"; cx.fillRect(r.x, r.y, 2, 6); if (r.y <= r.ty) { boom(r.x, r.y); return false; } return true; });
    pt = pt.filter((p) => { p.x += p.vx; p.y += p.vy; p.vy += 0.035; p.vx *= 0.985; p.l -= 0.012; if (p.l <= 0) return false; cx.fillStyle = "hsla(" + p.hue + ",100%,60%," + p.l + ")"; cx.fillRect(p.x, p.y, 2.4, 2.4); return true; });
  };
  raf = requestAnimationFrame(frame);
  return { waitStop() { live = false; cancelAnimationFrame(raf); removeEventListener("resize", fit); }, stop() { this.waitStop(); } };
}
async function nyShow(ms, big, label) {
  if (NY.run) return; NY.run = true;
  const box = h("div", { class: "ny-fx", "aria-hidden": "true" }), msg = label ? h("div", { class: "ny-msg" }, label) : null; document.body.append(box); if (msg) document.body.append(msg);
  const F = await nyLoad(); let fw = null;
  try {
    if (F) { fw = new F(box, { autoresize: true, opacity: 0.5, acceleration: 1.05, friction: 0.97, gravity: 1.5, particles: big ? 90 : 55, explosion: big ? 7 : 5, intensity: big ? 42 : 28, traceLength: 3, traceSpeed: 10, flickering: 50, lineStyle: "round", hue: { min: 0, max: 360 }, delay: { min: 28, max: 55 }, brightness: { min: 50, max: 80 }, mouse: { click: false, move: false, max: 1 } }); fw.start(); }
    else fw = nyFallback(box);
  } catch (e) { fw = nyFallback(box); }
  await new Promise((r) => setTimeout(r, ms));
  try { if (fw.waitStop) await fw.waitStop(true); else fw.stop(); } catch (e) { try { fw.stop(); } catch (e2) {} }
  box.classList.add("out"); if (msg) msg.classList.add("out"); await new Promise((r) => setTimeout(r, 700)); box.remove(); if (msg) msg.remove(); NY.run = false;
}
/* cuando sale solo: el 31 (y el 1) una vez al abrir la app, y a las 00:00 el show grande */
const nyGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, nySet = (k) => { try { localStorage.setItem(k, "1"); } catch (e) {} };
function nyCheck() {
  if (!S.me || S.me.nyOn === false || NY.run || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const d = new Date(), m = d.getMonth(), day = d.getDate(), y = d.getFullYear(), hr = d.getHours();
  const eve = m === 11 && day === 31, ny = m === 0 && day === 1, yr = eve ? y + 1 : y;
  if (ny && hr < 3 && !nyGet("zp-ny-mid-" + yr)) { nySet("zp-ny-mid-" + yr); nySet("zp-ny-open-" + yr + "-1"); return void nyShow(70000, true, "¡Feliz " + yr + "!"); }
  const k = "zp-ny-open-" + yr + "-" + (ny ? 1 : 0);
  if ((eve || ny) && !nyGet(k)) { nySet(k); nyShow(9000, false, ny ? "¡Feliz " + yr + "!" : ""); }
}
let nyTm = 0;
function nyInit() {
  nyCheck(); clearTimeout(nyTm); const d = new Date();
  if (d.getMonth() === 11 && d.getDate() === 31) { const at = new Date(d.getFullYear() + 1, 0, 1, 0, 0, 0).getTime() - Date.now(); if (at > 0) nyTm = setTimeout(() => { const yr = new Date().getFullYear(); if (S.me && S.me.nyOn !== false && !nyGet("zp-ny-mid-" + yr)) { nySet("zp-ny-mid-" + yr); nyShow(70000, true, "¡Feliz " + yr + "!"); } }, at); }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.me) nyInit(); });
