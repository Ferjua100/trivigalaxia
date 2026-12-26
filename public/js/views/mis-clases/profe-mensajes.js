// TriviGalaxia — MIS CLASES · PROFE · pestaña «Mensajes» de una clase (docs/CRUCIGRAMAS.md §12.4).
//
// Los mensajes secretos que se mandan los alumnos de ESTA clase: arriba, lo que hay que mirar (quejas y posibles peticiones de ayuda); debajo,
// las conversaciones por parejas, con lo enviado y lo que paró el filtro. Se puede borrar un mensaje y parar los de un alumno.
//
// Entre medias, quién espera el visto bueno para escribir con sus palabras (./profe-visto-bueno.js).
//
//   const mensajes = MessagesTab(env, { onPending({ n, help }) });   mensajes.el · mensajes.load()
//   mensajes.open()   se ha abierto la pestaña · mensajes.openPending()   lo mismo, y baja hasta lo que está sin ver

import { h, mount, plural } from '/js/core/dom.js';
import { Button, Chip, EmptyState, IconButton, SkeletonRows, confirmDialog, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { Note, StudentAvatar, StudentName, actionFailed, dayOf, dayText, failBox, nameOf } from './profe-comun.js';

const FILTRO = 'El filtro no entiende lo que lee: se le escapan muchos mensajes que hacen daño. Lee las conversaciones de vez en cuando.';
const AYUDA = 'Puede ser una broma o puede ser de verdad. Habla con tranquilidad con quien lo ha escrito y sigue el protocolo de tu centro.';
/** Qué hacer con una posible petición de ayuda. Lo urgente se dice con palabras, no solo con el color del borde. */
const guia = (m) => [m.urgent ? h('b', 'No lo dejes para mañana. ') : null, AYUDA, / \/ /.test(m.text) ? ' La barra / separa mensajes que escribió seguidos.' : null];
/** Por qué un mensaje enviado no le ha llegado. Quien lo mandó no lo sabe: por eso se dice solo aquí. */
const RETENIDO = { report: 'No lo ha leído: hay una queja', stop: 'No lo ha leído: paraste los mensajes', class: 'No lo ha leído: dejaron de compartir la clase' };
const HORA = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: 'numeric', minute: '2-digit' });
const cuando = (iso) => `${dayText(dayOf(iso))}, ${HORA.format(new Date(iso))}`;

