// TriviGalaxia — MIS CLASES · PROFE · el clan: «Quién puede escribir» (docs/CLAN.md §9.1 y §13). Vale solo para el chat de esta clase. Sin cuentas de cuánto escribe nadie.
import { h, mount } from '/js/core/dom.js';
import { Button, EmptyState, Segmented, SkeletonRows } from '/js/ui/index.js';
import { StudentName, nameOf } from '../profe-comun.js';
import { Hint, face } from './comun.js';
import { muteDialog, mutedText, unmute } from './silenciar.js';

export function PeopleView(env) {
  const list = h('ul.clp-gente', SkeletonRows({ rows: 4 })), waiting = env.WaitingList();
  const el = h('div.clp', h('div.clp-cab', Button({ label: 'Clan', icon: 'atras', size: 'sm', variant: 'secondary', sound: 'back', dataset: { act: 'volver' }, onClick: () => env.go('inicio') }), Hint('Vale solo para el chat de esta clase. Los demás no se enteran.')), waiting.el, list);
  let students = [];
  const replace = (s) => { students = students.map((x) => (x.userId === s.userId ? s : x)); paint(s.userId); };

  function row(s) {
    const own = env.chat().textMode === 'own', value = s.muted ? 'nada' : own && !s.own ? 'frases' : 'todo', name = nameOf({ alias: s.name, username: s.username });
    const why = s.waiting ? 'Falta tu visto bueno: no entra al chat' : !s.online ? 'Online apagado en la Zona de adultos: no entra al chat' : s.muted ? mutedText(s) : !s.welcomed ? 'Todavía no ha entrado en el clan' : null;
    async function change(v) {
      let next = null;
      if (v === 'nada') next = await muteDialog(env, s.userId, s);
      else {
        if (s.muted && !(next = await unmute(env, s.userId, s))) { paint(s.userId); return; }
        if (own && (next ?? s).own !== (v === 'todo')) next = (await env.call('patch', `/students/${s.userId}`, { own: v === 'todo' }))?.student ?? next;
      }
      if (next) replace(next); else paint(s.userId);      // si no, se queda como estaba
    }
    return h('li', { dataset: { alumno: s.userId } }, face(env.S, s.userId, s), h('div', StudentName({ alias: s.name, username: s.username }), why ? h('small', why) : null),
      s.waiting || !s.online ? null : Segmented({ size: 'sm', label: `Qué puede escribir ${name}`, value, options: [{ value: 'todo', label: own ? 'Todo' : 'Puede escribir' }, ...(own ? [{ value: 'frases', label: 'Solo frases' }] : []), { value: 'nada', label: 'Nada' }], onChange: change }));
  }
  function paint(focus = null) {
    waiting.refresh();
    mount(list, students.length ? students.map(row) : h('li.clp-vacio', EmptyState({ guide: 'lumi', kind: 'amigos', size: 130, title: 'Todavía no hay nadie en la clase', text: 'Cuando entren con el código, saldrán aquí.' })));
    if (focus) list.querySelector(`[data-alumno="${focus}"] [aria-checked="true"]`)?.focus({ preventScroll: true });
  }
  async function load() {
    const r = await env.call('get', '/students');
    if (!r) return;
    students = r.students; paint(); el.querySelector('[data-act="volver"]')?.focus({ preventScroll: true });
  }
  return { el, load, stop() {}, refresh: () => { env.call('get', '/students').then((r) => { if (r) { students = r.students; paint(); } }); } };
}
