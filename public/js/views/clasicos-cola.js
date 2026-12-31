// Clásicos · PARTIDA RÁPIDA · #/clasicos/cartas/rapida (contrato: docs/CLASICOS.md §7)
//
// La de La Última Carta; la del ajedrez (#/clasicos/ajedrez/rapida) es ajedrez/cola.js, y se abre desde aquí. Dibuja y adivina no tiene: lleva a crear.
// Se busca con gente de verdad: ni bots ni fingir que se busca. Sale puesto «Me da igual», porque con poca gente partir la cola hace que nadie se
// encuentre. A los 20 s, si solo hay gente en la otra, se ofrece; al minuto sin nadie, crear una sala e invitar. Salir de aquí saca de la cola.
import { h, mount, fmtTime } from '/js/core/dom.js';
import { Button, NewVersion, Segmented } from '/js/ui/index.js';
import { icon, createMascot } from '/js/art/index.js';
import { control, offReason, onControl } from '/js/core/control.js';
import { rotuloEl } from '/js/art/clasicos/rotulo.js';
import { fanEl } from '/js/art/clasicos/portada.js';
import { tables } from '/js/online/tables-client.js';
import { UPDATING } from '/js/views/sala/comun.js';
import { CLASSICS_MODE, CLASSIC_GAMES, ERRORS, TABLE_TIMES, gameBySlug } from '/shared/clasicos/online.js';
import { defaultConfig } from '/shared/clasicos/opciones.js';
import { Back, GAME, NO_WIFI, avatarOf, claCss, enterError, openRoom, toMine } from './clasicos/comun.js';
import { volver } from './clasicos/volver.js';

const WANT = [{ value: 'any', label: 'Me da igual', variants: ['classic', 'calc'] }, { value: 'classic', label: 'Normal', variants: ['classic'] }, { value: 'calc', label: 'Con cálculo', variants: ['calc'] }];
const OTHER = { classic: { variant: 'calc', text: 'Hay alguien esperando en la de cálculo. ¿Juegas con ellos?' }, calc: { variant: 'classic', text: 'Hay alguien esperando en la normal. ¿Juegas con ellos?' } };
const TIPS = ['Echa una del mismo color o del mismo número.', '¿No tienes ninguna? Toca el mazo y roba una.', 'Cuando te quede una carta, ¡dilo!', 'Si alguien no avisa, puedes pillarle.', 'Los comodines valen siempre: tú eliges el color.'];
const KEY = 'tg:clasicos:rapida';
const remembered = () => { try { const v = sessionStorage.getItem(KEY); return WANT.some((w) => w.value === v) ? v : 'any'; } catch { return 'any'; } };

