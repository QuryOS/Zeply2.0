/* Terminos, privacidad y datos del creador. Los textos describen lo que Zeply hace de verdad con los datos. */
const LEGAL_DOCS = {
  terms: ["Términos y condiciones", [
    ["1. Aceptación", "Al crear una cuenta o usar Zeply aceptas estos términos. Si no estás de acuerdo, no uses la aplicación."],
    ["2. Quién puede usarla", "Debes tener al menos " + LEGAL.minAge + " años. Si eres menor de 18, necesitas el permiso de tu madre, padre o tutor."],
    ["3. Tu cuenta y tus claves", "Tus claves de cifrado se crean y viven solo en tu teléfono. Si las pierdes o borras los datos del teléfono, no se pueden recuperar y pierdes tu cuenta y tus mensajes. Eres responsable de lo que se haga desde tu cuenta."],
    ["4. Conducta", "No uses Zeply para: acosar, amenazar o suplantar a otras personas; compartir contenido sexual con menores o violento extremo; publicar contenido ilegal; enviar spam o estafas; difundir virus; ni subir música, videos o fotos que no te pertenezcan o sin permiso de sus autores."],
    ["5. Tu contenido", "Lo que publicas sigue siendo tuyo. Nos das permiso para guardarlo y mostrarlo a las personas que tú elijas con tu configuración de privacidad, solo para que la aplicación funcione. Eres responsable de lo que publicas."],
    ["6. Tienda y compras", "Zeply solo permite exhibir productos y conversar. No participa en las ventas, no cobra ni procesa pagos, no revisa los productos y no garantiza al vendedor ni al comprador. Cada acuerdo es entre las personas que lo hacen y bajo su responsabilidad. Las calificaciones y comentarios son opiniones de los usuarios."],
    ["7. Moderación", "Podemos quitar contenido o suspender cuentas que incumplan estos términos o la ley, y atender denuncias. Para denunciar contenido o una cuenta, escríbenos por los medios de la sección «Quién hace Zeply»."],
    ["8. Servicio sin garantías", "Zeply se ofrece «tal cual». El servidor lo opera una persona, puede tener cortes, cambios o terminar, y no podemos garantizar que esté disponible siempre ni que no se pierdan datos."],
    ["9. Límite de responsabilidad", "En la medida que permita la ley, el creador no responde por pérdidas, daños o conflictos derivados del uso de la aplicación, del contenido de otros usuarios o de transacciones entre usuarios."],
    ["10. Cambios", "Podemos actualizar estos términos. Cuando cambien de forma importante, te pediremos aceptarlos de nuevo."],
    ["11. Ley aplicable", "Estos términos se rigen por las leyes de " + LEGAL.country + "."],
  ]],
  privacy: ["Política de privacidad", [
    ["Qué datos tratamos", "Cuenta y perfil: nombre, apellido, el número que Zeply te asigna (no es tu número de teléfono real), foto, portada y lo que decidas completar (ciudad, fecha de nacimiento, trabajo, estudios, sobre mí). Claves públicas de cifrado. Contenido: mensajes, fotos, videos, notas de voz, estados, publicaciones, música, videos, productos, comentarios, reacciones y calificaciones. Avisos: si los activas, la dirección de notificaciones de tu navegador. Ubicación: solo si tú la compartes en un chat."],
    ["Cómo se protegen los mensajes", "Los mensajes de chat y sus archivos viajan cifrados de extremo a extremo con claves que solo están en los teléfonos. El servidor no puede leerlos. Si tu contacto está sin conexión, el servidor guarda una copia cifrada hasta entregarla y la borra al entregarse o a las 48 horas."],
    ["Qué sí ve el servidor", "Tu perfil público y lo que publicas para ser visto por otros, los comentarios, reacciones, me gusta y calificaciones (se guardan sin cifrar para poder contarlos y mostrarlos), los videos y la música que subes (cifrados, pero el servidor los entrega a quien los pide), y datos de conexión como tu dirección IP mientras estás conectado."],
    ["Dónde se guardan", "En tu teléfono (almacenamiento del navegador) y en el servidor de Zeply, un equipo administrado por el creador. No usamos una base de datos de terceros."],
    ["Servicios de terceros", "PeerJS (conexión inicial entre teléfonos, ve tu IP y un identificador técnico), Cloudflare (reenvío de avisos push), Google Fonts y Noto Emoji de Google (tipografías y emojis; Google recibe tu IP al cargarlos), y YouTube, Vimeo u otros sitios si abres un video por enlace. Cada uno tiene su propia política. En llamadas y chats directos, la otra persona puede ver tu IP por la naturaleza de las conexiones directas."],
    ["Para qué los usamos", "Solo para que la aplicación funcione: encontrarte, entregar mensajes, mostrar tu perfil y contenido, y enviarte avisos. No vendemos tus datos, no hay publicidad y no hacemos perfiles comerciales. Las recomendaciones de la tienda se calculan en tu teléfono con lo que miras."],
    ["Quién ve tu información", "Tus contactos y otras personas, según la privacidad que elijas en Ajustes. Lo marcado como público lo puede ver cualquiera."],
    ["Cuánto tiempo se guarda", "Mientras tengas la cuenta. Los estados desaparecen a las 24 horas. Los mensajes pendientes, a las 48 horas."],
    ["Tus derechos", "Puedes ver y corregir tus datos en Editar perfil. Puedes borrar tu cuenta y tus datos en Ajustes → «Borrar mi cuenta y mis datos»: se borra tu cuenta, perfil, archivos y mensajes pendientes del servidor, y todo lo guardado en tu teléfono. No podemos borrar lo que ya está en los teléfonos de otras personas (mensajes entregados) ni quitar de inmediato tus comentarios y reacciones en publicaciones de otros."],
    ["Menores", "Zeply no está dirigida a menores de " + LEGAL.minAge + " años. Si crees que un menor de esa edad tiene cuenta, avísanos para eliminarla."],
    ["Seguridad", "Usamos cifrado y claves que no salen del teléfono, pero ningún sistema es totalmente seguro. Cuida tu teléfono."],
    ["Cambios", "Si cambiamos esta política de forma importante, te lo avisaremos y pediremos que la aceptes de nuevo. Última actualización: " + LEGAL.updated + "."],
  ]],
  about: ["Quién hace Zeply", [
    ["Creador y responsable", "Zeply es creada y operada por " + LEGAL.creator + ". Es el responsable del servidor y del tratamiento de los datos descritos en la política de privacidad."],
    ["Sitio", LEGAL.site],
    ["Contacto", LEGAL.email ? LEGAL.email + ". Escribe aquí para ejercer tus derechos sobre tus datos, denunciar contenido o pedir ayuda." : "Para ejercer tus derechos sobre tus datos, denunciar contenido o pedir ayuda, escribe a la persona que te invitó a Zeply o visita el sitio."],
    ["Versión de los textos", "Versión " + LEGAL.v + ", " + LEGAL.updated + "."],
  ]],
};
function legalView(kind) {
  const [t, secs] = LEGAL_DOCS[kind];
  openOverlay(h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("button", { class: "stc-x", "aria-label": "Cerrar", onclick: closeOverlay }, icon("back")), h("span", { class: "stc-n" }, t)), h("div", { class: "sk-body pk legal" }, secs.map(([a, b]) => h("section", null, h("h3", null, a), h("p", null, linkify ? linkify(b) : b))))));
}
const legalOk = () => !!(S.me && S.me.terms && S.me.terms.v >= LEGAL.v);
function legalGate() {
  if (S.ov || S.legalOn) return; S.legalOn = true; let box;
  const ok = h("button", { class: "stc-save", type: "button", disabled: true, onclick: () => { S.me.terms = { v: LEGAL.v, ts: Date.now() }; persist.me(); S.ov && (S.ov.lock = false); S.legalOn = false; closeOverlay(); } }, "Aceptar y continuar");
  box = h("label", { class: "lg-chk" }, h("input", { id: "lg-ok", type: "checkbox", onchange: (e) => (ok.disabled = !e.target.checked) }), h("span", null, "He leído y acepto los Términos y la Política de privacidad."));
  openOverlay(h("div", { class: "sk-ed" }, h("div", { class: "stc-top" }, h("span", { class: "stc-n" }, "Antes de continuar")), h("div", { class: "sk-body pk legal" }, h("p", null, "Actualizamos nuestros términos y la política de privacidad. Explican quién hace Zeply, qué datos se guardan y dónde."), h("div", { class: "lg-links" }, h("button", { class: "btn ghost", type: "button", onclick: () => legalView("terms") }, "Términos y condiciones"), h("button", { class: "btn ghost", type: "button", onclick: () => legalView("privacy") }, "Política de privacidad"), h("button", { class: "btn ghost", type: "button", onclick: () => legalView("about") }, "Quién hace Zeply")), box, ok)));
  S.ov.lock = true;
}
async function accountDelete() {
  toast("Borrando…"); try { if (S.fsOk) { try { S.fs.send({ t: "accdel" }); } catch (e) {} } if (S.hubOk) await hubReq({ t: "accdel" }); } catch (e) {}
  resetAll();
}
function legalRows(row) { return [row("Términos y condiciones", "", () => legalView("terms")), row("Política de privacidad", "", () => legalView("privacy")), row("Quién hace Zeply", "", () => legalView("about")), h("button", { class: "set-row danger", type: "button", onclick: () => sheet([{ label: "Borrar mi cuenta y mis datos", danger: true, confirm: true, fn: accountDelete }]) }, h("span", null, "Borrar mi cuenta y mis datos"))]; }
