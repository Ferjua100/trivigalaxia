// TriviGalaxia — MIS CLASES · PROFE · el clan: «Preparar el clan» (docs/CLAN.md §2). Cuatro puntos que ya vienen puestos y un botón. Hasta que se crea, los alumnos no ven nada.
import { h, mount, plural } from '/js/core/dom.js';
import { Button, Segmented, Switch, glyph, openModal, toast } from '/js/ui/index.js';
import { CLAN } from '/shared/clan.js';
import { StudentName } from '../profe-comun.js';
import { waitingOf } from '../profe-visto-bueno.js';
import { Hint, Warn, face } from './comun.js';
import { hoursText, scheduleDialog } from './horario.js';
import { VOTE_TIMES, lookDialog, voteTimeDialog } from './ajustes.js';

export function PrepareView(env) {
  const { S } = env, el = h('section.clp-caja.clp.clp-preparar'), O = { approve: null, chat: true, textMode: 'phrases', hours: structuredClone(CLAN.chat.hours), vote: null, look: null };
  const waiting = () => waitingOf(S.members);

  /** Quien ya tiene el visto bueno también sale: se le dio para otra cosa. Nadie entra al chat sin pasar por esta lista. @returns {Promise<boolean>} */
  async function knowThem() {
    const ids = new Set(O.approve ?? waiting().map((m) => m.userId));
    let ok = false;
    const row = (m) => {
      const isNew = m.approved === false, input = isNew ? h('input', { type: 'checkbox', checked: ids.has(m.userId), 'on:change': (e) => { if (e.currentTarget.checked) ids.add(m.userId); else ids.delete(m.userId); } }) : null;
      return h('li', isNew ? h('label.visto__marca', input, h('span.visto__caja', { aria: { hidden: 'true' } }, glyph('check')), face(S, m.userId), StudentName(m)) : h('div.clp-ya', face(S, m.userId), StudentName(m), h('small', 'Ya tenía tu visto bueno')));
    };
    const m = openModal({ title: `¿Conoces a todos? Son ${plural(S.members.length, 'persona', 'personas')}`.replace('Son 1 ', 'Es 1 '), size: 'lg', align: 'left', class: 'visto-modal clp-conocidos', content: h('div.visto', h('p', 'Cualquiera con el código puede entrar en la clase. Quita la marca a quien no conozcas: no entrará en el chat. Si alguien sobra, quítalo en «Alumnos».'), h('ul.visto__lista', S.members.map(row))),
      actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close() }), Button({ label: 'Listo', icon: 'check', dataset: { act: 'conocidos' }, onClick: () => { ok = true; m.close(); } })] });
    await m.closed;
    if (ok) { O.approve = [...ids]; paint(); }
    return ok;
  }
  function how() {
    const m = openModal({ title: '¿Cómo escriben?', size: 'sm', class: 'clp-modal', content: h('div.clp-listas', Segmented({ label: 'Cómo escriben', value: O.textMode, options: [{ value: 'phrases', label: 'Frases y emotes' }, { value: 'own', label: 'También su texto' }], onChange: (v) => { O.textMode = v; paint(); } }),
      Hint('Con su texto hay un filtro. El filtro no lo para todo. Una frase como «contigo no jugamos» sí le llega a la clase: léelo de vez en cuando.')), actions: [Button({ label: 'Listo', onClick: () => m.close() })] });
  }
  function chat() {
    let m = null;
    m = openModal({ title: 'El chat', size: 'sm', class: 'clp-modal', content: h('div.clp-listas', Switch({ checked: O.chat, label: 'Con chat', sub: 'Se puede encender y apagar cuando quieras.', onChange: (on) => { O.chat = on; paint(); } }),
      Button({ label: 'Cambiar el horario', icon: 'reloj', variant: 'secondary', block: true, dataset: { act: 'preparar-horario' }, onClick: async () => { await m.close(); scheduleDialog({ get: () => ({ hours: O.hours, state: { open: false }, says: 'Empieza cuando crees el clan.' }), save: async (hours) => { O.hours = hours; paint(); return true; } }); } })), actions: [Button({ label: 'Listo', onClick: () => m.close() })] });
  }
  function look() {
    const m = openModal({ title: 'Escudo y nombre', size: 'sm', class: 'clp-modal', content: h('div.clp-listas', Button({ label: 'Que vote la clase', block: true, onClick: async () => { await m.close(); const time = await voteTimeDialog({ later: true }); if (time) { O.vote = time === 'later' ? null : time; O.look = null; paint(); } } }),
      Button({ label: 'Elegir yo', block: true, variant: 'secondary', onClick: async () => { await m.close(); const chosen = await lookDialog(); if (chosen) { O.look = chosen; O.vote = null; paint(); } } }), Button({ label: 'Más tarde', block: true, variant: 'ghost', onClick: () => { O.vote = null; O.look = null; paint(); m.close(); } })) });
  }
  async function create() {
    if (waiting().length && O.approve === null && !await knowThem()) return;      // nadie entra sin que el profe lo haya mirado
    const r = await env.call('post', '', { approve: O.approve ?? [], chat: O.chat, textMode: O.textMode, hours: O.hours, ...(O.vote && { vote: O.vote }), ...O.look });
    if (!r) return;
    for (const m of S.members) if (O.approve?.includes(m.userId)) m.approved = true;
    S.group = { ...S.group, clan: true };
    toast.success('¡Clan creado! Tus alumnos ya lo ven.', { icon: 'escudo', id: 'clan-creado' });
    env.created(r);
  }
  function paint() {
    const n = S.members.length, left = waiting().length;
    const step = (i, title, text, label, act, onClick) => h('li', h('span.clp-n', { aria: { hidden: 'true' } }, String(i)), h('div', h('h3', title), h('p.clp-sub', text)), label ? Button({ label, size: 'sm', variant: 'secondary', ariaLabel: `${label}: ${title}`, dataset: { act }, onClick }) : null);
    mount(el, h('div.clp-cab', h('h2', `Preparar el clan de ${S.group.name}`), Button({ label: 'Crear el clan', icon: 'check', dataset: { act: 'clan-crear' }, onClick: create }), Hint('Un clan para toda la clase: suben de nivel juntos jugando a cualquier juego, y pueden chatear. Todo viene puesto; cámbialo cuando quieras.')),
      h('ol.clp-pasos', step(1, '¿Conoces a todos?', !n ? 'Todavía no ha entrado nadie. Según entren, les darás el visto bueno.' : O.approve ? `Entran al chat ${plural(n - left + O.approve.length, 'persona', 'personas')} de ${n}.` : left ? `${plural(left, 'persona ha entrado', 'personas han entrado')} con el código y ${left === 1 ? 'espera' : 'esperan'} tu visto bueno.` : 'Todos tienen ya tu visto bueno. Dales un repaso: ahora también vale para el chat.', n ? `Ver ${n === 1 ? 'quién es' : `los ${n}`}` : null, 'ver-todos', knowThem),
        step(2, 'El chat', O.chat ? `Horario: ${hoursText(O.hours)}` : 'Sin chat, de momento.', 'Cambiar', 'preparar-chat', chat),
        !CLAN.chat.ownReady ? null : step(3, 'Cómo escriben', O.textMode === 'own' ? 'Con frases, emotes y también sus palabras.' : 'Con frases preparadas y emotes. Sus propias palabras, apagado.', 'Cambiar', 'preparar-texto', how),
        step(CLAN.chat.ownReady ? 4 : 3, 'Escudo y nombre', O.look ? 'Los has elegido tú.' : O.vote ? `Vota la clase: ${VOTE_TIMES.find(([id]) => id === O.vote)[1].toLowerCase()}.` : 'Más tarde. Mientras, una estrella y el nombre de la clase.', 'Cambiar', 'preparar-escudo', look)),
      Warn('Lo lees todo y la clase lo sabe: se lo decimos al entrar.'));
  }
  paint();
  return { el, refresh: paint };
}