export function MessagesTab({ ctx, id, S, WaitingList }, { onPending }) {
  const el = h('div.mcp-tab.mcp-msg'), espera = WaitingList();
  const url = `/groups/${id}/messages`;
  let data = null, charla = null, offEsc = null;             // charla: { a, b, people, messages, more } abierta

  /* ---------- quién es quién ---------- */
  const gente = () => new Map([...(data?.people ?? []), ...(charla?.people ?? [])].map((p) => [p.userId, p]));
  const persona = (uid) => gente().get(uid) ?? { userId: uid, username: 'Alguien', alias: null, avatar: 'lumi', inClass: false, stopped: false };
  const nombre = (uid) => nameOf(persona(uid));

  /* ---------- acciones ---------- */
  async function visto(m) {
    try { await ctx.api.post(`${url}/${m.id}/reviewed`, {}); ctx.session.refresh(); await refrescar(m.id); } catch (e) { fallo(e); }
  }
  async function borrar(m) {
    if (!await confirmDialog({ title: '¿Borrar este mensaje?', message: m.others ? 'Dejará de salir en tus clases. Otro profe de estos alumnos también lo tiene sin ver, y a él le seguirá saliendo. Si crees que hace falta guardarlo, apúntalo antes.'
      : 'Desaparece del todo, también de los crucigramas de los dos alumnos. Si crees que hace falta guardarlo, apúntalo antes.', confirmLabel: 'Borrarlo', cancelLabel: 'Dejarlo', danger: true })) return;
    try {
      const { others } = await ctx.api.del(`${url}/${m.id}`);
      ctx.session.refresh(); toast.success(others ? 'Ya no sale en tus clases. El otro profe lo sigue teniendo sin ver.' : 'Mensaje borrado.', { id: 'mcp-msg' });
      await refrescar(m.id);
    } catch (e) { fallo(e); }
  }
  async function parar(uid, stopped) {
    if (stopped && !await confirmDialog({ title: `¿Parar los mensajes de ${nombre(uid)}?`, message: `No podrá mandar ningún mensaje, tampoco los preparados, hasta que tú lo cambies, aunque se salga de la clase. Los que nadie ha abierto todavía se quitan. Los crucigramas ya hechos sí los podrá enviar.${S.group?.joinOpen ? ' La entrada de la clase está abierta: ciérrala en «Ajustes» para que no vuelva con otra cuenta.' : ''}`, confirmLabel: 'Pararlos', cancelLabel: 'No' })) return;
    try {
      await ctx.api.put(`/groups/${id}/members/${uid}/messages`, { stopped });
      toast.success(stopped ? `${nombre(uid)} ya no puede mandar mensajes.` : `${nombre(uid)} puede volver a mandar mensajes.`, { id: 'mcp-msg' });
      await refrescar();
    } catch (e) { fallo(e); }
  }
  /** Si ya no está (se ha borrado desde otro sitio), se mira otra vez cómo queda. */
  const fallo = (e) => { actionFailed(ctx, e); if (e?.status === 404) refrescar(); };

  /* ---------- un mensaje ---------- */
  const queja = (m) => `${nombre(m.to)} se ha quejado`;
  const botones = (m) => [
    m.pending ? Button({ label: 'Ya lo he visto', icon: 'check', size: 'sm', dataset: { act: 'visto', focusKey: `visto-${m.id}` }, onClick: () => visto(m) }) : null,
    IconButton({ icon: 'borrar', label: 'Borrar este mensaje', size: 'sm', dataset: { act: 'borrar', focusKey: `borrar-${m.id}` }, onClick: () => borrar(m) }),
  ];
  function aviso(m) {
    const ayuda = m.kind === 'help';
    return h('li.mcp-msg__aviso', { class: { 'es-urgente': m.urgent, 'es-ayuda': ayuda }, dataset: { mensaje: m.id } },
      h('div.mcp-msg__quien', StudentAvatar(persona(ayuda ? m.from : m.to)), h('div', h('b', ayuda ? `${m.label}: ${nombre(m.from)}` : queja(m)), h('span', `${ayuda ? `Se lo escribía a ${m.to ? nombre(m.to) : 'alguien de fuera de esta clase'}. No se envió` : `Se lo mandó ${nombre(m.from)}`} · ${cuando(m.createdAt)}`))),
      h('p.mcp-msg__texto', `«${m.text}»`),
      h('p.mcp-msg__guia', ayuda ? guia(m) : `Hasta que pulses «Ya lo he visto», a ${nombre(m.to)} no le llegará nada de ${nombre(m.from)}: ni mensajes, ni crucigramas, ni invitaciones. ${nombre(m.from)} no lo sabe, y lo que escriba lo lees tú aquí.`,
        m.to ? null : ' Cuando pulses «Ya lo he visto», este aviso dejará de salir: apúntalo antes si te hace falta.'),
      h('div.mcp-msg__botones', !m.to ? null : Button({ label: 'Ver la conversación', size: 'sm', variant: 'secondary', dataset: { act: 'conversacion' }, onClick: () => abrir(m.from, m.to) }),
        persona(m.from).stopped || ayuda ? null : Button({ label: `Parar los mensajes de ${nombre(m.from)}`, size: 'sm', variant: 'ghost', dataset: { act: 'parar' }, onClick: () => parar(m.from, true) }), botones(m)));
  }

  /* ---------- la lista ---------- */
  function lista() {
    const { on, keepDays, alerts, pairs, people } = data, parados = people.filter((p) => p.stopped);
    espera.refresh();
    return [
      on ? Note('info', FILTRO) : h('div.mcp-msg__apagado', Note('info', h('b', 'Los mensajes escritos por los alumnos están apagados. '), 'Ahora solo se mandan mensajes preparados.'), Button({ label: 'Panel del profe', icon: 'ajustes', size: 'sm', variant: 'secondary', href: '#/panel' })),
      alerts.length ? h('section.mcp-block', { tabindex: '-1', dataset: { pendiente: '' }, aria: { label: 'Por revisar' } }, h('h2.mcp-block__title', 'Por revisar', h('span.mcp-block__n', String(alerts.length))), h('ul.mcp-msg__avisos', alerts.map(aviso))) : null,
      espera.el,
      parados.length ? h('section.mcp-block', h('h2.mcp-block__title', 'Mensajes parados'), h('ul.mcp-msg__parados', parados.map((p) => h('li', StudentAvatar(p), StudentName(p), p.inClass ? null : h('small', 'Ya no está en la clase'), Button({ label: 'Dejar que escriba', size: 'sm', variant: 'secondary', ariaLabel: `Dejar que ${nameOf(p)} vuelva a mandar mensajes`, onClick: () => parar(p.userId, false) }))))) : null,
      pairs.length ? h('section.mcp-block', h('h2.mcp-block__title', 'Conversaciones', h('span.mcp-block__n', String(pairs.length))), h('ul.mcp-msg__parejas', pairs.map(pareja)))
        : EmptyState({ guide: 'lumi', kind: 'amigos', size: 150, title: 'Todavía no hay mensajes', text: 'Aquí verás los mensajes secretos que se manden los alumnos de esta clase dentro de un crucigrama.' }),
      h('p.mcp-msg__pie', `Los mensajes se guardan ${keepDays} días y después se borran solos. Solo ves los que se mandan entre sí los alumnos de esta clase.`)];
  }
  function pareja(p) {
    const cuentas = [plural(p.sent, 'enviado', 'enviados'), p.stopped ? plural(p.stopped, 'parado', 'parados') : null, p.reports ? plural(p.reports, 'queja', 'quejas') : null].filter(Boolean).join(' · ');
    return h('li', h('button.mcp-msg__pareja', { type: 'button', dataset: { focusKey: `pareja-${p.a}-${p.b}` }, 'on:click': () => { ctx.sfx.play('click'); abrir(p.a, p.b); } },
      h('span.mcp-msg__caras', { aria: { hidden: 'true' } }, StudentAvatar(persona(p.a)), StudentAvatar(persona(p.b))),
      h('span.mcp-msg__dos', h('b', `${nombre(p.a)} y ${nombre(p.b)}`), h('span', cuentas)),
      p.pending ? Chip({ label: 'Por revisar', variant: 'warn' }) : null, h('span.mcp-msg__cuando', dayText(dayOf(p.lastAt)))));
  }

  /* ---------- una conversación ---------- */
  function conversacion() {
    const { a, b, messages, more } = charla;
    const lado = (uid) => { const p = persona(uid); return h('div.mcp-msg__lado', StudentAvatar(p), h('div', StudentName(p), p.inClass ? null : h('small', 'Ya no está en la clase')),
      Button({ label: p.stopped ? 'Dejar que escriba' : 'Parar sus mensajes', size: 'sm', variant: p.stopped ? 'secondary' : 'ghost', ariaLabel: p.stopped ? `Dejar que ${nameOf(p)} vuelva a mandar mensajes` : `Parar los mensajes de ${nameOf(p)}`, onClick: () => parar(uid, !p.stopped) })); };
    return [
      h('div.mcp-msg__cabeza', Button({ label: 'Conversaciones', icon: 'atras', size: 'sm', variant: 'secondary', sound: 'back', dataset: { act: 'volver' }, onClick: cerrar }), lado(a), lado(b)),
      more ? Button({ label: 'Ver anteriores', size: 'sm', variant: 'ghost', class: 'mcp-msg__mas', dataset: { act: 'anteriores' }, onClick: antes }) : null,
      h('ol.mcp-msg__hilo', { aria: { label: `Mensajes entre ${nombre(a)} y ${nombre(b)}` } }, messages.map((m) => h('li.mcp-msg__uno', { class: { 'es-del-otro': m.from === b, 'es-parado': m.status === 'stopped', 'es-pendiente': m.pending }, dataset: { mensaje: m.id } },
        h('div.mcp-msg__globo', h('span.mcp-msg__de', nombre(m.from)), h('p.mcp-msg__texto', m.text),
          h('p.mcp-msg__estado', m.status === 'stopped' ? h('b', `No se envió: ${m.label ? m.label.toLowerCase() : 'lo paró el filtro'}`) : m.solved ? 'Lo ha descubierto' : RETENIDO[m.held] ?? 'Sin descubrir', m.own ? null : ' · Preparado', ` · ${cuando(m.createdAt)}`),
          m.reported ? h('p.mcp-msg__queja', icon('info', { size: 18 }), queja(m)) : null, m.kind === 'help' && m.pending ? h('p.mcp-msg__guia', guia(m)) : null),
        h('div.mcp-msg__acciones', botones(m)))))];
  }
  async function pedirCharla(a, b, before) { return ctx.api.get(`${url}/${a}/${b}`, { query: before ? { before } : {}, signal: ctx.signal }); }
  async function abrir(a, b) {
    try {
      charla = { a, b, ...await pedirCharla(a, b) };
      pintar(); el.querySelector('[data-act="volver"]')?.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start' });
      offEsc ??= ctx.keys({ Escape: cerrar });
    } catch (e) { fallo(e); }
  }
  function cerrar() {
    const { a, b } = charla; charla = null; offEsc?.(); offEsc = null; pintar();
    (el.querySelector(`[data-focus-key="pareja-${a}-${b}"], [data-focus-key="pareja-${b}-${a}"]`) ?? el.querySelector('button'))?.focus();
  }
  async function antes() {
    const esta = charla, primero = esta.messages[0].id;
    try {
      const r = await pedirCharla(esta.a, esta.b, primero);
      if (charla !== esta) return;                                                    // ha pasado otra cosa mientras tanto
      charla = { ...esta, more: r.more, messages: [...r.messages, ...esta.messages] };
      enSuSitio();
      (el.querySelector('[data-act="anteriores"]') ?? uno(primero)?.querySelector('[data-act="borrar"]'))?.focus({ preventScroll: true });
    } catch (e) { fallo(e); }
  }
  /** La misma conversación, puesta al día: se piden páginas hasta el mensaje más antiguo que ya estaba cargado. */
  async function repetirCharla({ a, b, messages }) {
    let r = await pedirCharla(a, b);
    while (r.more && messages.length && r.messages[0].id > messages[0].id) { const antes = await pedirCharla(a, b, r.messages[0].id); r = { ...r, more: antes.more, messages: [...antes.messages, ...r.messages] }; }
    return r;
  }

  /* ---------- pintar y cargar ---------- */
  function pintar() { if (data) mount(el, ...(charla ? conversacion() : lista())); }
  const uno = (mid) => el.querySelector(`[data-mensaje="${mid}"]`);
  /**
   * Pinta otra vez sin mover al profe de lo que estaba leyendo: el primer mensaje a la vista se queda a la misma altura, y el foco, donde estaba.
   * `tocado`: el mensaje que acaba de borrar o de dar por visto; si su botón ya no está, el foco pasa al de al lado.
   */
  function enSuSitio(tocado = null) {
    const antes = [...el.querySelectorAll('[data-mensaje]')].map((li) => ({ id: li.dataset.mensaje, top: li.getBoundingClientRect().top, bottom: li.getBoundingClientRect().bottom }));
    const foco = el.contains(document.activeElement) ? document.activeElement.closest('[data-focus-key]')?.dataset.focusKey : null;
    pintar();
    const ancla = antes.find((m) => m.bottom > 80 && m.id !== String(tocado) && uno(m.id));
    if (ancla && ancla.top < innerHeight) window.scrollBy({ top: uno(ancla.id).getBoundingClientRect().top - ancla.top, behavior: 'instant' });
    if (el.contains(document.activeElement) || (!foco && !tocado)) return;
    const i = antes.findIndex((m) => m.id === String(tocado)), cerca = i < 0 ? [] : [antes[i], ...antes.slice(i + 1), ...antes.slice(0, i).reverse()].map((m) => uno(m.id)?.querySelector('[data-act="borrar"]'));
    ((foco && el.querySelector(`[data-focus-key="${foco}"]`)) ?? cerca.find(Boolean) ?? el.querySelector('[data-act="volver"], button'))?.focus({ preventScroll: true });
  }
  async function refrescar(tocado = null) {
    try {
      data = await ctx.api.get(url, { signal: ctx.signal });
      onPending({ n: data.alerts.length, help: data.alerts.filter((m) => m.kind === 'help').length });
      if (charla) {
        const esta = charla;
        let nueva = null;
        try { nueva = { ...esta, ...await repetirCharla(esta) }; } catch (e) { if (e?.status !== 404) throw e; }
        if (charla !== esta) return refrescar(tocado);                                // la ha cerrado, o ha abierto otra, mientras tanto
        charla = nueva;
        if (!charla) { offEsc?.(); offEsc = null; }
      }
      enSuSitio(tocado);
    } catch (e) {
      if (e?.name === 'AbortError') return;
      if (!data) mount(el, failBox(ctx, e, () => { mount(el, SkeletonRows({ rows: 4 })); return refrescar(); })); else actionFailed(ctx, e);
    }
  }
  mount(el, SkeletonRows({ rows: 4 }));
  ctx.onCleanup(rc.on('cw_message_alert', (m) => { if (String(m.groupId) === String(id)) refrescar(); }));
  /** «Verlo»: hasta lo que está sin ver, que en un móvil queda dos pantallas más abajo. */
  async function openPending() {
    if (charla) cerrar();
    await refrescar();
    const donde = el.querySelector('[data-pendiente]') ?? (espera.el.hidden ? null : espera.el);
    if (!donde || ctx.signal.aborted) return;
    donde.focus({ preventScroll: true }); donde.scrollIntoView({ block: 'start' });
  }
  return { el, load: () => refrescar(), open: () => { if (data) refrescar(); }, openPending, refreshWaiting: () => espera.refresh() };
}
