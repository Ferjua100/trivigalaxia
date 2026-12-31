// TriviGalaxia — MIS CLASES · DOCENTE · #/mis-clases/:id/dibuja: «Dibuja y adivina» con su clase (docs/DIBUJA.md §8). Una sola página:
//
//   sin mesas abiertas   repartir la clase                          (profe-dibuja/repartir.js)
//   con mesas            verlas todas a la vez y mandar en ellas    (profe-dibuja/mesas.js · una en grande: una-mesa.js)
//   en las dos           los avisos (avisos.js) y «Más»: cuándo puede jugar la clase y sus listas (clase.js)
//   con el juego apagado solo los avisos y las listas, y las mesas que queden
//
//   DrawClassView(ctx) → { el }      ctx.params.id: la clase
//
// Las palabras a la vista (`shown`) son de esta visita: al salir y volver a entrar, todas tapadas. Al irse se deja de mirar: no queda nada bajando ni pintando.
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, ScreenHeader, toast } from '/js/ui/index.js';
import { control, onControl } from '/js/core/control.js';
import { tables } from '/js/online/tables-client.js';
import { claCss } from '/js/views/clasicos/comun.js';
import { defaultConfig, mergeConfig } from '/shared/clasicos/dibuja/opciones.js';
import { ListsBox, PlayBox, openClass } from './profe-dibuja/clase.js';
import { createDeal } from './profe-dibuja/repartir.js';
import { createGrid } from './profe-dibuja/mesas.js';
import { openNotes } from './profe-dibuja/avisos.js';
import { failBox } from './profe-comun.js';

const CSS = ['dibuja-arte', 'dibuja', 'dibuja-fuera', 'dibuja-profe'];
/** Quién se ha conectado no lo cuenta nadie: se pregunta. */
const LOOK_MS = 10_000;
const isOn = () => control.modeOn('classics') && control.modeOn('draw');

