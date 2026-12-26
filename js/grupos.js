/* Grupos: administradores, quitar participantes, silenciar, compartir y quien puede anadir. */
const gAdmin = (g, u) => !!g && (u === g.creator || (g.admins || []).includes(u));
const gCanAdd = (g, u) => gAdmin(g, u) || ((g.addBy || "all") === "all" && g.members.some((m) => m.id === u));
const slimCard = (m) => ({ id: m.id, name: m.name, surname: m.surname, number: m.number || "", pubEnc: m.pubEnc, pubSig: m.pubSig });
const gName = (id) => (id === S.me.id ? "Tú" : fullName(S.contacts[id] || { name: "Alguien", surname: "" }));

/* manda el estado del grupo (miembros, admins, permisos) a todos, incluidos los que acaban de salir */
async function gBroadcast(g, extra) {
  const pl = { k: "gupd", g: g.id, members: g.members.map(slimCard), admins: g.admins || [], addBy: g.addBy || "all" };
  const to = new Set(g.members.map((m) => m.id).concat(extra || [])); to.delete(S.me.id);
  await Promise.all([...to].map((u) => sendRaw(u, pl).catch(() => {})));
}
function gChange(g, fn, extra) { fn(); persist.groups(); refreshUI(); if (S.view === "profile") renderProfile(S.param); gBroadcast(g, extra); }
function gPromote(g, uid, on) { gChange(g, () => { g.admins = (g.admins || []).filter((i) => i !== uid); if (on) g.admins.push(uid); sysMsg("g:" + g.id, on ? "Hiciste administrador a " + gName(uid) : "Quitaste a " + gName(uid) + " como administrador"); }); }
function gKick(g, uid) { gChange(g, () => { g.members = g.members.filter((m) => m.id !== uid); g.admins = (g.admins || []).filter((i) => i !== uid); sysMsg("g:" + g.id, "Quitaste a " + gName(uid) + " del grupo"); }, [uid]); }
function gSetAddBy(g, v) { gChange(g, () => { g.addBy = v; sysMsg("g:" + g.id, v === "admins" ? "Ahora solo los administradores añaden personas" : "Ahora todos pueden añadir personas"); }); }

async function gupdHandle(env, c, p) {
  const g = S.groups[p.g]; if (!g || !gAdmin(g, env.from) || !Array.isArray(p.members)) return;
  const old = g.members.map((m) => m.id), members = [];
  for (const mc of p.members.slice(0, 150)) {
    if (!mc || typeof mc.id !== "string") continue; if (mc.id === S.me.id) { members.push(cardOf(S.me)); continue; }
    const cc = S.contacts[mc.id] || (await ensureContact(mc, { stranger: true })); if (cc) members.push(cardOf(cc));
  }
  const ids = members.map((m) => m.id), admins = (Array.isArray(p.admins) ? p.admins : []).filter((i) => typeof i === "string" && ids.includes(i) && i !== g.creator);
  if (!ids.includes(g.creator)) return;
  const isC = env.from === g.creator, removed = old.filter((i) => !ids.includes(i)), lost = (g.admins || []).filter((i) => !admins.includes(i)), won = admins.filter((i) => !(g.admins || []).includes(i));
  if (!isC && (lost.length || removed.some((i) => gAdmin(g, i)))) return;
  if (!ids.includes(S.me.id)) {
    const nm = g.name, cid = "g:" + g.id; delete S.groups[g.id]; delete S.chats[cid]; msgsCache[cid] = []; persist.groups(); persist.chats(); persist.msgs(cid);
    toast("Te quitaron del grupo “" + nm + "”"); if (S.view === "chat" && S.param === cid || S.view === "profile") render("list"); else refreshUI(); return;
  }
  const who = fullName(c), cid = "g:" + g.id;
  removed.forEach((i) => sysMsg(cid, who + " quitó a " + gName(i))); won.forEach((i) => sysMsg(cid, who + " hizo administrador a " + gName(i))); lost.forEach((i) => sysMsg(cid, who + " quitó a " + gName(i) + " como administrador"));
  const addBy = p.addBy === "admins" ? "admins" : "all"; if (addBy !== (g.addBy || "all")) sysMsg(cid, addBy === "admins" ? who + " dejó que solo los administradores añadan personas" : who + " dejó que todos añadan personas");
  g.members = members; g.admins = admins; g.addBy = addBy; persist.groups(); persist.chats(); refreshUI(); if (S.view === "profile" && S.param && S.param.id === g.id) renderProfile(S.param);
}

