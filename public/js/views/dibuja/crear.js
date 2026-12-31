// Clásicos · DIBUJA Y ADIVINA · CREAR PARTIDA · #/clasicos/dibuja/crear (docs/DIBUJA.md §7 y §14.3). La abre views/clasicos-crear.js.
//
// Se juega con gente de tu clase: por eso, además de elegir la partida, aquí se ve con qué clase es y qué mesas de ella esperan a alguien (cuántas personas hay, nunca quiénes).
// Quien no está en ninguna clase, o la tiene cerrada por su profe, lee por qué y qué puede hacer. Lo que se elige no se guarda en el aparato.
//
//   inviteFrom(ctx, amistad)      desde el menú de Clásicos: una sala de la clase que compartís, y se le avisa
//   classes(ctx)                  GET /draw: mis clases, con sus mesas abiertas y mis amistades de cada una; las materias, y las listas si se es profe
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { RestingState } from '/js/ui/resting.js';
import { EmptyState } from '/js/ui/progress.js';
import { rotuloDibujaEl } from '/js/art/clasicos/dibuja.js';
import { CLASSICS_MODE, ERRORS } from '/shared/clasicos/online.js';
import { GAME, SIGNS, defaultConfig } from '/shared/clasicos/dibuja/opciones.js';
import { Back, NO_WIFI, claCss, enterError, openRoom } from '../clasicos/comun.js';
import { volver } from '../clasicos/volver.js';
import { Options, peopleText } from './opciones.js';

const LOOK_MS = 8000;             // cada cuánto se miran las mesas de tu clase
export const classes = (ctx) => ctx.api.get('/draw', { signal: ctx.signal });
/** Las que ya no son lo que se veía: se vuelven a pedir. */
const STALE = ['no_class', 'other_class', 'class_wait', 'class_off', 'validation'];
const canOpen = (g) => g.teacher || g.play === 'always';

export async function inviteFrom(ctx, f) {
  const { groups } = await classes(ctx), ours = groups.filter((g) => g.friends.includes(f.id));
  if (!groups.length) { toast(ERRORS.no_class, { type: 'info', id: 'clasicos' }); return; }
  if (!ours.length) { toast(`A ${GAME.name} se juega con gente de tu clase, y ${f.username} no está en ella.`, { type: 'info', id: 'clasicos', icon: 'amigos' }); return; }
  const group = ours.find(canOpen) ?? ours[0];
  await openRoom(ctx, defaultConfig(), { game: GAME.id, group: group.id, invite: f });      // si su profe la tiene cerrada, lo dice el servidor
}

