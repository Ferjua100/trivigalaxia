// Clásicos · AJEDREZ · BUSCAR RIVAL · #/clasicos/ajedrez/rapida (docs/AJEDREZ.md §7.2). La abre views/clasicos-cola.js.
//
// Se busca con gente de verdad, sin elegir nada. Mientras, un reto de «Mate en una» para jugar: al encontrar a alguien se deja a medias, sin avisos, y a la
// mesa. A los 20 s se dice que se puede seguir con los retos; al minuto sin nadie, que no hay nadie más. Salir de aquí saca de la cola.
import { h, mount, fmtTime, wait } from '/js/core/dom.js';
import { Button, NewVersion } from '/js/ui/index.js';
import { createGuide, icon } from '/js/art/index.js';
import { offReason, onControl } from '/js/core/control.js';
import { tables } from '/js/online/tables-client.js';
import { UPDATING } from '/js/views/sala/comun.js';
import { ERRORS, TABLE_TIMES } from '/shared/clasicos/online.js';
import { defaultConfig } from '/shared/clasicos/ajedrez/opciones.js';
import { NO_WIFI, enterError, toMine } from '../clasicos/comun.js';
import { volver } from '../clasicos/volver.js';
import { Exercise, keepSending, saveLearned } from './escuela.js';
import { showPrize } from './leccion.js';
import { GAME, askKnows, chessContent, chessCss, chessMe, chessOn, openChess, resting } from './portal.js';
import { puzzleStep } from './retos.js';

const HOME = '/ajedrez', FOUND_MS = 1100;

