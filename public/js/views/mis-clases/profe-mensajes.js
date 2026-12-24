// TriviGalaxia — MIS CLASES · PROFE · pestaña «Mensajes» de una clase (docs/CRUCIGRAMAS.md §12.4).
//
// Los mensajes secretos que se mandan los alumnos de ESTA clase: arriba, lo que hay que mirar (quejas y posibles peticiones de ayuda); debajo,
// las conversaciones por parejas, con lo enviado y lo que paró el filtro. Se puede borrar un mensaje y parar los de un alumno.
//
//   const mensajes = MessagesTab(env, { onPending({ n, help }) });   mensajes.el · mensajes.load() · mensajes.open()   (open: se ha abierto la pestaña)

import { h, mount, plural } from '/js/core/dom.js';
import { Button, Chip, EmptyState, IconButton, SkeletonRows, confirmDialog, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { Note, StudentAvatar, StudentName, actionFailed, dayOf, dayText, failBox, nameOf } from './profe-comun.js';

const FILTRO = 'El filtro no entiende lo que lee: se le escapan muchos mensajes que hacen daño. Lee las conversaciones de vez en cuando.';
const AYUDA = 'Puede ser una broma o puede ser de verdad. Habla con tranquilidad con quien lo ha escrito y sigue el protocolo de tu centro.';
/** Por qué un mensaje enviado no le ha llegado. Quien lo mandó no lo sabe: por eso se dice solo aquí. */
const RETENIDO = { report: 'No lo ha leído: hay una queja', stop: 'No lo ha leído: paraste los mensajes' };
const NUEVO_MS = 7 * 86_400_000;
const HORA = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: 'numeric', minute: '2-digit' });
const cuando = (iso) => `${dayText(dayOf(iso))}, ${HORA.format(new Date(iso))}`;

