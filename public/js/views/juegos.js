// TriviGalaxia — ¿A QUÉ JUGAMOS HOY? · #/juegos, el mapa de juegos (docs/MAPA-JUEGOS.md)
//
// Cada juego es un mundo (juegos/mapa.js) y el registro es core/games.js. Arriba, «Seguir jugando»; al lado, «Hoy» (juegos/hoy.js); abajo, lo que es
// de todos los juegos: el perfil, la colección, la tienda y los amigos. Al entrar cada día, antes de elegir, el día nuevo y su premio
// (juegos/dia-nuevo.js). Con un solo juego (el profe ha apagado los demás) no hay nada que elegir: se sigue hasta su inicio.
//
// Teclado: las flechas llevan a lo que haya hacia ese lado (de «Seguir jugando», abajo, al mundo de debajo), Intro entra y F guarda en favoritos.

import { fmtNumber, h, useCss } from '/js/core/dom.js';
import { control, onControl } from '/js/core/control.js';
import { availableGames, blockedText, gameAvailable, GAMES, lastGame, noticesReady } from '/js/core/games.js';
import { resumeGame } from '/js/core/launch.js';
import { router } from '/js/core/router.js';
import { starfield } from '/js/fx/starfield.js';
import { Badge, Button, toast } from '/js/ui/index.js';
import { avatarEl, icon, logoEl } from '/js/art/index.js';
import { draw, warm, worldOf } from '/js/art/mapa/mundos.js';
import { ClanLink } from '/js/ui/clan-entrada.js';
import { yaDicho } from '/js/online/vuelta.js';
import { menuFilters, menuGame, menuSearchOn, featuredNow } from '../../../shared/games-menu.js';
import { homeworkCss } from './inicio/deberes.js';
import { installNavBadges } from './inicio/comun.js';
import { claimToday, greetNewDay } from './juegos/dia-nuevo.js';
import { TodayPanel } from './juegos/hoy.js';
import { GameMap } from './juegos/mapa.js';
import { keepOf, openPath, todayOf } from './juegos/pendiente.js';
import { nextFrom } from './juegos/sitios.js';

