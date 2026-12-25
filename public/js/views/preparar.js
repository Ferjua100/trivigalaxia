// TriviGalaxia — #/jugar/:mode · PREPARAR PARTIDA (classic, timeattack, survival, ladder)
//
// Elegir planetas (multiselección, recordando la última), ver los que faltan y cómo conseguirlos (con la
// «prueba del día»), elegir dificultad, ver comodines y reglas, y ¡Despegar! → startGame() de core/launch.js.
// Datos: GET /api/games/overview (preferencias, prueba, comodines, récords) + GET /api/packs.
//
//   .prep
// Si el profe apaga el modo, la pantalla lo cuenta y lleva a otra cosa; sus planetas apagados salen en gris, al final.
//
//     ScreenHeader (modo + récord)
//     .prep__layout
//       .prep__main    reglas · Panel «Elige tus planetas» (tuyos + «De tu profe» + por conseguir). ?paquete=custom:7 lo trae elegido
//       .prep__side    Panel «Dificultad» · Panel «Tus comodines» · .prep__launch (¡Despegar!)
//
// Escalera estelar (`ladder`, docs/ESCALERA.md §4.12): tres líneas de cómo se juega, la dificultad elegida es la de las 15 (con
// la Automática, «empieza en… y sube cada 5 preguntas»), sin reloj, premio de la cima, y en vez del
// inventario salen sus tres comodines, que son gratis.
// Un paquete de profe solo vale con 15 preguntas de cuatro respuestas (`ladderCount`): se avisa antes de despegar.

