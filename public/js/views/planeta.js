// TriviGalaxia — #/planeta/:id · FICHA DEL PLANETA Y CAMINO DE NIVELES (Campaña)
//
// Arte grande, tema, descripción y progreso; camino de 10 niveles (el 10 es el JEFE) con sus estrellas. Al elegir
// un nivel: mejor marca, qué hace falta para cada estrella, dificultad y «¡Jugar!» → startGame({ mode: 'adventure' }).
// Si el planeta no es tuyo: cómo conseguirlo, botón a la tienda y la «prueba del día».
// Datos: GET /api/adventure/:packId (+ GET /api/packs para la descripción, el desbloqueo y la prueba).
//
//   .pl
//     .pl__layout
//       .pl__main    Stage (héroe del planeta) · .pl-path (10 niveles)
//       .pl__side    Panel del nivel elegido (o «cómo conseguirlo»)

import { h, mount, useCss, fx, animate, fmtNumber } from '/js/core/dom.js';
import { Stage, Panel, Button, PlayButton, BackButton, Chip, Stars, StatTile, Skeleton, EmptyState, RestingState, confirmDialog, glyph, artIcon } from '/js/ui/index.js';
import { planetEl, bossEl, rocketEl, icon } from '/js/art/index.js';
import { startGame } from '/js/core/launch.js';
import { control, onControl } from '/js/core/control.js';
import { ADVENTURE } from '/shared/constants.js';
import { unlockInfo, UnlockBlock, DifficultyPicker, normDifficulty, difficultyInfo, errorState, softGet, shortName, pl } from '/js/views/modos/comun.js';

