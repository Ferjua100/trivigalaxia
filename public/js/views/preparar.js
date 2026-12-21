// TriviGalaxia — #/jugar/:mode · PREPARAR PARTIDA (classic, timeattack, survival)
//
// Elegir planetas (multiselección, recordando la última), ver los que faltan y cómo conseguirlos (con la
// «prueba del día»), elegir dificultad, ver comodines y reglas, y ¡Despegar! → startGame() de core/launch.js.
// Datos: GET /api/games/overview (preferencias, prueba, comodines, récords) + GET /api/packs.
//
//   .prep
//     ScreenHeader (modo + récord)
//     .prep__layout
//       .prep__main    reglas · Panel «Elige tus planetas» (tuyos + por conseguir)
//       .prep__side    Panel «Dificultad» · Panel «Tus comodines» · .prep__launch (¡Despegar!)

import { h, mount, useCss, fx, animate } from '/js/core/dom.js';
import { ScreenHeader, Panel, Button, PlayButton, Chip, Skeleton, EmptyState, openModal, confirmDialog, artIcon } from '/js/ui/index.js';
import { planetEl, rocketEl, icon } from '/js/art/index.js';
import { startGame } from '/js/core/launch.js';
import { MODES, PREPARABLE_MODES, modeArt, recordLine, unlockInfo, UnlockBlock, DifficultyPicker, PowerupStrip, difficultyInfo, normDifficulty, errorState, softGet, shortName, pl } from '/js/views/modos/comun.js';

const OTROS = { adventure: '/aventura', daily: '/reto-diario', review: '/repaso' };

