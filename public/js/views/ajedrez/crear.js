// Clásicos · AJEDREZ · CREAR PARTIDA · #/clasicos/ajedrez/crear (docs/AJEDREZ.md §3.1, §6.4 y §12). La abre views/clasicos-crear.js.
//
// ?seguir=<id>: se sigue una guardada. Van con ella sus jugadas y los colores; el tiempo y las ayudas se eligen otra vez.
//   ChessOptions({ config, seat, onChange(patch) })  → { el, value, set(config) }     las opciones: también las enseña «Cambiar», en la sala
//   describeChess(config)                            → [[icono, frase]]               lo elegido, en corto
import { h, mount } from '/js/core/dom.js';
import { Button, SkeletonRows, Switch, iconNode } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { onControl } from '/js/core/control.js';
import { RestingState } from '/js/ui/resting.js';
import { piezaEl, relojDobleEl, rotuloAjedrezEl } from '/js/art/clasicos/ajedrez.js';
import { ERRORS } from '/shared/clasicos/online.js';
import { LIMITS, TIMES } from '/shared/clasicos/ajedrez/opciones.js';
import { enterError } from '../clasicos/comun.js';
import { ChessBack, askKnows, chessCss, chessOn, openChess, resting, saveChess, savedChess, trozo } from './portal.js';
import { volver } from '../clasicos/volver.js';

const HELPS = [[true, 'Con ayudas', 'Ves a dónde puede ir cada pieza y te avisa del jaque'], [false, 'Como en un torneo', 'El mismo juego, sin marcas ni avisos']];
const COLORS = [['suerte', 'A suertes', ['wK', 'bK']], ['w', 'Blancas', ['wK']], ['b', 'Negras', ['bK']]];

