/* Controles del sistema (pantalla de bloqueo y notificaciones) y video flotante (imagen en imagen) para cuando sales de la app. */
(function () {
  if (!("mediaSession" in navigator)) return; const ms = navigator.mediaSession;
  const art = (b64) => (b64 ? [{ src: "data:image/jpeg;base64," + b64, sizes: "512x512", type: "image/jpeg" }] : [{ src: new URL("icons/icon-192.png", location.href).href, sizes: "192x192", type: "image/png" }]);
  const set = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) {} };
  const pos = (el) => { try { if (el && isFinite(el.duration) && el.duration > 0) ms.setPositionState({ duration: el.duration, position: Math.min(el.currentTime, el.duration), playbackRate: el.playbackRate || 1 }); } catch (e) {} };
  let owner = "", lastKey = "";
  function musicHandlers() {
    owner = "music";
    set("play", () => { if (MP.a) MP.a.play().catch(() => {}); }); set("pause", () => { if (MP.a) MP.a.pause(); });
    set("previoustrack", () => mpStep(-1)); set("nexttrack", () => mpStep(1));
    set("seekbackward", (d) => { if (MP.a) MP.a.currentTime = Math.max(0, MP.a.currentTime - ((d && d.seekOffset) || 10)); }); set("seekforward", (d) => { if (MP.a) MP.a.currentTime += (d && d.seekOffset) || 10; });
    set("seekto", (d) => { if (MP.a && d && isFinite(d.seekTime)) MP.a.currentTime = d.seekTime; }); set("stop", null); set("enterpictureinpicture", null);
  }
  MPS.add(() => {
    if (typeof GV !== "undefined" && GV.mode !== "off" && GV.it) return;
    if (!MP.key || !MP.it) { if (owner === "music") { ms.metadata = null; ms.playbackState = "none"; owner = ""; lastKey = ""; } return; }
    if (owner !== "music") musicHandlers();
    if (lastKey !== MP.key) { lastKey = MP.key; try { ms.metadata = new MediaMetadata({ title: MP.it.name || "Canción", artist: mdWho(MP.it), album: "Zeply", artwork: art(MP.it.cover) }); } catch (e) {} }
    ms.playbackState = MP.loading ? "paused" : mpOn() ? "playing" : "paused"; pos(MP.a);
  });
  /* video: controles del sistema y paso automatico a imagen en imagen al salir de la app */
  window.gvSession = function (it, list) {
    owner = "video"; lastKey = ""; const v = GV.v;
    try { ms.metadata = new MediaMetadata({ title: it.name || "Video", artist: mdWho(it), album: "Zeply", artwork: art(it.poster) }); } catch (e) {}
    set("play", () => v.play().catch(() => {})); set("pause", () => v.pause());
    const i = (list || []).findIndex((y) => vKey(y) === vKey(it)), nx = i >= 0 && i < list.length - 1 ? list[i + 1] : null, pv = i > 0 ? list[i - 1] : null;
    set("nexttrack", nx ? () => gvPlay(nx, list) : null); set("previoustrack", pv ? () => gvPlay(pv, list) : null);
    set("seekbackward", () => { v.currentTime = Math.max(0, v.currentTime - 10); }); set("seekforward", () => { v.currentTime += 10; }); set("seekto", (d) => { if (d && isFinite(d.seekTime)) v.currentTime = d.seekTime; });
    set("enterpictureinpicture", () => gvPip()); v.autoPictureInPicture = true; v.disablePictureInPicture = false;
  };
  window.gvSessionEnd = function () { if (owner === "video") { owner = ""; ms.metadata = null; ms.playbackState = "none"; ["play", "pause", "previoustrack", "nexttrack", "seekbackward", "seekforward", "seekto", "enterpictureinpicture"].forEach((a) => set(a, null)); mpEmit(); } };
  document.addEventListener("visibilitychange", () => { if (document.hidden && owner === "video" && GV.v && !GV.v.paused && !GV.isFr) gvPip(); });
  const vs = () => { if (owner === "video" && GV.v) { ms.playbackState = GV.v.paused ? "paused" : "playing"; pos(GV.v); } };
  document.addEventListener("play", vs, true); document.addEventListener("pause", vs, true); document.addEventListener("timeupdate", vs, true);
})();
async function gvPip() {
  const v = GV.v; if (!v || GV.isFr || !document.pictureInPictureEnabled) return false;
  try { if (document.pictureInPictureElement === v) { await document.exitPictureInPicture(); return true; } if (v.readyState < 1) return false; await v.requestPictureInPicture(); return true; } catch (e) { return false; }
}