import { h, mount, useCss, fx, animate } from '/js/core/dom.js';
import { ScreenHeader, Panel, Button, PlayButton, Chip, Skeleton, EmptyState, RestingState, RestingTag, RESTING_PACK, openModal, confirmDialog, toast, artIcon } from '/js/ui/index.js';
import { planetEl, rocketEl, icon } from '/js/art/index.js';
import { startGame } from '/js/core/launch.js';
import { control, onControl, onPacksChanged } from '/js/core/control.js';
import { lifelineIcon } from '/js/art/escalera.js';
import { SOLO_MODES, LADDER, LADDER_LIFELINES } from '/shared/constants.js';
import { MODES, PREPARABLE_MODES, modeArt, recordLine, recordIcon, unlockInfo, UnlockBlock, DifficultyPicker, PowerupStrip, difficultyInfo, normDifficulty, errorState, softGet, shortName, pl, asPacks, topicWord } from '/js/views/modos/comun.js';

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
  const escalera = modeId === 'ladder';
  ctx.setTitle(mode.name);
  const from = `/jugar/${modeId}`;

  /* ---------- estado ---------- */
  let packs = [], ov = null, achievements = null;
  let deProfe = [];                // paquetes de los profes, con forma de planeta
  let pedido = ctx.query.paquete ?? null;      // el que se acaba de comprar o de tocar en la tienda: entra ya elegido
  const selected = new Set();
  let difficulty = control.effective(normDifficulty(ctx.session.me?.settings?.difficulty));
  const tiles = new Map();

  /* ---------- cabecera y reglas ---------- */
  const recordChip = h('div.prep__record');
  const header = ScreenHeader({ title: mode.name, icon: modeArt(modeId), back: '/jugar', subtitle: 'Prepara tu partida', actions: [recordChip] });
  const rules = h('div.prep-rules', { role: 'note', aria: { label: 'Reglas del modo' } },
    h('span.prep-rules__icon', { aria: { hidden: 'true' } }, icon('info', { size: null })),
    h('div.prep-rules__text', mode.rules.map((line) => h('p', line))));

  /* ---------- planetas ---------- */
  const count = Chip({ label: '' }); count.classList.add('prep__count'); count.setAttribute('role', 'status');
  const btnAll = Button({ label: 'Todos', size: 'sm', variant: 'ghost', sound: 'select', onClick: () => setAll(true) });
  const btnNone = Button({ label: 'Ninguno', size: 'sm', variant: 'ghost', sound: 'select', onClick: () => setAll(false) });
  const ownedGrid = h('div.prep-planets', { role: 'group', aria: { label: 'Tus planetas' } });
  const lockedHead = h('div.prep-locked__head');
  const lockedGrid = h('div.prep-planets.prep-planets--locked', { role: 'group', aria: { label: 'Planetas por conseguir' } });
  const lockedBox = h('div.prep-locked', lockedHead, lockedGrid);
  const customHead = h('div.prep-locked__head');
  const customGrid = h('div.prep-planets', { role: 'group', aria: { label: 'Paquetes de tu profe' } });
  const customNote = h('p.prep-custom__note', { role: 'status' });
  const customBox = h('div.prep-locked.prep-custom', customHead, customGrid, customNote);
  const planetsPanel = Panel({ title: 'Elige tus planetas', icon: 'planeta', pad: 'sm', class: 'prep-panel', actions: [count, btnAll, btnNone] }, ownedGrid, customBox, lockedBox);

  function syncCount(pop) {
    const n = selected.size;
    count.textContent = n ? `${n} ${pl(n, 'elegido', 'elegidos')}` : 'Ninguno elegido';
    count.classList.toggle('chip--accent', n > 0);
    if (pop) animate(count, [{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'spring', fill: 'none' });
    paintLaunch(); paintNote();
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

  // en la Escalera solo valen las de cuatro respuestas: de un paquete de profe se dice cuántas tiene de esas
  const usable = (p) => (escalera ? p.ladderCount ?? p.questionCount : p.questionCount);
  const subOf = (p) => (!p.custom ? p.subject : escalera ? `${usable(p)} de 4 respuestas` : `${p.questionCount} ${pl(p.questionCount, 'pregunta', 'preguntas')}`);
  function ownedTile(p) {
    const t = h('button.prep-planet', { type: 'button', aria: { pressed: 'false', label: `${p.name}. ${subOf(p)}` }, dataset: { id: p.id, focusKey: `prep-${p.id}` },
      'on:click': () => { setTile(p.id, !selected.has(p.id), { sound: true }); syncCount(true); } },
    h('span.prep-planet__art', planetEl(p, { size: null, animated: false })),
    h('span.prep-planet__name', shortName(p.name)),
    h('span.prep-planet__sub', subOf(p)),
    h('span.prep-planet__check', { aria: { hidden: 'true' } }, icon('check', { size: null })));
    return t;
  }
  /** Es tuyo, pero el profe lo ha apagado por ahora: en gris y sin poder elegirlo. */
  function restingTile(p) {
    return h('button.prep-planet.prep-planet--resting', { type: 'button', aria: { disabled: 'true', label: `${p.name}. ${subOf(p)}. ${RESTING_PACK}.` }, dataset: { id: p.id, focusKey: `prep-${p.id}` },
      'on:click': () => toast.info(`${p.name} está descansando: tu profe lo ha apagado por ahora.`, { id: 'apagado', icon: 'pausa' }) },
    h('span.prep-planet__art', planetEl(p, { size: null, animated: false })),
    h('span.prep-planet__name', shortName(p.name)),
    RestingTag());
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

  /** Paquetes de los profes: los que ya tiene se eligen como un planeta; si hay más en la tienda, se dice. */
  function paintCustom(tileOf) {
    const mios = deProfe.filter((p) => p.owned), enVenta = deProfe.filter((p) => !p.owned && !p.off);
    customBox.hidden = !mios.length && !enVenta.length;
    if (customBox.hidden) return;
    const n = enVenta.length;
    mount(customHead,
      h('h4.prep-locked__title', artIcon('mochila'), h('span', ctx.session.me?.isTeacher ? `Paquetes de profe · ${mios.length}` : `De tu profe${mios.length ? ` · ${mios.length}` : ''}`)),
      n ? h('span.prep-locked__trial', h('span', mios.length ? `Hay ${n} más en la tienda` : `Hay ${n} ${pl(n, 'paquete', 'paquetes')} de preguntas en la tienda`)) : null,
      n ? Button({ label: mios.length ? 'Ver más' : 'Verlos', icon: 'tienda', size: 'sm', variant: 'ghost', href: '#/tienda?seccion=profe', class: 'prep-custom__shop' }) : null);
    customGrid.hidden = !mios.length;
    customGrid.replaceChildren(...mios.filter((p) => !p.off).map(tileOf), ...mios.filter((p) => p.off).map(restingTile));
  }
  /** Una partida solo de paquetes no repite preguntas: si hay pocas, mejor saberlo antes. */
  function paintNote() {
    const elegidos = deProfe.filter((p) => selected.has(p.id));
    const total = elegidos.reduce((x, p) => x + usable(p), 0);
    const solo = elegidos.length > 0 && elegidos.length === selected.size;
    const text = !solo ? '' : escalera ? (total >= LADDER.minQuestions ? ''
      : `Para la Escalera estelar hacen falta ${LADDER.minQuestions} preguntas de cuatro respuestas, y aquí ${total ? `solo hay ${total}` : 'no hay ninguna'}. Añade un planeta.`)
      : modeId !== 'classic' ? `La partida termina cuando contestes ${total === 1 ? 'su pregunta' : `sus ${total} preguntas`}. Para jugar más rato, añade un planeta.`
      : total < SOLO_MODES.classic.questions ? `Esta partida tendrá ${total} preguntas. Si quieres más, añade un planeta.` : '';
    customNote.hidden = !text;
    customNote.replaceChildren(...(text ? [artIcon('info'), h('span', text)] : []));
  }

  function paintPlanets() {
    tiles.clear(); selected.clear();
    const owned = packs.filter((p) => p.owned && !p.off);
    const resting = packs.filter((p) => p.owned && p.off);
    const locked = packs.filter((p) => !p.owned && !p.off);
    const last = (ov?.preferences?.lastPacks ?? ctx.session.me?.settings?.lastPacks ?? []).filter((id) => owned.some((p) => p.id === id) || deProfe.some((p) => p.id === id && p.owned && !p.off));
    const tileOf = (p) => { const t = ownedTile(p); tiles.set(p.id, t); return t; };
    ownedGrid.replaceChildren(...owned.map(tileOf), ...resting.map(restingTile));
    paintCustom(tileOf);
    const quiere = pedido && deProfe.find((p) => p.id === pedido);
    if (quiere?.off) toast.info(`${quiere.name} está descansando: tu profe lo ha apagado por ahora.`, { id: 'apagado', icon: 'pausa' });
    const inicial = new Set(pedido && tiles.has(pedido) ? [pedido] : last.length ? last : owned.map((p) => p.id));      // sin elección anterior: solo planetas
    pedido = null;
    for (const id of tiles.keys()) setTile(id, inicial.has(id));
    ownedGrid.classList.toggle('prep-planets--many', owned.length + resting.length > 8);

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
  const puPanel = escalera
    ? Panel({ title: 'Comodines de la escalera', icon: 'rayo', pad: 'sm', class: 'prep-panel' }, puSlot)
    : Panel({ title: 'Tus comodines', icon: 'rayo', pad: 'sm', class: 'prep-panel', actions: Button({ label: 'Más', icon: 'tienda', size: 'sm', variant: 'ghost', href: '#/tienda', ariaLabel: 'Conseguir más comodines en la tienda' }) }, puSlot);
  /** Los tres comodines de la Escalera estelar: uno de cada por partida, gratis (los del inventario no se usan en este modo). */
  const lifelineStrip = () => h('div.jgc-pus.prep-aids',
    h('ul.prep-aids__list', { aria: { label: 'Comodines de la Escalera estelar' } }, LADDER.lifelines.map((id) => h('li.prep-aid',
      h('span.prep-aid__icon', { aria: { hidden: 'true' } }, lifelineIcon(id, { size: null })),
      h('span.prep-aid__text', h('b', LADDER_LIFELINES[id].name), h('span', LADDER_LIFELINES[id].desc))))),
    h('p.jgc-pus__note', 'Uno de cada en cada partida. Son gratis: aquí no se gastan tus comodines.'));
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
    launch.setLabel('¡Despegar!', n ? `${n} ${topicWord([...selected])} · ${d.title}` : 'Elige al menos un planeta');
    launch.classList.toggle('is-waiting', !n);
  }
  async function despegar() {
    if (!ov) return;
    if (!selected.size) { setError('Elige al menos un planeta para despegar.'); ownedGrid.querySelector('button')?.focus(); return; }
    setError(null);
    const packIds = [...packs, ...deProfe].filter((p) => selected.has(p.id)).map((p) => p.id);
    const ok = await startGame(ctx, { mode: modeId, packIds, difficulty }, { from });
    if (!ok && !ctx.signal.aborted) load({ silent: true });
  }

  function paintSide() {
    const picker = DifficultyPicker({ value: difficulty, grade: ctx.session.me?.grade, mode: modeId, onChange: (v) => { difficulty = v; paintLaunch(); } });
    diffSlot.replaceChildren(picker);
    puSlot.replaceChildren(escalera ? lifelineStrip() : PowerupStrip(ov?.powerups ?? ctx.session.me?.powerups ?? {}));
    const line = recordLine(modeId, ov?.records?.modes?.[modeId]);
    recordChip.replaceChildren(Chip({ icon: line ? recordIcon(modeId, ov?.records?.modes?.[modeId]) : 'estrella', label: line ?? 'Aún sin récord' }));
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
    if (!control.modeOn(modeId)) {
      recordChip.replaceChildren();
      layout.replaceChildren(RestingState(ctx, { class: 'prep__off', title: `${modeId === 'timeattack' ? 'El' : 'La'} ${mode.name} está descansando` }));
      return;
    }
    if (!silent) skeleton();
    try {
      const [o, p, a] = await Promise.all([
        ctx.api.get('/games/overview', { signal: ctx.signal }),
        ctx.api.get('/packs', { signal: ctx.signal }),
        softGet(ctx, '/achievements'),
      ]);
      if (ctx.signal.aborted || n !== loadN) return;
      const keep = silent ? new Set(selected) : null;
      ov = o; packs = p.packs ?? []; deProfe = asPacks(p.teacherPacks); achievements = a?.achievements ?? null;
      difficulty = control.effective(silent ? difficulty : normDifficulty(ov.preferences?.difficulty ?? difficulty));
      paintPlanets();
      if (keep && [...keep].some((id) => tiles.has(id))) { for (const id of tiles.keys()) setTile(id, keep.has(id)); syncCount(false); }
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
  onControl(ctx, () => load({ silent: layout.contains(main) }));
  onPacksChanged(ctx, async () => {
    if (!layout.contains(main)) return;
    const r = await softGet(ctx, '/packs');
    if (r && !ctx.signal.aborted && JSON.stringify(asPacks(r.teacherPacks)) !== JSON.stringify(deProfe)) load({ silent: true });
  });

  const el = h('section.view--wide.prep', header, layout);
  ctx.keys({ Escape: () => ctx.back('/jugar') });
  return { el };
}