export default async function view(ctx) {
  await Promise.all([claCss(), useCss('/css/views/dibuja-arte.css'), useCss('/css/views/dibuja-fuera.css')]);
  ctx.setTitle('Crear partida');
  const back = () => { ctx.sfx.play('back'); volver(ctx, '/clasicos'); }, isOn = () => control.modeOn(CLASSICS_MODE) && control.modeOn(GAME.mode);
  const body = h('div.cla-crear__cuerpo'), foot = h('footer.cla-pie', { hidden: true });
  const el = h('section.view--full.cla-crear.dib-crear', h('header.cla-cab', Back({ label: 'Volver a los juegos clásicos', text: 'Juegos clásicos', onClick: back }), h('h1', rotuloDibujaEl({ lines: 1, title: 'Crear partida de Dibuja y adivina' }))), body, foot);
  let data = null, group = null, options = null, shown = '', busy = false;

  /* ---------- con qué clase, y sus mesas ---------- */
  const which = h('section.cla-panel.dib-clases', { hidden: true }), tables = h('section.cla-panel.dib-mesas', { hidden: true }), all = h('p.dib-repartir', { hidden: true });
  let whichKey = '', tablesKey = '';
  function paintWhich() {
    const { groups } = data, key = groups.map((g) => `${g.id}·${g.name}`).join();
    which.hidden = groups.length < 2;
    if (key !== whichKey) {
      whichKey = key;
      mount(which, h('h2', '¿Con qué clase?'), h('div.dib-clases__l', { role: 'group', aria: { label: '¿Con qué clase?' } }, groups.map((g) => h('button.cla-op', { type: 'button', dataset: { clase: g.id }, 'on:click': () => { ctx.sfx.play('select'); group = g.id; paint(); } }, g.name))));
    }
    for (const b of which.querySelectorAll('[data-clase]')) { const on = Number(b.dataset.clase) === group; b.classList.toggle('es-on', on); b.setAttribute('aria-pressed', String(on)); }
  }
  function paintTables(g) {
    tables.hidden = !g.open.length || g.play === 'never';
    const key = JSON.stringify([g.id, g.open.map((t) => [t.code, t.sign, t.people, t.max])]);
    if (key === tablesKey) return;
    const at = tables.contains(document.activeElement) ? document.activeElement.dataset.code : null;
    tablesKey = key;
    mount(tables, h('h2', 'Mesas de tu clase'), h('ul', g.open.map((t) => h('li', h('span', { aria: { hidden: 'true' } }, icon(t.sign ?? 'juegos', { size: 34 })), h('p', h('b', `Mesa ${SIGNS[t.sign] ?? t.code}`), h('small', `${t.people} de ${t.max}`)),
      Button({ label: 'Entrar', ariaLabel: `Entrar en la mesa ${SIGNS[t.sign] ?? t.code}`, size: 'sm', dataset: { act: 'entrar', code: t.code }, onClick: () => ctx.navigate('/clasicos/mesa/:code', { params: { code: t.code } }) })))));
    if (at) (tables.querySelector(`[data-code="${CSS.escape(at)}"]`) ?? tables.querySelector('.btn') ?? go).focus({ preventScroll: true });
  }

  /* ---------- la partida ---------- */
  const people = h('p'), go = Button({ label: '¡Crear sala!', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'crear' }, onClick: () => create(go) });
  const ask = Button({ label: 'Invitar a un amigo', icon: 'amigos', size: 'lg', variant: 'info', sound: 'clickBig', dataset: { act: 'crear-invitar' }, onClick: () => create(ask, true) });
  mount(foot, people, h('div.cla-pie__b', go, ask));
  const paintPeople = () => { const g = data.groups.find((x) => x.id === group); mount(people, icon('amigos', { size: 22 }), h('span', `${peopleText(options.value)}, ${data.groups.length > 1 ? `de ${g.name}` : 'de tu clase'}`)); };
  /** `inviting`: la misma sala, con la ventana de invitar ya abierta. */
  async function create(btn, inviting = false) {
    if (busy) return;
    busy = true; btn.setLoading(true);
    try { await openRoom(ctx, options.value, { game: GAME.id, group, ask: inviting }); } catch (e) { enterError(ctx, e); if (STALE.includes(e?.code)) load(); } finally { busy = false; if (btn.isConnected) btn.setLoading(false); }
  }

  /* ---------- lo que toca ver ---------- */
  const leave = () => Button({ label: 'Volver', variant: 'ghost', size: 'lg', sound: 'back', onClick: () => { volver(ctx, '/clasicos'); } });
  const other = () => Button({ label: 'Ver a qué jugar', icon: 'jugar', href: control.modeOn(CLASSICS_MODE) ? '#/clasicos' : '#/juegos' });
  const note = (title, text, actions) => EmptyState({ art: 'reloj', title, text, action: h('div.resting__actions', actions) });
  /** Solo se cambia de pantalla si toca otra: al volver a mirar las mesas no se pierde lo que se estaba eligiendo. */
  function put(key, make, footer = false) { foot.hidden = !footer; if (key === shown) return; shown = key; mount(body, make()); }
  function paint() {
    if (!isOn()) { const every = !control.modeOn(CLASSICS_MODE); put(`apagado ${every}`, () => RestingState(ctx, { title: every ? 'Los clásicos están descansando' : 'Dibuja y adivina está descansando', text: ERRORS.class_off, actions: [other()] })); return; }
    if (ctx.session.me?.permissions?.online === 'off') { put('sin linea', () => RestingState(ctx, { title: 'Ahora no puedes jugar en línea', text: ERRORS.online_off, actions: [leave()] })); return; }
    if (!data) { put('cargando', () => h('p.cla-cargando', { role: 'status' }, 'Un momento…')); return; }
    if (!data.groups.length) {
      const { isTeacher } = ctx.session.me ?? {};
      put('sin clase', () => (isTeacher ? note('Primero, una clase', 'Se juega con la gente de una clase. Crea la tuya y dales el código.', [leave(), Button({ label: 'Mis clases', icon: 'amigos', size: 'lg', href: '#/mis-clases' })])
        : note('Se juega con tu clase', ERRORS.no_class, [leave(), Button({ label: 'Tengo un código de clase', icon: 'llave', size: 'lg', dataset: { act: 'clase' }, href: '#/mis-clases/unirse' })])));
      return;
    }
    if (!data.groups.some((g) => g.id === group)) group = (data.groups.find(canOpen) ?? data.groups[0]).id;
    const g = data.groups.find((x) => x.id === group);
    paintWhich(); paintTables(g);
    all.hidden = !g.teacher;
    if (g.teacher && all.dataset.id !== String(g.id)) { all.dataset.id = g.id; mount(all, h('span', '¿Toda la clase?'), Button({ label: 'Repártela en mesas', icon: 'amigos', variant: 'info', dataset: { act: 'repartir' }, onClick: () => ctx.navigate('/mis-clases/:id/dibuja', { params: { id: g.id } }) })); }
    if (!canOpen(g)) {
      const wait = g.play === 'tables';
      put(`cerrada ${g.id} ${g.play}`, () => h('div.dib-cerrada', which, tables, wait ? note('Todavía no', ERRORS.class_wait, [leave()]) : RestingState(ctx, { title: 'Dibuja y adivina está descansando', text: ERRORS.class_off, actions: [other()] })));
      return;
    }
    const lists = g.teacher ? data.lists : [], key = `partida ${lists.length > 0}`;
    if (key !== shown) options = Options({ config: { ...defaultConfig(), ...options?.value, list: null }, subjects: data.subjects, lists, own: ctx.session.me?.grade ?? null, onChange: paintPeople });
    put(key, () => h('div.dib-crear__l', which, all, tables, options.el), true);
    paintPeople();
  }

  /* ---------- lo que dice el servidor ---------- */
  let asking = false, failed = false;
  async function load() {
    if (asking) return;
    asking = true;
    try { data = await classes(ctx); failed = false; paint(); } catch (e) {
      if (e?.name === 'AbortError' || data) return;
      failed = true; shown = 'fallo'; foot.hidden = true;
      mount(body, EmptyState({ kind: 'conexion', title: 'No se ha podido cargar', text: NO_WIFI, action: Button({ label: 'Reintentar', icon: 'recargar', onClick: () => { shown = ''; paint(); load(); } }) }));
    } finally { asking = false; }
  }
  paint(); load();
  ctx.interval(() => { if (!document.hidden && !busy && !failed && isOn()) load(); }, LOOK_MS);
  onControl(ctx, () => paint());
  ctx.onCleanup(ctx.store.subscribe('me', (me) => { if (me && !failed) paint(); }));
  ctx.keys({ Escape: back });
  return el;
}
