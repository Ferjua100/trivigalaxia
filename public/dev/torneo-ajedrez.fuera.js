// Torneo de ajedrez · MUESTRA: el torneo «Por jornadas» fuera de la partida: el menú del Ajedrez y Mis clases (alumno y docente).
// El menú y Mis clases del alumno son los de verdad, con datos de mentira; lo nuevo es lo que se añade aquí.
import { h, mount } from '/js/core/dom.js';
import { store } from '/js/core/store.js';
import { session } from '/js/core/session.js';
import { setGame } from '/js/core/games.js';
import { icon } from '/js/art/index.js';
import { chrome } from '/js/ui/chrome.js';
import { Button, ScreenHeader, Tabs } from '/js/ui/index.js';
import { ClassEmblem } from '/js/views/mis-clases/profe-comun.js';
import { Cara, encogeNombre } from '/js/ui/torneo/piezas.js';
import { tables } from '/js/online/tables-client.js';
import { COLORES, Dias as Calendario, copaAjedrez } from './torneo-ajedrez.piezas.js';
import { DIAS, quien } from './torneo-ajedrez.datos.js';

const YO = quien(6), nada = () => {}, CLASE = { id: 1, name: '3.º B', grade: 3, color: '#2FBF71', teacher: 'Seño Nebulosa' };

const Dias = (o) => Calendario(DIAS, { hechas: 1, ...o });
const Titulo = (tag, sub) => h('div.ta-tarjeta__t', h(tag, 'Torneo de 3.º B'), h('p', sub));
/** La tarjeta del torneo: la misma en el menú del Ajedrez y en Mis clases. */
const Tarjeta = (cls = null) => h('section.ta-tarjeta', { class: cls, style: COLORES, aria: { label: 'Tu torneo de ajedrez' } }, h('span.ta-tarjeta__copa', copaAjedrez({ animated: true })),
  Titulo('h2', [h('b', 'Rondas 3 y 4: el martes'), ' · Llevas 1 punto']), Button({ label: 'Ver el torneo', icon: 'bandera', onClick: nada }), Dias({ corto: cls === 'es-tira' }));

/** Lo que la pantalla de verdad pide al servidor, de mentira. */
function contexto(answers, quienes = {}) {
  const me = { id: 6, username: YO.name, grade: 3, equipped: YO.equipped, coins: 340, gems: 6, xp: 820, ...quienes };
  session.devMock(true, me, { persist: false }); store.set('meta', { ...store.get('meta'), notices: { classics: {}, crosswords: {}, journey: {} } });
  tables.connect = () => new Promise(nada);
  const off = new AbortController();
  return { api: { get: async (path) => { for (const [k, v] of Object.entries(answers)) if (path.startsWith(k)) return structuredClone(v); throw Object.assign(new Error('muestra'), { status: 404 }); }, messageOf: () => 'Muestra' }, session, store, sfx: { play: nada }, signal: off.signal, params: {}, query: {}, leaving: false, navigate: nada, back: nada, setTitle: nada, onCleanup: nada, keys: nada, interval: nada, timeout: nada, on: nada };
}
const cromo = async (nav) => { await chrome.init({ navigate: nada }); chrome.apply({ chrome: 'hub', nav }); };
const listo = () => new Promise((ok) => { setTimeout(ok, 500); });