/* compartir el grupo: se manda una tarjeta; quien la recibe pide unirse y un administrador acepta */
function gShare(g) {
  const rows = Object.values(S.chats).filter((c) => c.last && c.id !== "g:" + g.id).sort((a, b) => b.ts - a.ts).slice(0, 40);
  if (!rows.length) { toast("No hay chats a donde compartir."); return; }
  sheet(rows.map((c) => ({ label: chatEntity(c.id).title, fn: () => sendMessage(c.id, { k: "share", text: "Grupo “" + g.name + "”", via: "un grupo", gid: g.id, gname: g.name }).then(() => toast("Compartido")).catch(() => toast("No se pudo compartir.")) })));
}
function gJoinCard(m, b) {
  const g = S.groups[m.gid], member = !!g;
  b.append(h("div", { class: "shr" }, h("div", { class: "shr-h" }, ico("group"), "Grupo"), h("div", { class: "shr-t" }, m.gname || "Grupo"),
    m.mine || member ? h("div", { class: "hint" }, member ? "Ya estás en este grupo" : "") : h("button", { class: "btn sm", type: "button", style: "margin-top:8px", onclick: (e) => { e.stopPropagation(); gRequest(m); } }, "Pedir unirse")));
  b.classList.add("shb");
}
function gRequest(m) {
  sendRaw(m.from, { k: "greq", g: m.gid, card: slimCard(S.me), avatar: "" }).then(() => toast("Solicitud enviada")).catch(() => toast("No se pudo enviar."));
}
async function greqHandle(env, c, p) {
  const g = S.groups[p.g]; if (!g || !p.card || typeof p.card.id !== "string") return;
  if (!(env.from === p.card.id || g.members.some((m) => m.id === env.from))) return;
  if (g.members.some((m) => m.id === p.card.id)) return;
  if (!gAdmin(g, S.me.id)) { for (const a of new Set([g.creator].concat(g.admins || []))) if (a !== S.me.id && a !== env.from) sendRaw(a, p).catch(() => {}); return; }
  g.reqs = (g.reqs || []).filter((r) => r.id !== p.card.id); g.reqs.push(slimCard(p.card)); g.reqs = g.reqs.slice(-30); persist.groups();
  toast(fullName(p.card) + " quiere unirse a “" + g.name + "”"); if (S.view === "profile" && S.param && S.param.id === g.id) renderProfile(S.param);
}
async function gAccept(g, r) {
  const cc = S.contacts[r.id] || (await ensureContact(r, { stranger: true })); g.reqs = (g.reqs || []).filter((x) => x.id !== r.id); persist.groups();
  if (cc) await addMembers(g.id, [r.id]); else toast("No se pudo añadir."); if (S.view === "profile") renderProfile(S.param);
}
function gReject(g, r) { g.reqs = (g.reqs || []).filter((x) => x.id !== r.id); persist.groups(); if (S.view === "profile") renderProfile(S.param); }