export default async function view(ctx) {
  await Promise.all([useCss('/css/views/modos-comun.css'), useCss('/css/views/preparar.css')]);
  const modeId = ctx.params.mode;

  // Modos que tienen su propia pantalla, o que no existen
  if (OTROS[modeId]) { queueMicrotask(() => ctx.navigate(OTROS[modeId], { replace: true })); return h('section'); }
  if (!PREPARABLE_MODES.includes(modeId)) {
    return h('section.view--center', EmptyState({ kind: 'resultados', title: 'Ese modo de juego no existe', text: 'Vuelve a la lista de modos y elige otro.', action: Button({ label: 'Ver los modos', icon: 'jugar', href: '#/jugar', attrs: { 'data-autofocus': '' } }) }));
  }
  const mode = MODES[modeId];
  ctx.setTitle(mode.name);
  const from = `/jugar/${modeId}`;

  /* ---------- estado ---------- */
  let packs = [], ov = null, achievements = null;
  const selected = new Set();
  let difficulty = normDifficulty(ctx.session.me?.settings?.difficulty);
  const tiles = new Map();

  /* ---------- cabecera y reglas ---------- */
  const recordChip = h('div.prep__record');
  const header = ScreenHeader({ title: mode.name, icon: modeArt(modeId), back: '/jugar', subtitle: 'Prepara tu partida', actions: [recordChip] });
  const rules = h('div.prep-rules', { role: 'note', aria: { label: 'Reglas del modo' } },
    h('span.prep-rules__icon', { aria: { hidden: 'true' } }, icon('info', { size: null })),
    h('div.prep-rules__text', h('p', mode.rules[0]), h('p', mode.rules[1])));

  /* ---------- planetas ---------- */
  const count = Chip({ label: '' }); count.classList.add('prep__count'); count.setAttribute('role', 'status');
  const btnAll = Button({ label: 'Todos', size: 'sm', variant: 'ghost', sound: 'select', onClick: () => setAll(true) });
  const btnNone = Button({ label: 'Ninguno', size: 'sm', variant: 'ghost', sound: 'select', onClick: () => setAll(false) });
  const ownedGrid = h('div.prep-planets', { role: 'group', aria: { label: 'Tus planetas' } });
  const lockedHead = h('div.prep-locked__head');
  const lockedGrid = h('div.prep-planets.prep-planets--locked', { role: 'group', aria: { label: 'Planetas por conseguir' } });
  const lockedBox = h('div.prep-locked', lockedHead, lockedGrid);
  const planetsPanel = Panel({ title: 'Elige tus planetas', icon: 'planeta', pad: 'sm', class: 'prep-panel', actions: [count, btnAll, btnNone] }, ownedGrid, lockedBox);

  function syncCount(pop) {
    const n = selected.size;
    count.textContent = n ? `${n} ${pl(n, 'elegido', 'elegidos')}` : 'Ninguno elegido';
    count.classList.toggle('chip--accent', n > 0);
    if (pop) animate(count, [{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'spring', fill: 'none' });
    paintLaunch();
    if (n) setError(null);
  }
  function setTile(id, on, { sound = false } = {}) {
    const t = tiles.get(id); if (!t) return;
    if (on) selected.add(id); else selected.delete(id);
    t.classList.toggle('is-selected', on);
    t.setAttribute('aria-pressed', String(on));
    if (sound) { ctx.sfx.play(on ? 'select' : 'toggleOff'); fx.bump(t.querySelector('.prep-planet__art')); }
  }
  function setAll(on) {
    for (const id of tiles.keys()) setTile(id, on);
    syncCount(true);
  }

  function ownedTile(p) {
    const t = h('button.prep-planet', { type: 'button', aria: { pressed: 'false', label: `${p.name}. ${p.subject}` }, dataset: { id: p.id, focusKey: `prep-${p.id}` },
      'on:click': () => { setTile(p.id, !selected.has(p.id), { sound: true }); syncCount(true); } },
    h('span.prep-planet__art', planetEl(p, { size: null, animated: false })),
    h('span.prep-planet__name', shortName(p.name)),
    h('span.prep-planet__sub', p.subject),
    h('span.prep-planet__check', { aria: { hidden: 'true' } }, icon('check', { size: null })));
    return t;
  }
  function lockedTile(p) {
    const info = unlockInfo(p, achievements);
    const corto = info.type === 'achievement' ? 'Un logro' : info.short.replace(' monedas', '').replace(' gemas', '').replace(' estrellas', '').replace(' días seguidos', ' días');
    return h('button.prep-planet.prep-planet--locked', { type: 'button', aria: { label: `${p.name}, ${p.subject}. Aún no es tuyo: ${info.short}. Toca para ver cómo conseguirlo.` }, dataset: { id: p.id },
      'on:click': () => { ctx.sfx.play('click'); openLocked(p); } },
    h('span.prep-planet__art', planetEl(p, { size: null, animated: false, locked: true })),
    h('span.prep-planet__name', shortName(p.name)),
    h('span.prep-planet__how', artIcon(info.icon), h('span', corto)));
  }

  function openLocked(p) {
    const info = unlockInfo(p, achievements);
    const trial = ov?.trial ?? {};
    const puedeProbar = modeId === 'classic' && trial.available;
    let m;
    const acciones = [];
    if (puedeProbar) {
      acciones.push(Button({
        label: 'Probar gratis hoy', icon: 'regalo', variant: 'success', shine: true,
        onClick: async () => {
          m.close('trial');
          const si = await confirmDialog({ title: `¿Probar ${p.name}?`, message: 'Es tu prueba de hoy: una partida rápida con este planeta. Solo hay una al día y cuenta al empezar.', confirmLabel: '¡A probarlo!', cancelLabel: 'Ahora no', hero: planetEl(p, { size: 120, animated: true }) });
          if (!si) return;
          const ok = await startGame(ctx, { mode: 'classic', packIds: [p.id], difficulty, trial: true }, { from });
          if (!ok) load({ silent: true });
        },
      }));
    }
    if (info.action) acciones.push(Button({ label: info.action.label, icon: info.action.icon, variant: puedeProbar ? 'secondary' : 'primary', href: info.action.href, onClick: () => m.close() }));
    acciones.push(Button({ label: 'Ver el planeta', icon: 'planeta', variant: 'ghost', href: `#/planeta/${encodeURIComponent(p.id)}`, onClick: () => m.close() }));
    const usada = modeId === 'classic' && trial.available === false;
    const usadaCon = usada ? packs.find((x) => x.id === trial.usedPackId) : null;
    m = openModal({
      title: p.name, size: 'sm', class: 'prep-modal',
      hero: planetEl(p, { size: 132, animated: false, locked: true }),
      content: [
        h('div.prep-modal__chips', Chip({ label: p.subject, variant: 'info' }), Chip({ icon: 'candado', label: 'Aún no es tuyo' })),
        h('p', p.description),
        UnlockBlock(info),
        puedeProbar ? h('p.prep-modal__trial', artIcon('regalo'), h('span', h('b', 'Prueba del día: '), 'hoy puedes jugar una partida rápida con él sin tenerlo.')) : null,
        usada ? h('p.prep-modal__trial', artIcon('reloj'), h('span', `Ya has usado la prueba de hoy${usadaCon ? ` con ${usadaCon.name}` : ''}. ¡Mañana podrás probar otro!`)) : null,
        modeId !== 'classic' ? h('p.prep-modal__trial', artIcon('regalo'), h('span', 'La prueba del día es solo para la Partida rápida.')) : null,
      ],
      actions: acciones,
    });
  }

  function paintPlanets() {
    tiles.clear(); selected.clear();
    const owned = packs.filter((p) => p.owned);
    const locked = packs.filter((p) => !p.owned);
    const last = (ov?.preferences?.lastPacks ?? ctx.session.me?.settings?.lastPacks ?? []).filter((id) => owned.some((p) => p.id === id));
    const inicial = new Set(last.length ? last : owned.map((p) => p.id));
    ownedGrid.replaceChildren(...owned.map((p) => { const t = ownedTile(p); tiles.set(p.id, t); return t; }));
    for (const p of owned) setTile(p.id, inicial.has(p.id));
    ownedGrid.classList.toggle('prep-planets--many', owned.length > 8);

    lockedBox.hidden = !locked.length;
    if (locked.length) {
      const trial = ov?.trial ?? {};
      let nota = null;
      if (modeId === 'classic' && trial.available) nota = h('span.prep-locked__trial.is-on', artIcon('regalo'), h('span', h('b', 'Prueba del día: '), 'toca uno y juégalo gratis hoy'));
      else if (modeId === 'classic' && trial.available === false) nota = h('span.prep-locked__trial', artIcon('reloj'), h('span', 'Prueba de hoy usada. ¡Mañana otra!'));
      mount(lockedHead,
        h('h4.prep-locked__title', artIcon('candado'), h('span', `Por conseguir · ${locked.length}`)),
        nota,
        Button({ label: 'Tienda', icon: 'tienda', size: 'sm', variant: 'ghost', href: '#/tienda', class: 'prep-locked__shop' }));
      lockedGrid.replaceChildren(...locked.map(lockedTile));
    }
    syncCount(false);
  }

  /* ---------- lateral: dificultad, comodines, despegue ---------- */
  const diffSlot = h('div');
  const diffPanel = Panel({ title: 'Dificultad', icon: 'cerebro', pad: 'sm', class: 'prep-panel' }, diffSlot);
  const puSlot = h('div');
  const puPanel = Panel({ title: 'Tus comodines', icon: 'rayo', pad: 'sm', class: 'prep-panel', actions: Button({ label: 'Más', icon: 'tienda', size: 'sm', variant: 'ghost', href: '#/tienda', ariaLabel: 'Conseguir más comodines en la tienda' }) }, puSlot);
  const errorLine = h('p.prep__error', { role: 'alert' }); errorLine.hidden = true;
  const launch = PlayButton({ label: '¡Despegar!', sub: '', icon: rocketEl({ size: null, animated: true }), block: true, attrs: { 'data-autofocus': '' }, onClick: despegar });
  // hucha de monedas por partidas llena (GET /api/games/overview → coinsLeftToday): mejor saberlo antes de jugar
  const capLine = h('p.prep__note', { role: 'status' }); capLine.hidden = true;
  const launchBox = h('div.prep__launch', errorLine, launch);

  function setError(msg) {
    errorLine.hidden = !msg; errorLine.replaceChildren(...(msg ? [artIcon('info'), h('span', msg)] : []));
    if (msg) { ctx.sfx.play('error'); fx.wiggle(planetsPanel); }
  }
  function paintLaunch() {
    const full = (ov?.coinsLeftToday ?? 1) <= 0;
    capLine.hidden = !full;
    capLine.replaceChildren(...(full ? [artIcon('moneda'), h('span', 'Hoy ya has llenado la hucha de monedas de las partidas. Puedes seguir jugando y ganando experiencia; ¡mañana, más monedas!')] : []));
    const n = selected.size;
    const d = difficultyInfo(difficulty, { grade: ctx.session.me?.grade, mode: modeId });
    launch.setLabel('¡Despegar!', n ? `${n} ${pl(n, 'planeta', 'planetas')} · ${d.title}` : 'Elige al menos un planeta');
    launch.classList.toggle('is-waiting', !n);
  }
  async function despegar() {
    if (!ov) return;
    if (!selected.size) { setError('Elige al menos un planeta para despegar.'); ownedGrid.querySelector('button')?.focus(); return; }
    setError(null);
    const packIds = packs.filter((p) => selected.has(p.id)).map((p) => p.id);
    const ok = await startGame(ctx, { mode: modeId, packIds, difficulty }, { from });
    if (!ok && !ctx.signal.aborted) load({ silent: true });
  }

  function paintSide() {
    const picker = DifficultyPicker({ value: difficulty, grade: ctx.session.me?.grade, mode: modeId, onChange: (v) => { difficulty = v; paintLaunch(); } });
    diffSlot.replaceChildren(picker);
    puSlot.replaceChildren(PowerupStrip(ov?.powerups ?? ctx.session.me?.powerups ?? {}));
    const line = recordLine(modeId, ov?.records?.modes?.[modeId]);
    recordChip.replaceChildren(Chip({ icon: line ? 'trofeo' : 'estrella', label: line ?? 'Aún sin récord' }));
  }

  /* ---------- carga ---------- */
  const layout = h('div.prep__layout');
  const main = h('div.prep__main', rules, capLine, planetsPanel);
  const side = h('aside.prep__side', { aria: { label: 'Dificultad, comodines y despegue' } }, diffPanel, puPanel, launchBox);

  function skeleton() {
    layout.replaceChildren(
      h('div.prep__main', Skeleton({ variant: 'card', height: '3.4rem' }), Panel({ title: 'Elige tus planetas', icon: 'planeta', pad: 'sm', class: 'prep-panel', aria: { busy: 'true' } },
        h('div.prep-planets', Array.from({ length: 6 }, () => Skeleton({ variant: 'card', height: '7.6rem' }))))),
      h('aside.prep__side', Skeleton({ variant: 'card', height: '13rem' }), Skeleton({ variant: 'card', height: '8rem' }), Skeleton({ variant: 'card', height: '5.4rem' })));
  }

  let loadN = 0;
  async function load({ silent = false } = {}) {
    const n = ++loadN;
    if (!silent) skeleton();
    try {
      const [o, p, a] = await Promise.all([
        ctx.api.get('/games/overview', { signal: ctx.signal }),
        ctx.api.get('/packs', { signal: ctx.signal }),
        softGet(ctx, '/achievements'),
      ]);
      if (ctx.signal.aborted || n !== loadN) return;
      const keep = silent ? new Set(selected) : null;
      ov = o; packs = p.packs ?? []; achievements = a?.achievements ?? null;
      if (!silent) difficulty = normDifficulty(ov.preferences?.difficulty ?? difficulty);
      paintPlanets();
      if (keep) { for (const id of tiles.keys()) setTile(id, keep.has(id)); syncCount(false); }
      paintSide();
      paintLaunch();
      if (!layout.contains(main)) {
        layout.replaceChildren(main, side);
        fx.stagger([rules, planetsPanel, diffPanel, puPanel, launchBox], { step: 60 });
        launch.focus({ preventScroll: true });
      }
    } catch (e) {
      if (e.name === 'AbortError' || ctx.signal.aborted || n !== loadN) return;
      if (silent) return;
      layout.replaceChildren(errorState(ctx, e, () => load(), { title: e.isNetwork ? 'No hay conexión con la galaxia' : 'No hemos podido preparar la partida' }));
    }
  }
  load();

  const el = h('section.view--wide.prep', header, layout);
  ctx.keys({ Escape: () => ctx.back('/jugar') });
  return { el };
}