export async function Menu(main) {
  const ctx = contexto({ '/classics/chess/me': { stats: { lessons: 12 }, open: 0 }, '/friends': { friends: [quien(4), quien(10), quien(15)].map((p, i) => ({ id: p.i, username: p.name, equipped: p.equipped, level: 5, presence: i < 2 ? 'online' : 'offline', online: i < 2 })), incoming: [], outgoing: [] }, '/groups/mine': { groups: [], homework: [] } });
  setGame('classics'); await cromo('inicio');
  const { default: view } = await import('/js/views/ajedrez/menu.js'), el = await view(ctx);
  // lo nuevo: la tarjeta del torneo en marcha, arriba, y «Crear torneo» con los otros botones
  el.querySelector('.cla-menu__arriba').before(Tarjeta('es-tira'));
  el.querySelector('.cla-hero__dos').prepend(Button({ label: 'Crear torneo', icon: 'corona', variant: 'success', dataset: { act: 'torneo' }, onClick: nada }));
  mount(main, el); await listo();
}
export async function ClaseAlumno(main) {
  const ctx = contexto({ '/groups/mine': { groups: [{ ...CLASE, waiting: false }], homework: [] }, '/assignments/mine': { today: '2027-01-19', cards: [], messages: 0, globes: [], notice: null } });
  await cromo('inicio');
  const { StudentView } = await import('/js/views/mis-clases/alumno.js'), view = StudentView(ctx);
  const el = view.el ?? view; el.classList.add('view'); mount(main, el); await listo();
  main.querySelector('.mis-clases__main').prepend(Tarjeta());
}

export async function ClaseDocente(main) {
  contexto({}, { username: 'Nebulosa', role: 'teacher', equipped: { ...YO.equipped, avatar: 'buho', frame: 'estrellas' } }); await cromo('inicio');
  const duo = (a, b, ca, text, ...b_) => h('li', h('span.ta-duo', Cara(a), b ? Cara(b) : null), h('span.ta-duo__t', h('b', b ? `${a.name} y ${b.name}` : a.name), h('small', text)), b_);
  const torneo = h('div.mcp-tab.ta-prof', { style: COLORES },
    h('section.ta-tarjeta.es-prof', h('span.ta-tarjeta__copa', copaAjedrez({ animated: true })), Titulo('h2', [h('b', 'Tocan las rondas 3 y 4: el martes 19'), ' · 7 minutos por persona']), Button({ label: 'Abrir el torneo', icon: 'jugar', size: 'lg', shine: true, onClick: nada }), Dias()),
    h('div.ta-prof__dos', h('section.mnd-caja', h('h2', 'Antes de empezar'), h('ul.ta-avisos', duo(quien(7), quien(10), null, 'Su partida de la ronda 2 está a medias. La siguen al empezar: 6 minutos como mucho.'), duo(quien(16), null, null, 'Faltó el jueves. Entra en la ronda 3 y sigue en juego.'))),
      h('section.mnd-caja', h('h2', 'Si alguien falta'), h('p.ta-prof__p', 'No tienes que hacer nada: juega quien esté ese día. Y quien llega nuevo entra en la ronda que toque.'), h('div.ta-prof__b', Button({ label: 'Cambiar los días', icon: 'calendario', size: 'sm', variant: 'secondary', onClick: nada }), Button({ label: 'Abrir la pizarra', icon: 'clase', size: 'sm', variant: 'info', onClick: nada })))));
  const header = ScreenHeader({ title: CLASE.name, icon: 'clase', back: nada, subtitle: '3.º de primaria · 19 alumnos' });
  header.querySelector('.screen-head__icon').replaceChildren(ClassEmblem(CLASE));
  header.querySelector('.screen-head__actions').append(h('div.mcp-actions', Button({ label: 'Dar un premio', icon: 'regalo', variant: 'secondary', onClick: nada }), Button({ label: 'Partida en directo', icon: 'jugar', variant: 'secondary', onClick: nada }), Button({ label: 'Mandar deberes', icon: 'misiones', onClick: nada })));
  mount(main, h('section.view.view--wide.mcp.mcp-class', header, Tabs({ label: 'Apartados de la clase', class: 'mcp-tabs', value: 'torneos', tabs: [['deberes', 'Deberes', 'misiones'], ['torneos', 'Torneos', 'trofeo'], ['alumnos', 'Alumnos', 'amigos'], ['seguimiento', 'Seguimiento', 'ranking'], ['mensajes', 'Mensajes', 'editar'], ['ajustes', 'Ajustes', 'ajustes']].map(([id, label, ico]) => ({ id, label, icon: ico, content: id === 'torneos' ? torneo : h('p', 'Como hasta ahora.') })) })));
  encogeNombre(main, '[data-fit]', { min: 0.6, minPx: 14 }); await listo();
}