export default async function view(ctx) {
  await Promise.all([useCss('/css/views/modos-comun.css'), useCss('/css/views/planeta.css')]);
  const id = ctx.params.id;
  const from = `/planeta/${id}`;

  const layout = h('div.pl__layout');
  const el = h('section.view--wide.pl', layout);

  let planet = null, pack = null, trial = null, achievements = null;
  let selected = 1;
  let difficulty = control.effective(normDifficulty(ctx.session.me?.settings?.difficulty));
  let levelBtns = [];
  let sideSlot = null, panelSlot = null, launchSlot = null;

  const meta = () => ({ id: planet.packId, colors: planet.colors, style: planet.style });
  const volver = () => ctx.back('/aventura');

  /* ---------------------------------------------------------------- */
  /* héroe                                                              */
  /* ---------------------------------------------------------------- */
  function hero() {
    const p = planet;
    const stats = p.owned
      ? h('div.pl-hero__stats',
        StatTile({ icon: 'estrella', value: `${p.stars} / ${p.maxStars}`, label: 'Estrellas', tone: 'accent' }),
        StatTile({ icon: 'bandera', value: `${p.levelsCleared} / ${p.levelCount}`, label: 'Niveles superados', tone: 'ok' }),
        StatTile({ icon: 'corona', value: p.bossBeaten ? '¡Vencido!' : 'Te espera', label: 'El jefe', tone: p.bossBeaten ? 'accent' : 'info' }))
      : h('div.pl-hero__stats', Chip({ icon: 'candado', label: 'Aún no es tuyo' }), Chip({ icon: 'bandera', label: `${p.levelCount} niveles y un jefe` }));
    return Stage({
      class: 'pl-hero', tone: 'aurora', aria: { label: p.name },
      backdrop: [h('span.pl-hero__planet', { class: { 'pl-hero__planet--aro': ['mapas', 'relojes', 'monumentos', 'superheroes', 'magia', 'cine', 'videojuegos', 'musica', 'personajes', 'futbol', 'libros', 'fiesta'].includes(p.packId) } }, planetEl(meta(), { size: null, animated: p.owned && !p.off, locked: !p.owned && !p.off, face: p.owned && !p.off }))],
    },
    h('div.pl-hero__top', BackButton({ onClick: volver, label: 'Volver al mapa' }), Chip({ label: p.subject, variant: 'info' }), p.completed ? Chip({ icon: 'check', label: '¡Completado!', variant: 'ok' }) : null),
    h('h1.pl-hero__title', p.name),
    pack?.description ? h('p.pl-hero__desc', pack.description) : null,
    stats);
  }

  /* ---------------------------------------------------------------- */
  /* camino de niveles                                                  */
  /* ---------------------------------------------------------------- */
  function levelNode(l) {
    const p = planet;
    const actual = p.owned && p.nextLevel === l.level;
    const state = !l.unlocked ? 'locked' : l.cleared ? 'cleared' : 'open';
    const estado = !p.owned ? 'cerrado' : !l.unlocked ? 'cerrado: supera antes el anterior' : l.cleared ? `superado con ${l.stars} ${pl(l.stars, 'estrella', 'estrellas')}` : 'abierto';
    const face = l.boss
      ? h('span.pl-lvl__boss', bossEl(meta(), { size: null, mood: l.cleared ? 'vencido' : 'desafiante', animated: l.unlocked && !l.cleared }))
      : h('span.pl-lvl__num', state === 'locked' ? glyph('lock') : String(l.level));
    const b = h('button.pl-lvl', {
      type: 'button', class: [`is-${state}`, { 'pl-lvl--boss': l.boss, 'is-current': actual }], dataset: { level: String(l.level), focusKey: `pl-lvl-${l.level}` },
      aria: { pressed: 'false', label: `${l.boss ? 'Nivel 10, el jefe' : `Nivel ${l.level}`}: ${estado}` },
      'on:click': () => { ctx.sfx.play(l.unlocked ? 'select' : 'error'); if (!l.unlocked) fx.wiggle(b); select(l.level, { user: true }); },
    },
    actual ? h('span.pl-lvl__here', { aria: { hidden: 'true' } }, rocketEl({ size: null, animated: true })) : null,
    h('span.pl-lvl__disc', face),
    h('span.pl-lvl__stars', { aria: { hidden: 'true' } }, Stars({ value: l.stars, size: l.boss ? '1.25rem' : '1.05rem' })),
    l.boss ? h('span.pl-lvl__tag', { aria: { hidden: 'true' } }, 'Jefe') : null);
    return b;
  }

  function path() {
    levelBtns = planet.levels.map(levelNode);
    const box = h('div.pl-path', { role: 'group', aria: { label: 'Camino de niveles' }, class: { 'is-locked': !planet.owned } }, levelBtns);
    box.addEventListener('keydown', (ev) => {
      const i = levelBtns.indexOf(document.activeElement); if (i < 0) return;
      let k = null;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') k = Math.min(levelBtns.length - 1, i + 1);
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') k = Math.max(0, i - 1);
      else if (ev.key === 'Home') k = 0;
      else if (ev.key === 'End') k = levelBtns.length - 1;
      if (k == null) return;
      ev.preventDefault();
      levelBtns[k].focus(); if (k !== i) { ctx.sfx.play('select'); select(planet.levels[k].level, { user: true }); }
    });
    const pista = planet.off ? null : planet.owned
      ? h('p.pl-path__hint', artIcon('info'), h('span', planet.levels.some((l) => l.byTeacher) ? 'Por ser profe puedes entrar en cualquier nivel. Tus alumnos abren el siguiente al superar uno con 1 estrella o más.' : 'Supera un nivel con 1 estrella o más para abrir el siguiente. ¡Puedes repetirlos para mejorar!'))
      : h('p.pl-path__hint', artIcon('candado'), h('span', 'Este es el camino que te espera cuando el planeta sea tuyo.'));
    return Panel({ title: 'Camino de niveles', icon: 'bandera', pad: 'sm', class: 'pl-pathpanel' }, box, pista);
  }

  /* ---------------------------------------------------------------- */
  /* panel del nivel                                                    */
  /* ---------------------------------------------------------------- */
  function requirements(l) {
    const rows = l.boss
      ? [['Llega al final con alguna vida', 1], ['Termina con un solo fallo', 2], ['¡Ni un fallo!', 3]]
      : ADVENTURE.starThresholds.map((n, i) => [i === 2 && n === l.questions ? `¡Las ${n} preguntas bien!` : `${n} ${pl(n, 'acierto', 'aciertos')} de ${l.questions}`, i + 1]);
    return h('ul.pl-req', { aria: { label: 'Cómo ganar cada estrella' } }, rows.map(([text, n]) => h('li', { class: ['pl-req__row', { 'is-done': l.stars >= n }] },
      h('span.pl-req__stars', { role: 'img', aria: { label: `${n} ${pl(n, 'estrella', 'estrellas')}` } }, Stars({ value: n, size: '1.05rem' })),
      h('span.pl-req__text', text),
      l.stars >= n ? h('span.pl-req__check', { role: 'img', aria: { label: 'Conseguida' } }, icon('check', { size: null })) : null)));
  }

  function levelPanel(l) {
    const p = planet;
    const titulo = l.boss ? 'Nivel 10 · ¡El jefe!' : `Nivel ${l.level}`;
    const marca = l.attempts > 0 || l.cleared
      ? h('p.pl-best', h('b', 'Tu mejor marca: '), `${l.bestCorrect} de ${l.questions} aciertos · ${fmtNumber(l.bestScore)} puntos`)
      : h('p.pl-best', l.unlocked ? '¡Aún no lo has jugado! A ver qué tal se te da.' : 'Todavía está cerrado.');
    const datos = h('div.pl-facts', Chip({ icon: 'ayuda', label: `${l.questions} preguntas` }), l.lives ? Chip({ icon: 'corazon', label: `${l.lives} vidas` }) : null);
    const cabeza = h('div.pl-level__head',
      l.boss ? h('span.pl-level__boss', bossEl(meta(), { size: null, mood: l.cleared ? 'vencido' : 'desafiante', animated: true })) : null,
      h('div.pl-level__marks', Stars({ value: l.stars, arc: true }), h('div.pl-level__marktext', marca, datos)));
    let accion;
    if (l.unlocked) {
      const picker = DifficultyPicker({ value: difficulty, grade: ctx.session.me?.grade, mode: 'adventure', compact: true, onChange: (v) => { difficulty = v; sub(); } });
      const jugar = PlayButton({
        label: '¡Jugar!', sub: '', block: true, icon: rocketEl({ size: null, animated: true }), attrs: { 'data-autofocus': '' },
        onClick: async () => {
          const ok = await startGame(ctx, { mode: 'adventure', packId: p.packId, level: l.level, difficulty }, { from });
          if (!ok && !ctx.signal.aborted) load({ silent: true });
        },
      });
      const sub = () => jugar.setLabel(l.cleared ? '¡Otra vez!' : '¡Jugar!', `${l.boss ? 'El jefe' : `Nivel ${l.level}`} · ${difficultyInfo(difficulty, { grade: ctx.session.me?.grade }).title}`);
      sub();
      accion = [h('h4.pl-level__label', 'Dificultad'), picker];
      mount(launchSlot, jugar);
    } else {
      const ant = l.level - 1;
      accion = [h('div.pl-closed', h('span.pl-closed__icon', { aria: { hidden: 'true' } }, icon('candado', { size: null })),
        h('p', h('b', 'Este nivel aún está cerrado. '), `Supera el nivel ${ant} con al menos una estrella y se abrirá.`))];
      mount(launchSlot, Button({ label: `Ir al nivel ${p.nextLevel ?? ant}`, icon: 'jugar', variant: 'secondary', size: 'lg', block: true, onClick: () => { select(p.nextLevel ?? ant, { user: true, focus: true }); } }));
    }
    return Panel({ title: titulo, icon: l.boss ? 'corona' : 'bandera', pad: 'sm', class: ['pl-level', { 'pl-level--boss': l.boss }], aria: { live: 'polite' } },
      h('div.pl-level__cols', h('div.pl-level__info', cabeza, requirements(l)), h('div.pl-level__go', accion)));
  }

  function lockedPanel() {
    const p = planet;
    const info = unlockInfo(pack ?? { unlock: { type: 'free' } }, achievements);
    const puedeProbar = !!trial?.available;
    const usadaCon = trial && trial.available === false ? trial.usedPackId : null;
    const acciones = [];
    if (info.action) acciones.push(Button({ label: info.action.label, icon: info.action.icon, size: 'lg', block: true, href: info.action.href, attrs: { 'data-autofocus': '' } }));
    if (puedeProbar) {
      acciones.push(Button({
        label: 'Probar gratis hoy', icon: 'regalo', variant: 'success', block: true, shine: true,
        onClick: async () => {
          const si = await confirmDialog({ title: `¿Probar ${p.name}?`, message: 'Es tu prueba de hoy: una partida rápida con este planeta. Solo hay una al día y cuenta al empezar.', confirmLabel: '¡A probarlo!', cancelLabel: 'Ahora no', hero: planetEl(meta(), { size: 120, animated: true }) });
          if (!si) return;
          const ok = await startGame(ctx, { mode: 'classic', packIds: [p.packId], difficulty, trial: true }, { from });
          if (!ok && !ctx.signal.aborted) load({ silent: true });
        },
      }));
    }
    const nota = puedeProbar
      ? h('p.pl-trial', artIcon('regalo'), h('span', h('b', 'Prueba del día: '), 'juega hoy una partida rápida con este planeta, ¡gratis!'))
      : usadaCon
        ? h('p.pl-trial', artIcon('reloj'), h('span', usadaCon === p.packId ? 'Hoy ya has probado este planeta. ¡Mañana podrás probar otro!' : 'Ya has usado la prueba de hoy. ¡Mañana podrás probar otro planeta!'))
        : null;
    return Panel({ title: '¿Cómo se consigue?', icon: 'candado-abierto', pad: 'sm', class: 'pl-level pl-level--locked' },
      UnlockBlock(info), nota, h('div.pl-locked__actions', acciones),
      Button({ label: 'Volver al mapa', icon: 'aventura', variant: 'ghost', block: true, href: '#/aventura' }));
  }

  /** Es tuyo (o de un profe que lo mira), pero está apagado: se enseña lo conseguido y no se puede jugar. */
  function restingPanel() {
    return Panel({ title: 'Planeta descansando', icon: 'pausa', pad: 'sm', class: 'pl-level pl-level--off' },
      RestingState(ctx, { size: 140, title: `${shortName(planet.name)} está descansando`,
        text: 'Tu profe lo ha apagado por ahora. Cuando lo encienda, seguirás justo por donde ibas.',
        actions: Button({ label: 'Volver al mapa', icon: 'aventura', href: '#/aventura', attrs: { 'data-autofocus': '' } }) }));
  }

  function select(level, { user = false, focus = false } = {}) {
    selected = level;
    levelBtns.forEach((b, i) => { const on = planet.levels[i].level === level; b.classList.toggle('is-selected', on); b.setAttribute('aria-pressed', String(on)); });
    if (!planet.owned || planet.off) return;
    const l = planet.levels.find((x) => x.level === level);
    const panel = levelPanel(l);
    mount(panelSlot, panel);
    if (user) animate(panel, [{ opacity: .3, transform: 'translateY(8px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'out', fill: 'none' });
    if (focus) levelBtns[level - 1]?.focus();
  }

  /* ---------------------------------------------------------------- */
  /* carga                                                              */
  /* ---------------------------------------------------------------- */
  function skeleton() {
    mount(layout,
      h('div.pl__main', Skeleton({ variant: 'card', height: '15rem' }), Skeleton({ variant: 'card', height: '12rem' })),
      h('aside.pl__side', Skeleton({ variant: 'card', height: '26rem' })));
  }

  function paint({ keep = false } = {}) {
    ctx.setTitle(planet.name);
    el.dataset.owned = String(!!planet.owned);
    el.classList.toggle('pl--off', !!planet.off);
    panelSlot = h('div.pl__panel');
    launchSlot = h('div.pl__launch');
    sideSlot = h('aside.pl__side', { aria: { label: planet.owned ? 'Nivel elegido' : 'Cómo conseguir el planeta' } }, panelSlot, launchSlot);
    const heroEl = hero(), pathEl = path();
    mount(layout, h('div.pl__main', heroEl, pathEl), sideSlot);
    if (planet.off) mount(panelSlot, restingPanel());
    else if (planet.owned) {
      const def = planet.nextLevel ?? planet.levels.reduce((a, l) => (l.stars < a.stars ? l : a), planet.levels[0]).level;
      select(keep && planet.levels[selected - 1]?.unlocked ? selected : def);
    } else {
      mount(panelSlot, lockedPanel());
    }
    if (!keep) {
      fx.stagger([heroEl, pathEl, panelSlot, launchSlot], { step: 70 });
      fx.stagger(levelBtns, { step: 40, delay: 160 });
      el.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
    }
  }

  let loadN = 0;
  async function load({ silent = false } = {}) {
    const n = ++loadN;
    if (!control.modeOn('adventure')) {
      mount(layout, h('div.pl__full', RestingState(ctx, { title: 'La Campaña está descansando', text: 'Tu profe la ha apagado por ahora. Tus estrellas y tus niveles están a salvo.' })));
      return;
    }
    difficulty = control.effective(difficulty);
    if (!silent) skeleton();
    try {
      const [a, p] = await Promise.all([ctx.api.get(`/adventure/${encodeURIComponent(id)}`, { signal: ctx.signal }), softGet(ctx, '/packs')]);
      if (ctx.signal.aborted || n !== loadN) return;
      planet = a.planet;
      pack = p?.packs?.find((x) => x.id === planet.packId) ?? null;
      trial = p?.trial ?? null;
      if (!planet.owned && pack?.unlock?.type === 'achievement') achievements = (await softGet(ctx, '/achievements'))?.achievements ?? null;
      if (ctx.signal.aborted || n !== loadN) return;
      paint({ keep: silent });
    } catch (e) {
      if (e.name === 'AbortError' || ctx.signal.aborted || n !== loadN || silent) return;
      if (ctx.api.is(e, 'not_found') && !control.packOn(id)) {        // apagado y aún no es suyo: no está en el mapa por ahora
        mount(layout, h('div.pl__full', RestingState(ctx, { title: 'Este planeta está descansando', text: 'Tu profe lo ha apagado por ahora. ¡Hay más planetas por explorar!', actions: Button({ label: 'Ir al mapa', icon: 'aventura', href: '#/aventura', attrs: { 'data-autofocus': '' } }) })));
        return;
      }
      if (ctx.api.is(e, 'not_found')) {
        mount(layout, h('div.pl__full', EmptyState({ kind: 'resultados', title: 'Ese planeta no está en el mapa', text: 'Puede que el enlace esté mal escrito. Vuelve al mapa y elige otro.', action: Button({ label: 'Ir al mapa', icon: 'aventura', href: '#/aventura', attrs: { 'data-autofocus': '' } }) })));
        return;
      }
      mount(layout, h('div.pl__full', errorState(ctx, e, () => load(), { title: e.isNetwork ? 'No hay conexión con la galaxia' : 'No hemos podido aterrizar en el planeta' })));
    }
  }
  load();
  onControl(ctx, () => load({ silent: !!planet && layout.contains(sideSlot) }));

  const numKey = (n) => () => { if (planet?.owned && !planet.off && planet.levels[n - 1]) { ctx.sfx.play('select'); select(n, { user: true, focus: true }); } };
  ctx.keys({ Escape: volver, 1: numKey(1), 2: numKey(2), 3: numKey(3), 4: numKey(4), 5: numKey(5), 6: numKey(6), 7: numKey(7), 8: numKey(8), 9: numKey(9), 0: numKey(10) });

  return { el };
}