export default async function view(ctx) {
  await chessCss();
  ctx.setTitle('Buscar rival');
  const root = h('section.view--full.le-sitio'), me = ctx.session.me ?? {};
  let state = 'connecting', leaving = false, joining = false, queued = false, offer = '', since = 0, guide = null, ex = null, list = [], done = new Set(), at = 0;

  /* ---------- la búsqueda, arriba ---------- */
  const title = h('b'), text = h('span'), clock = h('i', { aria: { hidden: 'true' } }, '0:00'), offers = h('div.co-oferta', { role: 'status' });
  const bar = h('div.co-barra', h('span.co-lupa', { aria: { hidden: 'true' } }, icon('cronometro', { size: null })), h('p', { role: 'status' }, title, text), clock);
  function paint(next, head, sub = '') {
    state = next; root.dataset.estado = next; bar.dataset.estado = next;
    if (title.textContent !== head) title.textContent = head;
    if (text.textContent !== sub) text.textContent = sub;
    clock.hidden = next !== 'searching';
    if (next !== 'searching') { offer = ''; mount(offers); }
  }
  const button = (label, onClick, o = {}) => Button({ label, size: 'lg', onClick, ...o });
  const back = () => button('Volver', () => quit(), { variant: 'ghost', sound: 'back' });
  const again = (label = 'Buscar otra vez') => button(label, () => join(), { icon: 'recargar', dataset: { act: 'reintentar' } });
  const makeRoom = (o = {}) => button('Crear sala e invitar', () => room(), { icon: 'amigos', dataset: { act: 'sala' }, ...o });

  /* ---------- el reto de mientras ---------- */
  async function school() {
    ex?.destroy(); guide?.destroy(); guide = null;
    ex = Exercise(ctx, { title: 'Buscando rival', sub: 'Mientras, un reto', back: () => quit(), backLabel: 'Dejar de buscar', onSolved: solved });
    ex.top.append(bar, offers); mount(root, ex.el);
    if (!list.length) {
      try {
        const [book, mine] = await Promise.all([chessContent(ctx), chessMe(ctx).catch(() => ({ learned: [] }))]);
        list = book.mate; done = new Set(mine.learned); at = Math.max(0, list.findIndex((x) => !done.has(x.id)));
      } catch { if (ex && !ctx.signal.aborted) ex.say('En cuanto llegue alguien, ¡a jugar!', '', { speak: false }); return; }
    }
    if (ex && !leaving && !ctx.signal.aborted) next(false);
  }
  function next(focus = true) { const { step, head } = puzzleStep('mate', list[at]); ex.open(step, { head, text: '' }); if (focus) ex.toBoard(); }
  function solved(answers) {
    const one = list[at], here = ex;
    done.add(one.id);
    saveLearned(ctx, one.id, [answers]).then((r) => { if (!ctx.signal.aborted && ex === here && list[at] === one && ex.status === 'done') showPrize(ctx, r, ex.extra, { quiet: true }); });
    const k = [...list.keys()].map((i) => (at + 1 + i) % list.length).find((i) => !done.has(list[i].id)) ?? (at + 1) % list.length;
    return [button('El siguiente', () => { ctx.sfx.play('click'); at = k; next(); }, { icon: 'jugar', shine: true, dataset: { act: 'siguiente' } })];
  }

  /* ---------- lo que no es buscar ---------- */
  function notice(head, sub, buttons = [back(), again()], mood = 'think') {
    paint('notice', head, sub);
    ex?.destroy(); ex = null; guide?.destroy(); guide = createGuide({ size: 150, mood });
    mount(root, h('div.cla-aviso', { role: 'alert' }, guide.el, h('h1', head), h('p', sub), h('div.cla-aviso__b', buttons)));
    root.querySelector('.btn')?.focus({ preventScroll: true });
  }
  const restingNow = () => { ex?.destroy(); ex = null; paint('notice', 'El ajedrez está descansando'); mount(root, resting(ctx)); };
  const locked = (permission) => (permission === 'off' ? notice('Ahora no puedes jugar en línea', `${ERRORS.online_off} Mientras, tienes los retos.`, [back(), button('Retos', () => ctx.navigate('/ajedrez/retos/:kind', { params: { kind: 'mate' }, replace: true }), { icon: 'cerebro' })], 'sad-soft')
    : notice('Buscar rival está apagado para ti', 'Con código y con tus amigos sí puedes jugar.', [back(), makeRoom()]));
  function searching() {
    if (state !== 'searching') since = tables.queue?.since ?? tables.serverNow();
    if (!ex) school();
    paint('searching', 'Buscando rival…', offer === '' ? 'En cuanto llegue alguien, ¡a jugar!' : text.textContent); look();
  }
  /** Lo que se dice según lo que se lleva esperando. */
  function look() {
    if (state !== 'searching' || !tables.queue) return;
    const ms = Math.max(0, tables.serverNow() - since);
    clock.textContent = fmtTime(Math.floor(ms / 1000));
    const now = ms >= TABLE_TIMES.queueNobodyMs ? 'nobody' : ms >= TABLE_TIMES.queueOtherMs ? 'wait' : '';
    if (now === offer || (offer === 'hushed' && now === 'nobody')) return;
    offer = now;
    if (now === 'wait') text.textContent = 'Puedes seguir con los retos: te avisamos';
    if (now !== 'nobody') return;
    text.textContent = 'Ahora mismo no hay nadie más';
    mount(offers, makeRoom({ size: 'sm' }), Button({ label: 'Seguir con los retos', size: 'sm', variant: 'info', dataset: { act: 'seguir-retos' }, onClick: () => { offer = 'hushed'; mount(offers); text.textContent = 'Seguimos buscando. Te avisamos'; if (ex?.status === 'play') ex.toBoard(); } }));
    ctx.sfx.play('notify');
  }

  /* ---------- la cola ---------- */
  async function go(code) {
    if (leaving) return;
    leaving = true;
    ex?.stop(); paint('found', '¡Tienes rival!', 'A la mesa'); ctx.sfx.play('join');
    await wait(FOUND_MS);
    if (!ctx.signal.aborted && !ctx.leaving) await ctx.navigate('/clasicos/mesa/:code', { params: { code }, replace: true });
  }
  function failed(e) {
    if (e.code === 'already_in_room') { leaving = true; enterError(ctx, e, (path, o) => ctx.navigate(path, { ...o, replace: true })); if (!e.details?.code) { leaving = false; notice('Ya estás en otra partida', e.message, [back()]); } } else if (offReason(e)) restingNow();
    else if (e.code === 'online_off' || e.code === 'online_private_only') locked(e.code === 'online_off' ? 'off' : 'private-only');
    else if (e.code === 'client_outdated') { notice('Hay una versión nueva', '', []); mount(root, NewVersion({ text: 'Recarga la página para seguir jugando.' })); } else if (e.code === 'server_restarting') paint('connecting', UPDATING.title, 'En un momento seguimos buscando.');
    else if (e.code === 'tables_full') notice('No cabe ni una mesa más', ERRORS.tables_full); else if (e.code === 'rate_limited') notice('¡Vas muy deprisa!', 'Espera unos segundos y vuelve a buscar.');
    else notice('No hay conexión con el juego', NO_WIFI, [back(), again('Reintentar')]);
  }
  /** Hay mesa. Si ha pedido buscar, es la que se le ha encontrado, quizá durante un corte; si no, una que ya tenía a medias. */
  function found(table) { if (queued) go(table.code); else { leaving = true; toMine(ctx, table); } }
  async function join() {
    if (joining || leaving) return;
    joining = true;
    if (!ex) school();
    if (state !== 'searching') paint('connecting', 'Buscando rival…', 'Un momento…');
    try {
      const s = await tables.connect();
      if (leaving) return;
      if (s.table && ['playing', 'paused'].includes(s.table.phase)) { found(s.table); return; }
      queued = true;
      await tables.queueJoin(GAME, ['classic']);
      if (leaving) { if (!tables.room) tables.queueLeave().catch(() => {}); return; }
      if (tables.queue) searching();
    } catch (e) { if (!leaving) failed(e); } finally { joining = false; }
  }
  async function quit() { if (leaving) return; leaving = true; await volver(ctx, HOME); }
  async function room() {
    if (leaving) return;
    leaving = true;
    try { await openChess(ctx, defaultConfig(), { ask: true, replace: true }); } catch (e) { leaving = false; enterError(ctx, e, (path, o) => { leaving = true; return ctx.navigate(path, { ...o, replace: true }); }); }
  }

  const offs = [
    tables.on('queue', (m) => {
      if (leaving) return;
      if (m.state === 'searching') searching();
      else if (m.reason === 'replaced') notice('Estás buscando en otra ventana', 'La búsqueda sigue en la otra pestaña.', [back(), again('Buscar aquí')], 'surprised');
      else if (m.reason === 'mode_off') restingNow(); else if (m.reason === 'not_allowed') locked(tables.session?.onlinePermission ?? me.permissions?.online);
      else if (m.reason === 'tables_full') notice('No cabe ni una mesa más', ERRORS.tables_full);
      else if (state === 'searching') notice('Ya no estás buscando', '¿Buscamos otra vez?');
    }),
    tables.onRoom((r) => { if (r && !leaving) found(r); }),
    tables.on('status', (status) => {
      if (leaving || state === 'notice') return;
      if (status === 'reconnecting') paint('connecting', tables.updating ? UPDATING.title : 'Volviendo a conectar…', 'En un momento seguimos buscando.'); else if (status === 'open') join();
      else if (status === 'closed') notice('Se ha cortado la conexión', 'Prueba otra vez en un momento.', [back(), again('Reintentar')]);
    }),
  ];
  onControl(ctx, () => { if (!chessOn()) { if (!leaving) restingNow(); } else if (state === 'notice' && title.textContent.includes('descansando')) notice('¡El ajedrez ha vuelto!', '¿Buscamos rival?', [back(), again('Buscar rival')], 'cheer'); });
  ctx.interval(look, 500); keepSending(ctx);
  ctx.keys({ Escape: () => { if (ex?.onBoard()) return false; quit(); return undefined; } });
  ctx.onCleanup(() => { leaving = true; offs.forEach((off) => off()); ex?.destroy(); guide?.destroy(); if (tables.queue) tables.queueLeave().catch(() => {}); });

  /** Antes de buscar, la primera vez: a quien no sabe mover se le enseña, y no se le pone ya con alguien delante. */
  async function begin() {
    if (me.permissions?.online && me.permissions.online !== 'all') { locked(me.permissions.online); return; }
    const knows = await askKnows(ctx);
    if (ctx.signal.aborted) return;
    if (knows === 'learn') { leaving = true; ctx.navigate('/ajedrez/aprender', { replace: true }); return; }
    if (!knows) { quit(); return; }
    join();
  }
  if (!chessOn()) { restingNow(); return { el: root }; }
  paint('connecting', 'Buscando rival…', 'Un momento…'); mount(root, h('p.cla-cargando', { role: 'status' }, 'Un momento…'));
  return { el: root, onShow() { begin(); } };
}