export default async function view(ctx) {
  const game = gameBySlug(ctx.params.juego)?.id;
  if (!game) { ctx.navigate('/clasicos', { replace: true }); return h('div'); }
  if (game === 'chess') return (await import('./ajedrez/cola.js')).default(ctx);
  if (game === 'draw') { ctx.navigate('/clasicos/:juego/crear', { params: { juego: ctx.params.juego }, replace: true }); return h('div'); }      // solo se juega con gente de tu clase: no hay cola
  await claCss();
  const me = ctx.session.me ?? {};
  let want = remembered(), state = 'connecting', leaving = false, joining = false, queued = false, offer = '', since = 0, tip = Math.floor(Math.random() * TIPS.length), lumi = null;
  const variants = () => WANT.find((w) => w.value === want).variants;

  const title = h('h1', { tabindex: '-1', 'data-autofocus': '' }, 'Buscando gente…'), sub = h('p.cla-cola__sub', { role: 'status' }), clock = h('b', '0:00');
  const clockEl = h('p.cla-cola__reloj', { aria: { hidden: 'true' } }, icon('cronometro', { size: null }), clock), tipEl = h('p.cla-cola__truco');
  const choice = Segmented({ options: WANT, value: want, label: '¿A cuál quieres jugar?', fill: true, onChange: (v) => { want = v; try { sessionStorage.setItem(KEY, v); } catch { /* modo privado */ } join(); } });
  const pick = h('div.cla-cola__que', h('h2', '¿A cuál?'), choice), offerBox = h('div.cla-cola__oferta', { role: 'status' }), actions = h('div.cla-cola__botones'), art = h('div.cla-cola__dibujo', { aria: { hidden: 'true' } });
  const el = h('section.view--full.cla-cola', h('header.cla-cab', Back({ label: 'Dejar de buscar', onClick: () => { ctx.sfx.play('back'); quit(); } }), h('span.cla-cab__rotulo', rotuloEl('cartas1'))),
    h('div.cla-cola__centro', art, title, sub, clockEl, pick, offerBox, tipEl, actions));

  const drawing = () => { lumi?.destroy(); lumi = null; mount(art, h('span.cla-cola__mia', avatarOf({ avatar: me.equipped?.avatar, frame: me.equipped?.frame })), fanEl(), h('span.cla-cola__mia.es-hueco', '?')); };
  const button = (label, onClick, o = {}) => Button({ label, size: 'lg', onClick, ...o });
  const cancel = () => button('Dejar de buscar', () => quit(), { variant: 'ghost', dataset: { act: 'cancelar' } });
  const back = () => button('Volver', () => quit(), { variant: 'ghost', sound: 'back' });
  const again = (label = 'Buscar otra vez') => button(label, () => join(), { icon: 'recargar', dataset: { act: 'reintentar' } });
  const makeRoom = (label = 'Crear sala e invitar') => button(label, () => room(), { icon: 'amigos', dataset: { act: 'sala' } });

  function paint(next, head, text, buttons = [cancel()]) {
    state = next; el.dataset.estado = next;
    if (title.textContent !== head) title.textContent = head;
    if (sub.textContent !== text) sub.textContent = text;
    const on = next === 'searching';
    clockEl.hidden = tipEl.hidden = !on; pick.hidden = !on && next !== 'connecting';
    if (!on) { offer = ''; mount(offerBox); }
    mount(actions, buttons);
  }
  function notice(head, text, buttons = [back(), again()], mood = 'think') {
    lumi?.destroy(); lumi = createMascot({ size: 150, mood }); mount(art, lumi.el);
    paint('notice', head, text, buttons);
    actions.querySelector('.btn')?.focus({ preventScroll: true });
  }
  const near = () => Math.max(0, ...variants().map((v) => tables.queue?.waiting?.[v] ?? 0));
  function searching() {
    if (state !== 'searching') { drawing(); paint('searching', 'Buscando gente…', ''); tipEl.textContent = TIPS[tip]; since = tables.queue?.since ?? tables.serverNow(); }
    const n = near(), text = n ? (n === 1 ? '¡Ya hay otra persona! Empezamos enseguida.' : `¡Ya sois ${n + 1}! Empezamos enseguida.`) : 'En cuanto llegue alguien, ¡a jugar!';
    if (sub.textContent !== text) sub.textContent = text;
    look();
  }
  /** Lo que se ofrece según lo que se lleva esperando. */
  function look() {
    if (state !== 'searching' || !tables.queue) return;
    const ms = Math.max(0, tables.serverNow() - since), other = OTHER[want];
    clock.textContent = fmtTime(Math.floor(ms / 1000));
    const next = near() ? '' : other && ms >= TABLE_TIMES.queueOtherMs && tables.queue.waiting?.[other.variant] > 0 ? 'other' : ms >= TABLE_TIMES.queueNobodyMs ? 'nobody' : '';
    if (next === offer) return;
    offer = next;
    const box = { other: () => [h('p', other.text), Button({ label: 'Sí, con ellos', icon: 'jugar', dataset: { act: 'con-ellos' }, onClick: () => { want = 'any'; choice.setValue('any'); join(); } })], nobody: () => [h('p', 'Ahora mismo no hay nadie más'), makeRoom()], '': () => [] }[next]();
    mount(offerBox, box);
    if (next) ctx.sfx.play('notify');
  }

  async function go(code) {
    if (leaving) return;
    leaving = true;
    ctx.sfx.play('join');
    await ctx.navigate('/clasicos/mesa/:code', { params: { code }, replace: true });
  }
  const resting = () => { const all = !control.modeOn(CLASSICS_MODE); return notice(`${all ? 'Los clásicos están' : 'La Última Carta está'} descansando`, `Tu profe ${all ? 'los' : 'la'} ha apagado por ahora. ¡Hay más juegos!`, [button('Ver a qué jugar', () => { leaving = true; return ctx.navigate(all ? '/juegos' : '/clasicos'); }, { icon: 'jugar' })], 'sleep'); };
  const locked = (permission) => (permission === 'off' ? notice('Ahora no puedes jugar en línea', ERRORS.online_off, [back()], 'sad-soft')
    : notice('La partida rápida está apagada para ti', 'Con código y con tus amigos sí puedes jugar.', [back(), makeRoom()], 'think'));
  function failed(e) {
    if (e.code === 'already_in_room') { leaving = true; enterError(ctx, e, (path, o) => ctx.navigate(path, { ...o, replace: true })); if (!e.details?.code) { leaving = false; notice('Ya estás en otra partida', e.message, [back()]); } } else if (offReason(e)) resting();
    else if (e.code === 'online_off' || e.code === 'online_private_only') locked(e.code === 'online_off' ? 'off' : 'private-only');
    else if (e.code === 'client_outdated') { paint('notice', 'Hay una versión nueva', '', []); mount(art); mount(actions, NewVersion({ text: 'Recarga la página para seguir jugando.' })); } else if (e.code === 'server_restarting') paint('connecting', UPDATING.title, 'En un momento seguimos buscando.');
    else if (e.code === 'tables_full') notice('No cabe ni una mesa más', ERRORS.tables_full); else if (e.code === 'rate_limited') notice('¡Vas muy deprisa!', 'Espera unos segundos y vuelve a buscar.');
    else notice('No hay conexión con el juego', NO_WIFI, [back(), again('Reintentar')]);
  }
  /** Hay mesa. Si ha pedido buscar, es la que se le ha encontrado, quizá durante un corte; si no, una que ya tenía a medias. */
  function found(table) { if (queued) go(table.code); else { leaving = true; toMine(ctx, table); } }
  async function join() {
    if (joining || leaving) return;
    joining = true;
    if (state !== 'searching') { drawing(); paint('connecting', 'Buscando gente…', 'Un momento…'); }
    try {
      const s = await tables.connect();
      if (leaving) return;
      if (s.table && ['playing', 'paused'].includes(s.table.phase)) { found(s.table); return; }
      const asked = want;
      queued = true;
      await tables.queueJoin(GAME, variants());
      if (leaving) { tables.queueLeave().catch(() => {}); return; }
      if (asked !== want) { joining = false; join(); return; }          // ha cambiado de idea mientras contestaba
      if (tables.queue) searching();
    } catch (e) { if (!leaving) failed(e); } finally { joining = false; }
  }
  async function quit() {
    if (leaving) return;
    leaving = true;
    await volver(ctx, '/clasicos');
  }
  async function room() {
    if (leaving) return;
    leaving = true;
    try { await openRoom(ctx, { ...defaultConfig(), calc: want === 'calc' }, { ask: true, replace: true }); } catch (e) { leaving = false; enterError(ctx, e, (path, o) => { leaving = true; return ctx.navigate(path, { ...o, replace: true }); }); }
  }

  const offs = [
    tables.on('queue', (m) => {
      if (leaving) return;
      if (m.state === 'searching') searching();
      else if (m.reason === 'replaced') notice('Estás buscando en otra ventana', 'La búsqueda sigue en la otra pestaña.', [back(), again('Buscar aquí')], 'surprised');
      else if (m.reason === 'mode_off') resting(); else if (m.reason === 'not_allowed') locked(tables.session?.onlinePermission ?? me.permissions?.online);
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
  onControl(ctx, () => { if (state === 'notice' && control.modeOn(CLASSICS_MODE) && control.modeOn(CLASSIC_GAMES[GAME].mode) && title.textContent.includes('descansando')) notice('¡Ya se puede jugar!', '¿Buscamos gente?', [back(), again('Buscar gente')], 'cheer'); });
  ctx.interval(look, 500);
  ctx.interval(() => { if (state === 'searching') { tip = (tip + 1) % TIPS.length; tipEl.textContent = TIPS[tip]; } }, 7000);
  ctx.keys({ Escape: () => { quit(); } });
  ctx.onCleanup(() => { offs.forEach((off) => off()); lumi?.destroy(); if (tables.queue) tables.queueLeave().catch(() => {}); });
  join();
  return { el };
}