const INSIDE = [['draw', 'dibujo'], ['cards', 'cartas'], ['chess', 'ajedrez']];
/** La frase de cada mundo. La de Clásicos, según los juegos que tenga encendidos. */
function lineOf(id) {
  if (id !== 'classics') return worldOf(id).line;
  const list = INSIDE.filter(([mode]) => control.modeOn(mode)).map(([, name]) => name), text = [list.slice(0, -1).join(', '), list.at(-1)].filter(Boolean).join(' y ');
  return text ? text[0].toUpperCase() + text.slice(1) : 'Juegos de mesa';
}
/** Sin cambios no se toca: cada vez que se pone, da un saltito. */
const mark = (badge, n) => { if (badge.dataset.n !== String(n)) { badge.dataset.n = n; badge.set(n); } };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export default async function juegos(ctx) {
  const { session, store } = ctx;
  const css = Promise.all([homeworkCss(), useCss('/js/art/art.css'), useCss('/css/views/juegos.css')]);
  // recién entrado con la contraseña, los avisos (qué juegos hay, qué queda pendiente) aún no han llegado
  const asked = !noticesReady() || !store.get('route');        // lo que se sabe es de ahora mismo
  if (!noticesReady()) await session.refresh();
  const ids = () => availableGames().map((game) => game.id);
  // los dibujos no hacen esperar: si llegan enseguida se ve todo de una vez, y si no, van apareciendo
  const pictures = Promise.allSettled([...ids(), 'nave', 'ico-hoy'].map(warm));
  await css;
  if (!stillHere() || !session.me) return h('div');
  if (ids().length < 2) { ctx.navigate(openPath(ids()[0], session.me), { replace: true }); return h('div'); }
  await Promise.race([pictures, wait(150)]);
  if (!stillHere()) return h('div');
  installNavBadges();

  const me = session.me, notices = () => store.get('meta')?.notices ?? {}, menu = () => notices().gamesMenu ?? {};
  const voice = h('p.sr-only', { role: 'status' }), say = (text) => { voice.textContent = text; };

  /* ---------- entrar en un juego: la nave va, y mientras tanto se baja su pantalla ---------- */
  let leaving = false, lastTap = null;
  async function travel(id, path, enter) {
    if (leaving || mapa.busy) return;
    leaving = true; oneClick(lastTap);
    ctx.sfx.play('clickBig');
    if (path) router.preload(path);
    try { if (await mapa.fly(id) && !ctx.signal.aborted) await enter(); } finally { ctx.timeout(() => { leaving = false; mapa.rest(); }, 600); }
  }
  const go = (id) => { const path = openPath(id, session.me); return travel(id, path, () => ctx.navigate(path)); };

  /* ---------- «Seguir jugando» ---------- */
  let keep = null;
  const keepArt = h('span.mj-seguir__mundo', { aria: { hidden: 'true' } }), keepTitle = h('b'), keepText = h('span');
  const keepBtn = h('button.btn.btn--primary.mj-seguir', {
    type: 'button', dataset: { focusKey: 'juegos-seguir', autofocus: '' },
    'on:click': () => (keep.solo ? travel(keep.gameId, null, () => resumeGame(ctx, { from: '/inicio' })) : keep.to ? travel(keep.gameId, keep.to, () => ctx.navigate(keep.to)) : go(keep.gameId)),
  }, h('span.btn__face', keepArt, h('span.mj-seguir__texto', keepTitle, keepText), h('span.mj-seguir__play', { aria: { hidden: 'true' } }, icon('jugar', { size: null }))));
  function paintKeep() {
    const next = keepOf(notices(), { available: gameAvailable, modeOn: control.modeOn, last: lastGame(), told: hoy.tells(notices().soloGame) });
    if (next.gameId !== keep?.gameId) draw(keepArt, next.gameId);
    yaDicho(next.code ?? null);        // la banda «¡Tu partida sigue en marcha!» diría lo mismo encima de la tienda
    keep = next; keepTitle.textContent = next.title; keepText.textContent = next.text;
  }

  /* ---------- el mapa, los filtros y los favoritos ---------- */
  const mapa = GameMap({ onOpen: go, onStar: star, say });
  const list = () => {
    const { favorites = [], fresh = [] } = menu(), featured = me.isTeacher ? null : featuredNow(notices(), gameAvailable);
    return availableGames().map(({ id, name }) => ({ id, name, line: lineOf(id), fresh: fresh.includes(id), starred: favorites.includes(id), ribbon: featured?.gameId === id }));
  };
  const wanted = new Map(), saving = new Set();       // lo que ha marcado aquí: manda sobre un GET /api/me que saliera antes y llegue después
  /** Pone en los avisos lo que ha marcado. true si había algo que cambiar (y entonces ya se ha vuelto a pintar). */
  function keepStars() {
    const m = menu(), favs = m.favorites ?? [], late = [...wanted].filter(([id, on]) => favs.includes(id) !== on);
    if (!late.length) return false;
    store.patch('meta', { notices: { ...notices(), gamesMenu: { ...m, favorites: [...favs.filter((id) => wanted.get(id) !== false), ...late.filter(([, on]) => on).map(([id]) => id)] } } });
    return true;
  }
  async function star(id, on) {
    ctx.sfx.play(on ? 'pop' : 'click'); wanted.set(id, on); keepStars();
    if (on) mapa.hop(id);
    if (saving.has(id)) return;                       // dos toques seguidos: de uno en uno, para que mande el último
    saving.add(id);
    let sent = null;
    try { while (sent !== wanted.get(id)) await ctx.api.put('/games-menu/favorites', { gameId: id, on: sent = wanted.get(id) }); } catch (e) {
      wanted.set(id, !sent); keepStars(); wanted.delete(id);
      toast.error(e?.isNetwork ? 'Sin conexión no se ha podido guardar.' : ctx.api.messageOf(e), { id: 'favorito' });
    } finally { saving.delete(id); }
  }
  const chips = h('div.mj-filtros', { role: 'group', aria: { label: 'Enseñar solo algunos juegos' }, hidden: true });
  let picked = null, chipKey = '';
  function paintChips() {
    const tags = menuFilters(ids()), favs = (menu().favorites ?? []).filter((id) => ids().includes(id)), all = tags.length ? [{ id: 'favoritos', label: 'Favoritos' }, ...tags] : [];
    if (!all.some(({ id }) => id === picked)) picked = null;
    const key = all.map(({ id }) => id).join();
    if (key !== chipKey) {
      chipKey = key; chips.hidden = !all.length;
      chips.replaceChildren(...all.map(({ id, label }) => {
        const pic = h('span', { aria: { hidden: 'true' } }); draw(pic, `ico-${id}`);
        return h('button.mj-filtro', { type: 'button', dataset: { filtro: id, focusKey: `filtro-${id}` }, 'on:click': () => { ctx.sfx.play('click'); picked = picked === id ? null : id; paintChips(); if (picked === 'favoritos' && !(menu().favorites ?? []).length) toast('Toca la estrella de un juego para guardarlo aquí.', { type: 'info', id: 'favoritos' }); } }, pic, label);
      }));
    }
    for (const chip of chips.children) chip.setAttribute('aria-pressed', String(chip.dataset.filtro === picked));
    mapa.dim(!picked ? null : picked === 'favoritos' ? (id) => favs.includes(id) : (id) => menuGame(id)?.tags.includes(picked));
  }
  const passing = () => { const favs = menu().favorites ?? [], on = ids().filter((id) => !picked || (picked === 'favoritos' ? favs.includes(id) : menuGame(id)?.tags.includes(picked))); return on.length ? on : ids(); };
  const searchBtn = Button({ label: 'Buscar', icon: 'buscar', variant: 'info', size: 'sm', class: 'mj-boton', attrs: { 'data-focus-key': 'juegos-buscar' }, onClick: async () => {
    const { searchGame } = await import('./juegos/buscar.js'), id = await searchGame(list());
    if (id && !ctx.signal.aborted) go(id);
  } });
  const surpriseBtn = h('button.btn.mj-sorpresa', { type: 'button', dataset: { focusKey: 'juegos-sorpresa' }, 'on:click': async () => {
    if (leaving) return;
    ctx.sfx.play('pop');
    const id = await mapa.surprise(passing());
    if (id && !ctx.signal.aborted) { say(`Ha tocado ${list().find((g) => g.id === id)?.name}`); go(id); }
  } }, h('span.btn__face', h('span.mj-sorpresa__dibujo', { aria: { hidden: 'true' } }), h('span', '¡Sorpréndeme!')));
  draw(surpriseBtn.querySelector('.mj-sorpresa__dibujo'), 'ico-sorpresa');

  /* ---------- «Hoy» ---------- */
  const todayBadge = Badge({ count: 0 });
  const todayBtn = h('button.mj-comun__uno.mj-comun__hoy', { type: 'button', aria: { expanded: 'false' }, dataset: { focusKey: 'juegos-hoy' }, 'on:click': () => { ctx.sfx.play('click'); hoy.open(); } },
    h('span.mj-comun__dibujo', { aria: { hidden: 'true' } }, icon('calendario', { size: null }), todayBadge), h('b', 'Hoy'));
  let claiming = false;
  const hoy = TodayPanel(ctx, {
    onGame: go, onToggle: (open) => { todayBtn.setAttribute('aria-expanded', String(open)); if (!open) todayBtn.focus({ preventScroll: true }); },
    async onPrize() { if (claiming) return; claiming = true; try { await claimToday(ctx); } finally { claiming = false; if (!ctx.signal.aborted) refocus(); } },
  });

  /* ---------- lo de todos los juegos ---------- */
  function common(id, label, href, pic, short = null) {
    const badge = Badge({ count: 0 }), sub = h('span');
    return { badge, sub, el: h('a.mj-comun__uno', { href, dataset: { comun: id, focusKey: `comun-${id}` }, 'on:click': () => ctx.sfx.play('nav') }, h('span.mj-comun__dibujo', { aria: { hidden: 'true' } }, pic, badge), h('span.mj-comun__texto', h('b', short ? [h('span.mj-largo', label), h('span.mj-corto', short)] : label), sub)) };
  }
  const face = h('span.mj-cara'), coins = h('span');
  const who = common('perfil', me.username, '#/perfil', face, 'Perfil'), stuff = common('coleccion', 'Mi colección', '#/coleccion', icon('mochila', { size: null }), 'Colección'), shop = common('tienda', 'Tienda', '#/tienda', icon('tienda', { size: null })), mates = common('amigos', 'Amigos', '#/amigos', icon('amigos', { size: null }));
  shop.sub.append(h('i', { aria: { hidden: 'true' } }, icon('moneda', { size: null })), coins);
  const bar = h('nav.mj-comun', { aria: { label: 'De todos los juegos' } }, todayBtn, who.el, stuff.el, shop.el, mates.el, ClanLink('mapa', { onCleanup: ctx.onCleanup }));
  let worn = null;
  function paintCommon() {
    const u = session.me ?? me, n = notices(), chests = Number(n.chests) || 0, asks = Number(n.friendRequests) || 0;
    if (worn !== JSON.stringify(u.equipped)) { worn = JSON.stringify(u.equipped); face.replaceChildren(avatarEl(u.equipped?.avatar, { size: null })); }
    who.sub.textContent = `Nivel ${u.level}`; mark(who.badge, Number(n.achievements) || 0); who.el.setAttribute('aria-label', `Mi perfil. ${u.username}, nivel ${u.level}`);
    coins.textContent = fmtNumber(u.coins); mark(shop.badge, chests); shop.el.setAttribute('aria-label', `Tienda. Tienes ${fmtNumber(u.coins)} monedas${chests ? ` y ${chests === 1 ? 'un cofre' : `${chests} cofres`} por abrir` : ''}`);
    mark(mates.badge, asks); mates.el.setAttribute('aria-label', asks ? `Amigos. ${asks === 1 ? 'Una petición' : `${asks} peticiones`}` : 'Amigos');
    mark(todayBadge, hoy.count); todayBtn.setAttribute('aria-label', hoy.count ? `Hoy. ${hoy.count} ${hoy.count === 1 ? 'cosa' : 'cosas'} por hacer` : 'Hoy');
  }

  /* ---------- pintar ---------- */
  const el = h('section.juegos', { 'on:pointerdown': (ev) => { lastTap = ev; }, 'on:keydown': (ev) => { if (ev.key === 'Enter') { lastTap = null; if (ev.repeat) ev.preventDefault(); } }, 'on:focusin': (ev) => ev.target.closest('.mj-mapa.corre .mj-mundo')?.scrollIntoView({ block: 'nearest' }) });
  function paint() {
    if (ids().length < 2) return;
    hoy.paint(todayOf(notices(), { modeOn: control.modeOn, available: gameAvailable, isTeacher: me.isTeacher }));
    paintKeep();
    mapa.set(list(), { at: keep.gameId });
    searchBtn.hidden = !menuSearchOn(ids()); el.classList.toggle('con-lupa', !searchBtn.hidden);
    paintChips(); paintCommon();
  }
  el.append(
    h('header.mj-arriba',
      h('div.mj-marca', h('span.mj-logo', logoEl({ size: null, variant: 'horizontal' })), h('h1', h('small', `¡Hola, ${me.username}!`), '¿A qué jugamos hoy?')),
      keepBtn,
      h('div.mj-acciones', searchBtn,
        me.isTeacher ? null : Button({ label: 'Código', ariaLabel: 'Tengo un código', icon: 'llave', variant: 'secondary', size: 'sm', class: 'mj-boton juegos__code', onClick: () => ctx.navigate('/unirse'), attrs: { 'data-focus-key': 'juegos-codigo' } }),
        Button({ label: 'Ajustes', icon: 'ajustes', variant: 'secondary', size: 'sm', class: 'mj-boton juegos__settings', onClick: () => ctx.navigate('/ajustes'), attrs: { 'data-focus-key': 'juegos-ajustes', 'aria-label': 'Ajustes' } }))),
    h('div.mj-centro', h('div.mj-juegos', chips, mapa.el), hoy.el),
    h('footer.mj-abajo', bar, surpriseBtn), voice);
  paint();

  hoy.load().then(() => { if (!ctx.signal.aborted) paint(); });       // sin conexión se queda con lo que se sabía
  ctx.onCleanup(store.subscribe('meta', () => { if (!keepStars()) paint(); }));
  ctx.onCleanup(() => yaDicho(null));
  ctx.onCleanup(store.subscribe('me', () => { if (session.me) paintCommon(); }));
  // el profe apaga un juego con esta pantalla abierta: si solo queda uno, no hay nada que elegir
  onControl(ctx, () => {
    if (ids().length > 1) return paint();
    const off = GAMES.find((game) => game.mode && !control.modeOn(game.mode));
    if (off) toast(blockedText(off.id), { type: 'info', id: 'juego-apagado', duration: 6000 });
    return ctx.navigate(openPath(ids()[0], session.me), { replace: true });
  });

  /* ---------- teclado ---------- */
  function move(way) {
    const worlds = mapa.worlds(), view = mapa.el.getBoundingClientRect(), here = document.activeElement?.closest?.('.mj-mundo')?.querySelector('.mj-mundo__ir') ?? document.activeElement, from = here?.getBoundingClientRect?.();
    if (!from || !el.contains(here)) return keepBtn.focus();
    const to = (list) => { const i = nextFrom(from, list.map((n) => n.getBoundingClientRect()), way); if (i >= 0) list[i].focus(); return i >= 0; };
    if (worlds.includes(here) && to(worlds)) return;
    // desde fuera, solo los mundos que se ven: el mapa puede estar desplazado
    const inView = worlds.filter((n) => { const r = n.getBoundingClientRect(), y = r.top + r.height / 2; return y > view.top && y < view.bottom; });
    to([...(worlds.includes(here) ? [] : inView), ...el.querySelectorAll('.mj-arriba button, .mj-filtro, .mj-hoy a, .mj-hoy button, .mj-comun__uno, .mj-sorpresa')].filter((n) => n !== here && n.checkVisibility()));
  }
  const favorite = () => { const li = document.activeElement?.closest?.('.mj-mundo'); if (li) star(li.dataset.id, !(menu().favorites ?? []).includes(li.dataset.id)); };
  ctx.keys({ ArrowRight: () => move('right'), ArrowLeft: () => move('left'), ArrowDown: () => move('down'), ArrowUp: () => move('up'), f: favorite, Escape: () => { if (!hoy.close() && picked) { picked = null; paintChips(); } } });

  starfield.hold(true); ctx.onCleanup(() => starfield.hold(false));      // el cielo del mapa lo tapa entero
  ctx.onCleanup(mapa.destroy);
  // lo primero del día, antes de elegir: los días que ha venido y su premio. Al acabar (los premios no devuelven el foco), otra vez en el botón grande
  const refocus = () => { if (!ctx.signal.aborted && document.activeElement === document.body) keepBtn.focus({ preventScroll: true }); };
  return {
    el,
    onShow() {
      hoy.fit(); mapa.place();
      if (!asked) session.refresh().catch(() => {});       // al volver de jugar, lo que hay a medias ha cambiado
      greetNewDay(ctx).catch(() => {}).then(refocus);
    },
  };
}

/**
 * Quien hace doble clic, o deja Intro apretado, entra una vez: lo que venga detrás caería en la pantalla que se acaba de abrir. `tap`: dónde ha
 * tocado, o null si ha sido con el teclado.
 */
function oneClick(tap) {
  const until = performance.now() + 700;
  const click = (ev) => { if (tap && ev.detail && performance.now() < until && Math.hypot(ev.clientX - tap.clientX, ev.clientY - tap.clientY) < 24) stop(ev); };
  const key = (ev) => { if (ev.key === 'Enter' && ev.repeat) stop(ev); else done(); };
  const stop = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
  const done = () => { removeEventListener('click', click, true); for (const type of ['keydown', 'keyup']) removeEventListener(type, key, true); };
  addEventListener('click', click, true); for (const type of ['keydown', 'keyup']) addEventListener(type, key, true);
  if (tap) setTimeout(done, 700);
}

/** Mientras se esperaba a los avisos, quizá ya se iba a otra parte (`?volver=`, un código pendiente…). */
const stillHere = () => /^#\/juegos(\?|$)/.test(location.hash);