/* pantalla de informacion del grupo */
function groupInfo(v, g, bar) {
  const me = S.me.id, isA = gAdmin(g, me), isC = g.creator === me, cid = "g:" + g.id; S.gx = S.gx || {};
  const tog = (label, on, fn) => h("button", { class: "set-row", type: "button", role: "switch", onclick: fn }, h("span", null, label), h("span", { class: "sw" + (on ? " on" : "") }, h("i")));
  const row = (label, val, fn) => h("button", { class: "set-row", type: "button", onclick: fn }, h("span", null, label), val ? h("small", null, val) : null, ico("next"));
  const order = g.members.slice().sort((a, b) => (b.id === g.creator) - (a.id === g.creator) || gAdmin(g, b.id) - gAdmin(g, a.id) || (b.id === me) - (a.id === me));
  const shown = S.gx[g.id] ? order : order.slice(0, 6);
  const memRow = (m) => {
    const tag = m.id === g.creator ? "Creador" : gAdmin(g, m.id) ? "Administrador" : "";
    return h("button", { class: "row", type: "button", onclick: () => {
      if (m.id === me) return; const its = [{ label: "Ver perfil", fn: () => go("profile", { t: "u", id: m.id }) }];
      if (isA && m.id !== g.creator) {
        if (isC || !gAdmin(g, m.id)) its.push({ label: gAdmin(g, m.id) ? "Quitar como administrador" : "Hacer administrador", fn: () => (gAdmin(g, m.id) ? (isC && gPromote(g, m.id, false)) : gPromote(g, m.id, true)) });
        if (isC || !gAdmin(g, m.id)) its.push({ label: "Quitar del grupo", danger: true, confirm: true, fn: () => gKick(g, m.id) });
      }
      sheet(its);
    } }, avatarEl(S.contacts[m.id] || m, "av sm"), h("div", { class: "mid" }, h("div", { class: "t" }, m.id === me ? "Tú" : fullName(S.contacts[m.id] || m)), h("div", { class: "s" }, m.number || "")), tag ? h("span", { class: "gtag" }, tag) : null);
  };
  const reqs = isA ? g.reqs || [] : [];
  v.append(bar("Grupo"), h("div", { class: "scroll" }, h("div", { class: "form" },
    h("div", { style: "display:flex;gap:14px;align-items:center" }, avatarEl({ id: g.id, name: g.name, avatar: g.avatar }, "av"), h("div", null, h("h2", { style: "margin:0" }, g.name), h("div", { class: "hint" }, g.members.length + " miembros"))),
    h("div", { class: "set-list" }, tog("Silenciar grupo", isMuted(cid), () => { chatFlag(cid, "mute", !isMuted(cid)); renderProfile(S.param); }), row("Compartir grupo", "", () => gShare(g)),
      isA ? row("Quién puede añadir", (g.addBy || "all") === "admins" ? "Solo administradores" : "Todos", () => sheet([{ label: "Todos los miembros", fn: () => gSetAddBy(g, "all") }, { label: "Solo administradores", fn: () => gSetAddBy(g, "admins") }])) : null),
    reqs.length ? h("div", { class: "panel", style: "padding:4px 0" }, h("div", { class: "hint", style: "padding:6px 14px" }, "Solicitudes para unirse"), reqs.map((r) => h("div", { class: "row", style: "cursor:default" }, avatarEl(r, "av sm"), h("div", { class: "mid" }, h("div", { class: "t" }, fullName(r))),
      h("button", { class: "ib", type: "button", "aria-label": "Aceptar", onclick: () => gAccept(g, r) }, ico("check")), h("button", { class: "ib", type: "button", "aria-label": "Rechazar", onclick: () => gReject(g, r) }, ico("close"))))) : null,
    h("div", { class: "panel", style: "padding:4px 0" }, h("div", { class: "hint", style: "padding:6px 14px" }, "Participantes"), shown.map(memRow),
      order.length > 6 ? h("button", { class: "row", type: "button", onclick: () => { S.gx[g.id] = !S.gx[g.id]; renderProfile(S.param); } }, h("div", { class: "mid" }, h("div", { class: "t", style: "color:var(--accent)" }, S.gx[g.id] ? "Ver menos" : "Ver más participantes (" + (order.length - 6) + ")"))) : null),
    gCanAdd(g, me) ? h("button", { class: "btn ghost", onclick: () => go("group", { add: g.id }) }, "Añadir miembros") : null,
    isA ? h("button", { class: "btn ghost", onclick: () => groupRename(g) }, "Cambiar nombre") : null,
    isA ? h("button", { class: "btn ghost", onclick: () => groupPhoto(g) }, "Cambiar foto") : null,
    isA && g.avatar ? h("button", { class: "btn ghost", onclick: () => groupEdit(g.id, { avatar: "" }).then(() => renderProfile(S.param)) }, "Quitar foto") : null,
    h("button", { class: "btn danger", onclick: (e) => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Toca otra vez para salir"; setTimeout(() => { delete b.dataset.sure; b.textContent = "Salir del grupo"; }, 3000); return; } leaveGroup(g.id).then(() => render("list")); } }, "Salir del grupo"))));
}