/** `config.white` es el asiento que lleva blancas; `seat`, el de quien elige: 0 si es quien ha creado la sala. */
export function ChessOptions({ config, seat = 0, onChange = () => {} }) {
  let value = { ...config }, paints = [];
  const el = h('div.cr-opciones'), colorOf = () => (value.white === null ? 'suerte' : value.white === seat ? 'w' : 'b');
  const pick = (patch) => { value = { ...value, ...patch }; paint(); onChange(patch); };
  /** Botones de los que solo hay uno puesto. Con el tabulador se entra en ese; con las flechas se cambia. */
  function group(label, cls, now, set, items) {
    const list = items.map(([v, kind, ...kids]) => [v, h('button', { type: 'button', role: 'radio', class: kind, dataset: { valor: String(v) }, 'on:click': () => { if (now() !== v) set(v); } }, kids)]);
    paints.push(() => { for (const [v, b] of list) { const on = now() === v; b.classList.toggle('es-on', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; } });
    return h('div', { class: cls, role: 'radiogroup', aria: { label }, 'on:keydown': (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const [v, b] = list[(list.findIndex(([x]) => x === now()) + d + list.length) % list.length];
      set(v); b.focus();
    } }, list.map(([, b]) => b));
  }
  const watch = Switch({ checked: value.watch, label: 'Se puede mirar', sub: 'Quien tenga el código puede ver la partida', onChange: (on) => pick({ watch: on }) });
  function build() {
    paints = [];
    const king = (one) => piezaEl(one, { title: false });
    const art = (help) => (help ? trozo(3, 3, { '1,2': '!wN', '0,0': '.', '2,0': 'xbP' }) : h('span.cr-reloj', { aria: { hidden: 'true' } }, relojDobleEl(), king('bK')));
    mount(el, group('Cómo jugáis', 'cr-modos', () => value.help, (help) => pick({ help }), HELPS.map(([v, name, sub]) => [v, 'cla-version', h('span.cla-version__d', art(v)), h('span.cla-version__t', h('b', name), h('small', sub)), h('i', iconNode('check'))])),
      h('div.cr-dos', h('section.cla-panel', h('h2', 'Cuánto tiempo'), group('Cuánto tiempo', 'cr-tiempos', () => value.time, (time) => pick({ time }), Object.entries(TIMES).filter(([, t]) => !t.tour).map(([id, t]) => [id, 'cla-op', h('b', t.name), h('small', t.text)]))),
        h('section.cla-panel', h('h2', 'Con qué juegas'), value.from ? h('p.cla-fino', `Cada cual sigue con su color. El tuyo: ${value.white === seat ? 'blancas' : 'negras'}.`)
          : [group('Con qué juegas', 'cr-colores', colorOf, (c) => pick({ white: c === 'suerte' ? null : c === 'w' ? seat : 1 - seat }), COLORS.map(([v, name, kings]) => [v, `cla-op cr-color es-${v}`, h('span', { aria: { hidden: 'true' } }, kings.map(king)), h('b', name)])), h('p.cla-fino', 'En la revancha se cambian los colores.')], watch)));
  }
  const paint = () => { for (const one of paints) one(); watch.setChecked(value.watch); };
  build(); paint();
  return { el, get value() { return { ...value }; }, set(next) { const other = Boolean(next.from) !== Boolean(value.from); value = { ...next }; if (other) build(); paint(); } };
}

export function describeChess(config) {
  const t = TIMES[config.time];
  return [['ojo', config.help ? 'Con ayudas' : 'Como en un torneo'], ['reloj', !t.min ? 'Sin reloj' : `${t.min} minutos para cada persona${t.inc ? ` y ${t.inc} segundos más por jugada` : ''}`],
    config.from ? null : ['recargar', config.white === null ? 'Los colores, a suertes' : 'En la revancha, colores cambiados'], config.watch ? ['amigos', 'Se puede mirar'] : ['ojo-off', 'No se puede mirar']].filter(Boolean);
}

export default async function view(ctx) {
  await chessCss();
  ctx.setTitle('Crear partida');
  const saved = ctx.query.seguir ? String(ctx.query.seguir) : null, home = saved ? '/clasicos/mias' : '/ajedrez';
  const body = h('div.cla-crear__cuerpo'), foot = h('footer.cla-pie');
  const el = h('section.view--full.cla-crear.cr', h('header.cla-cab', ChessBack(ctx, home, saved ? { label: 'Volver a mis partidas', text: 'Mis partidas' } : { label: 'Volver al ajedrez', text: 'Ajedrez' }), h('h1.cr-rotulo', { aria: { label: saved ? 'Seguir una partida de ajedrez' : 'Crear partida de ajedrez' } }, rotuloAjedrezEl({ title: false }))), body, foot);
  let busy = false, options = null, game = null;
  const go = Button({ label: '¡Crear sala!', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'crear' }, onClick: () => create(go) });
  const ask = Button({ label: 'Invitar a un amigo', icon: 'amigos', size: 'lg', variant: 'info', sound: 'clickBig', dataset: { act: 'crear-invitar' }, onClick: () => create(ask, true) });
  /** `inviting`: la misma sala, con la ventana de invitar ya abierta. */
  async function create(btn, inviting = false) {
    if (busy || !options) return;
    busy = true; btn.setLoading(true);
    try { saveChess(options.value); await openChess(ctx, options.value, { rival: game?.rival ?? null, ask: inviting }); } catch (e) { enterError(ctx, e); } finally { busy = false; if (btn.isConnected) btn.setLoading(false); }
  }
  const stop = (o) => { foot.hidden = true; mount(body, RestingState(ctx, o)); };
  const leave = () => [Button({ label: 'Volver', variant: 'ghost', size: 'lg', sound: 'back', onClick: () => { volver(ctx, home); } })];
  /** La guardada: sus jugadas, y qué color llevaba cada cual. Quien crea la sala se sienta en el 0. */
  async function load() {
    mount(body, SkeletonRows({ rows: 4 }));
    try {
      const g = await ctx.api.get(`/classics/chess/games/${encodeURIComponent(saved)}`, { signal: ctx.signal });
      if (g.result !== 'open' || g.plies > LIMITS.fromPlies) { mount(body, h('div.cla-aviso', h('h1', 'Esta partida ya no se puede seguir'), h('p', g.result === 'open' ? 'Tiene demasiadas jugadas. Puedes volver a verla en Partidas.' : 'Ya está terminada. Puedes volver a verla en Partidas.'), leave())); return; }
      game = g; render();
    } catch (e) {
      if (e?.name === 'AbortError') return;
      mount(body, h('div.cla-aviso', h('h1', e?.status === 404 ? 'Esa partida ya no está guardada' : 'No se ha podido cargar la partida'), h('p', e?.status === 404 ? 'Se guardan las 50 últimas.' : 'Comprueba la conexión y prueba otra vez.'),
        h('div.cla-aviso__b', leave(), e?.status === 404 ? null : Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', onClick: load }))));
    }
  }
  function render() {
    if (!chessOn()) { foot.hidden = true; mount(body, resting(ctx)); return; }
    if (ctx.session.me?.permissions?.online === 'off') { stop({ title: 'Ahora no puedes jugar en línea', text: `${ERRORS.online_off} Mientras, tienes las lecciones y los retos.`, actions: [...leave(), Button({ label: 'Aprender', icon: 'cerebro', size: 'lg', onClick: () => ctx.navigate('/ajedrez/aprender') })] }); return; }
    if (saved && !game) { foot.hidden = true; load(); return; }
    options ??= ChessOptions({ config: { ...savedChess(), ...(game && { from: game.moves, white: game.color === 'w' ? 0 : 1 }) }, onChange: () => saveChess(options.value) });
    mount(body, game ? h('p.cr-guardada', icon('recargar', { size: 26 }), h('span', h('b', 'Seguís una partida guardada'), ` ${game.rival ? `Con ${game.rival.name}. ` : ''}El tiempo se elige otra vez, entero.`)) : null, options.el);
    mount(foot, h('p', icon('amigos', { size: 22 }), 'Para 2. Invitas a alguien o le pasas el código.'), h('div.cla-pie__b', go, game ? null : ask)); foot.hidden = false;
  }
  render();
  let was = chessOn();
  onControl(ctx, () => { const on = chessOn(); if (on !== was) { was = on; render(); } });
  ctx.keys({ Escape: () => { ctx.sfx.play('back'); volver(ctx, home); } });
  return { el, onShow() { if (!saved && options) askKnows(ctx).then((x) => { if (x === 'learn') ctx.navigate('/ajedrez/aprender'); }); } };
}