export async function DrawClassView(ctx) {
  await Promise.all([claCss(), ...CSS.map((name) => useCss(`/css/views/${name}.css`))]);
  const id = Number(ctx.params.id), classUrl = `/mis-clases/${ctx.params.id}`, root = h('div.dib-pagina'), cut = h('div.sala-banner', { role: 'status', hidden: true }, 'Sin conexión. Volviendo a conectar…'), host = h('div.dib-hueco');
  const S = { group: null, members: [], play: 'always', last: null, subjects: [], lists: [], config: defaultConfig(), cls: { tables: [], people: [], notes: 0, stopped: false } }, shown = new Set();
  let screen = null, kind = null, gone = false, asking = null;
  const leave = () => ctx.navigate(classUrl);
  /** Repartiendo o mirando las mesas, sin el menú: en un portátil hace falta toda la altura. */
  const full = (on) => document.documentElement.classList.toggle('dib-llena', on);

  /* ───────── el servidor ───────── */
  const look = () => (asking ??= tables.look(id).catch(() => null).finally(() => { asking = null; }));
  /** Manda algo. Si falla, se dice aquí y devuelve null. */
  async function teach(what, more = {}, { quiet = false } = {}) {
    try { return await tables.teach(id, what, more); } catch (e) {
      if (!quiet && !gone) toast(e.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y prueba otra vez.' : e.message, { type: e.isNetwork ? 'error' : 'info', id: 'dib-profe' });
      if (['room_not_found', 'not_found'].includes(e.code)) look();
      return null;
    }
  }
  ctx.onCleanup(tables.on('class', (m) => { if (m.group !== id) return; S.cls = m; S.cls.notes ??= 0; update(); }));
  ctx.onCleanup(tables.on('table', ({ group, code, table }) => {
    if (group !== id) return;
    const at = S.cls.tables.findIndex((t) => t.code === code), before = S.cls.tables[at];
    if (table && at >= 0) S.cls.tables[at] = table; else if (table) S.cls.tables.push(table); else if (at >= 0) S.cls.tables.splice(at, 1); else return;
    if (!table || !before || table.notes !== before.notes) look();        // el total de avisos y quién tiene mesa son de la clase, no de una
    update();
  }));
  ctx.onCleanup(tables.on('status', (status) => { cut.hidden = status === 'open' || !kind; }));
  ctx.interval(() => { if (!document.hidden && kind) look(); }, LOOK_MS);
  ctx.onCleanup(() => { gone = true; full(false); screen?.destroy?.(); screen = null; tables.look(null).catch(() => {}); });

  /* ───────── las pantallas ───────── */
  const setNotes = (n) => { S.cls.notes = n; update(); };
  const notes = () => openNotes(ctx, { S, teach, onCount: setNotes });
  const more = () => openClass(ctx, { S, onAgain: kind === 'grid' && isOn() ? () => show('deal') : null, onChange: update });
  const env = { clase: '', S, look, teach, shown, onNotes: notes, onMore: more };
  const make = {
    deal: () => createDeal(ctx, { ...env, clase: S.group.name, onBack: () => (S.cls.tables.length ? show('grid') : leave()), onDone: async () => { await look(); show('grid'); } }),
    grid: () => createGrid({ ...env, clase: S.group.name, onBack: leave }),
    off: OffScreen,
  };
  function show(next) { screen?.destroy?.(); kind = next; full(next !== 'off'); screen = make[next](); mount(host, screen.el); if (document.activeElement === document.body) host.querySelector('button')?.focus({ preventScroll: true }); }
  function update() {
    if (gone || !kind) return;
    if (kind === 'grid' && !S.cls.tables.length) { show(isOn() ? 'deal' : 'off'); return; }
    screen.update();
  }
  /** Apagado en el panel: no se reparte, pero lo avisado y las listas siguen aquí. */
  function OffScreen() {
    const main = h('div.dib-mas'), other = h('div', { hidden: true }), flag = Button({ label: 'Avisos', icon: 'bandera', variant: 'secondary', onClick: notes }), swap = (node) => { other.hidden = !node; main.hidden = Boolean(node); other.replaceChildren(...(node ? [node] : [])); };
    mount(main, h('p.dib-apagado', 'El juego está apagado en el panel del profe. Tus alumnos no lo ven.'), flag, PlayBox(ctx, { S, onChange: update }), ListsBox(ctx, { S, onChange: update, show: swap }));
    const count = () => { flag.hidden = !S.cls.notes; flag.setLabel(S.cls.notes === 1 ? '1 aviso' : `${S.cls.notes} avisos`); };
    count();
    return { el: h('section.view.view--wide.dib-fuera', ScreenHeader({ title: 'Dibuja y adivina', icon: 'editar', back: classUrl, backLabel: 'Volver a la clase' }), main, other), update: count };
  }

  /* ───────── entrar ───────── */
  async function start() {
    mount(host, h('p.cla-cargando', { role: 'status' }, 'Un momento…'));
    try {
      const [mine, all] = await Promise.all([ctx.api.get(`/draw/groups/${id}`, { signal: ctx.signal }), ctx.api.get('/draw', { signal: ctx.signal }).catch((e) => { if (isOn()) throw e; return {}; }), tables.connect().then(() => tables.look(id)).then((m) => { S.cls = { notes: 0, ...m }; })]);
      if (gone) return;
      Object.assign(S, { group: mine.group, members: [...mine.members].sort((a, b) => a.name.localeCompare(b.name, 'es')), play: mine.play, last: mine.last, subjects: all.subjects ?? [], lists: all.lists ?? [] });
      S.config = lastConfig(mine.last?.config);
      ctx.setTitle(`Dibuja y adivina · ${S.group.name}`);
      show(S.cls.tables.length ? 'grid' : isOn() ? 'deal' : 'off');
      if (ctx.query.avisos) notes();                                       // viene del inicio, a mirarlos
    } catch (e) { if (e.name === 'AbortError' || gone) return; mount(host, h('section.view.view--wide.mcp', ScreenHeader({ title: 'Dibuja y adivina', icon: 'editar', back: classUrl, backLabel: 'Volver a la clase' }), failBox(ctx, e, start))); }
  }
  /** Lo del otro día, menos lo que ya no existe. */
  function lastConfig(last) {
    const { config } = mergeConfig(defaultConfig(), last ?? {});
    return { ...config, list: S.lists.some((l) => l.id === config.list) ? config.list : null, topics: config.topics.filter((t) => S.subjects.some((s) => s.id === t)) };
  }
  onControl(ctx, () => { if (kind === 'deal' && !isOn()) show('off'); else if (kind === 'off' && isOn()) show('deal'); });
  mount(root, cut, host);
  start();
  return { el: root };
}