export function MessagesTab({ ctx, id, S }, { onPending }) {
  const el = h('div.mcp-tab.mcp-msg');
  const url = `/groups/${id}/messages`;
  let data = null, charla = null, offEsc = null;             // charla: { a, b, people, messages, more } abierta

  /* ---------- quién es quién ---------- */
  const gente = () => new Map([...(data?.people ?? []), ...(charla?.people ?? [])].map((p) => [p.userId, p]));
  const persona = (uid) => gente().get(uid) ?? { userId: uid, username: 'Alguien', alias: null, avatar: 'lumi', inClass: false, stopped: false };
  const nombre = (uid) => nameOf(persona(uid));

  /* ---------- acciones ---------- */
  async function visto(m) {
    try { await ctx.api.post(`${url}/${m.id}/reviewed`, {}); ctx.session.refresh(); await refrescar(); } catch (e) { fallo(e); }
  }
  async function borrar(m) {
    if (!await confirmDialog({ title: '¿Borrar este mensaje?', message: 'Desaparece del todo, también de los crucigramas de los dos alumnos. Si crees que hace falta guardarlo, apúntalo antes.', confirmLabel: 'Borrarlo', cancelLabel: 'Dejarlo', danger: true })) return;
    try { await ctx.api.del(`${url}/${m.id}`); ctx.session.refresh(); toast.success('Mensaje borrado.', { id: 'mcp-msg' }); await refrescar(); } catch (e) { fallo(e); }
  }
  async function parar(uid, stopped) {
    if (stopped && !await confirmDialog({ title: `¿Parar los mensajes de ${nombre(uid)}?`, message: 'No podrá mandar ningún mensaje, tampoco los preparados, hasta que tú lo cambies, aunque se salga de la clase. Los que nadie ha abierto todavía se quitan. Los crucigramas ya hechos sí los podrá enviar.', confirmLabel: 'Pararlos', cancelLabel: 'No' })) return;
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
    IconButton({ icon: 'borrar', label: 'Borrar este mensaje', size: 'sm', dataset: { act: 'borrar' }, onClick: () => borrar(m) }),
  ];
  function aviso(m) {
    const ayuda = m.kind === 'help';
    return h('li.mcp-msg__aviso', { class: { 'es-urgente': m.urgent, 'es-ayuda': ayuda }, dataset: { mensaje: m.id } },
      h('div.mcp-msg__quien', StudentAvatar(persona(ayuda ? m.from : m.to)), h('div', h('b', ayuda ? `${m.label}: ${nombre(m.from)}` : queja(m)), h('span', `${ayuda ? `Se lo escribía a ${m.to ? nombre(m.to) : 'alguien de fuera de esta clase'}. No se envió` : `Se lo mandó ${nombre(m.from)}`} · ${cuando(m.createdAt)}`))),
      h('p.mcp-msg__texto', `«${m.text}»`),
      h('p.mcp-msg__guia', ayuda ? AYUDA : `Hasta que pulses «Ya lo he visto», lo que ${nombre(m.from)} le escriba con sus palabras no le llegará, y ${nombre(m.from)} no lo sabe. Tú lo lees aquí.`,
        m.to ? null : ' Cuando pulses «Ya lo he visto», este aviso dejará de salir: apúntalo antes si te hace falta.'),
      h('div.mcp-msg__botones', !m.to ? null : Button({ label: 'Ver la conversación', size: 'sm', variant: 'secondary', dataset: { act: 'conversacion' }, onClick: () => abrir(m.from, m.to) }),
        persona(m.from).stopped || ayuda ? null : Button({ label: `Parar los mensajes de ${nombre(m.from)}`, size: 'sm', variant: 'ghost', dataset: { act: 'parar' }, onClick: () => parar(m.from, true) }), botones(m)));
  }

  /* ---------- la lista ---------- */
  function lista() {
    const { on, keepDays, alerts, pairs, people } = data, parados = people.filter((p) => p.stopped);
    const nuevos = people.filter((p) => p.joinedAt && rc.serverNow() - Date.parse(p.joinedAt) < NUEVO_MS);
    return [
      on ? Note('info', FILTRO) : h('div.mcp-msg__apagado', Note('info', h('b', 'Los mensajes escritos por los alumnos están apagados. '), 'Ahora solo se mandan mensajes preparados.'), Button({ label: 'Panel del profe', icon: 'ajustes', size: 'sm', variant: 'secondary', href: '#/panel' })),
      on && nuevos.length ? Note('info', h('b', 'Han entrado hace poco: '), `${nuevos.map((p) => nameOf(p)).join(', ')}. `,
        `Cualquiera que tenga el código puede entrar${S.group?.joinOpen ? ': cuando estén todos, cierra la entrada en «Ajustes»' : ''}. Si no conoces a alguien, quítalo en «Alumnos».`) : null,
      alerts.length ? h('section.mcp-block', h('h2.mcp-block__title', 'Por revisar', h('span.mcp-block__n', String(alerts.length))), h('ul.mcp-msg__avisos', alerts.map(aviso))) : null,
      parados.length ? h('section.mcp-block', h('h2.mcp-block__title', 'Mensajes parados'), h('ul.mcp-msg__parados', parados.map((p) => h('li', StudentAvatar(p), StudentName(p), p.inClass ? null : h('small', 'Ya no está en la clase'), Button({ label: 'Dejar que escriba', size: 'sm', variant: 'secondary', ariaLabel: `Dejar que ${nameOf(p)} vuelva a mandar mensajes`, onClick: () => parar(p.userId, false) }))))) : null,
      pairs.length ? h('section.mcp-block', h('h2.mcp-block__title', 'Conversaciones', h('span.mcp-block__n', String(pairs.length))), h('ul.mcp-msg__parejas', pairs.map(pareja)))
        : EmptyState({ kind: 'amigos', size: 150, title: 'Todavía no hay mensajes', text: 'Aquí verás los mensajes secretos que se manden los alumnos de esta clase dentro de un crucigrama.' }),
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
      more ? Button({ label: 'Ver anteriores', size: 'sm', variant: 'ghost', class: 'mcp-msg__mas', onClick: antes }) : null,
      h('ol.mcp-msg__hilo', { aria: { label: `Mensajes entre ${nombre(a)} y ${nombre(b)}` } }, messages.map((m) => h('li.mcp-msg__uno', { class: { 'es-del-otro': m.from === b, 'es-parado': m.status === 'stopped', 'es-pendiente': m.pending }, dataset: { mensaje: m.id } },
        h('div.mcp-msg__globo', h('span.mcp-msg__de', nombre(m.from)), h('p.mcp-msg__texto', m.text),
          h('p.mcp-msg__estado', m.status === 'stopped' ? h('b', `No se envió: ${m.label ? m.label.toLowerCase() : 'lo paró el filtro'}`) : m.solved ? 'Lo ha descubierto' : RETENIDO[m.held] ?? 'Sin descubrir', m.own ? null : ' · Preparado', ` · ${cuando(m.createdAt)}`),
          m.reported ? h('p.mcp-msg__queja', icon('info', { size: 18 }), queja(m)) : null, m.kind === 'help' && m.pending ? h('p.mcp-msg__guia', AYUDA) : null),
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
    try { const r = await pedirCharla(charla.a, charla.b, charla.messages[0].id); charla = { ...charla, more: r.more, messages: [...r.messages, ...charla.messages] }; pintar(); } catch (e) { fallo(e); }
  }

  /* ---------- pintar y cargar ---------- */
  function pintar() { if (data) mount(el, ...(charla ? conversacion() : lista())); }
  async function refrescar() {
    try {
      data = await ctx.api.get(url, { signal: ctx.signal });
      onPending({ n: data.alerts.length, help: data.alerts.filter((m) => m.kind === 'help').length });
      if (charla) { try { charla = { ...charla, ...await pedirCharla(charla.a, charla.b) }; } catch (e) { if (e?.status !== 404) throw e; charla = null; offEsc?.(); offEsc = null; } }
      pintar();
    } catch (e) {
      if (e?.name === 'AbortError') return;
      if (!data) mount(el, failBox(ctx, e, () => { mount(el, SkeletonRows({ rows: 4 })); return refrescar(); })); else actionFailed(ctx, e);
    }
  }
  mount(el, SkeletonRows({ rows: 4 }));
  ctx.onCleanup(rc.on('cw_message_alert', (m) => { if (String(m.groupId) === String(id)) refrescar(); }));
  return { el, load: refrescar, open: () => { if (data) refrescar(); } };
}
