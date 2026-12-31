// TriviGalaxia · «El Gran Viaje» · LA PARTIDA: el tablero, los pasaportes, la tarjeta de turno, la pregunta encima y los minijuegos.
//   GameScreen(env, { fresh }) → { el, update(snap), finish(snap), hold(), onEmote(m), back(), destroy() }     fresh: se acaba de elegir el mapa
//
// CÓMO VA EL TIEMPO. El servidor calcula y manda todo lo que ha pasado de una vez (game.events); aquí se pone en cola:
//   · una instantánea con la misma `seq` que la última pintada no anima nada: solo pone al día lo que cambia (quién está, quién ha contestado con la ballena);
//   · con una `seq` mayor: se cierra lo de la fase de antes, se reproducen los sucesos (sucesos.js) y se abre lo de la nueva;
//   · si llega otra mientras se anima, se corta y se va a la última. Al entrar, al volver y con la pestaña escondida, todo en su sitio y sin animar.
//
// `v` es lo que comparten las piezas: { ctx, app, stage, index (yo), mapa, packs, plan, words, pawns, board, cam, surprise, passes, keys, turnCard,
//   spec(), icon(), iconOf(), nameOf(), shortOf(), packOf(), hasAll(), names(), say(), banner(), tip(), learn(), follow(), frame(), whole(), setGoals()… }
import { h, mount, reducedMotion, useCss, wait } from '/js/core/dom.js';
import { Button, toast, closePicture } from '/js/ui/index.js';
import { icon as uiIcon, createGuide, guideEl } from '/js/art/index.js';
import {
  WORM_NAMES, avatarUse, boardBanner, boardCamera, boardEl, boardLayout, boardSpec, cellIconEl, cellName, dataOf, hasAllEmblems, loadMap, mapWords, modalLayer, optionStats, passportEl, releaseSheet, shortName, tripPacks,
} from '/js/art/tablero.js';
import { mountSurprise } from '/js/art/tablero/sorpresas/index.js';
import { ws } from '/js/core/ws.js';
import { MINIS } from '/shared/tablero/online.js';
import { UPDATING, backText } from '/js/views/sala/comun.js';
import { EmoteBar, listOf, styled } from './comun.js';
import { createPlayer } from './sucesos.js';
import { TurnCard } from './turno.js';
import { QuestionPanel } from './pregunta.js';
import { goalsFrom, sayNumbers } from './aviso.js';
import { WhalePanel } from './ballena.js';
import { Rhythm } from './ritmo.js';

const ASK = new Set(['pregunta', 'solucion', 'ballena-pregunta', 'ballena-segunda']);
/** Lo que se explica la primera vez que pasa en la partida, y solo entonces (REGLAS §2). */
const TIPS = {
  justo: 'A una estación se llega con el número justo. ¡El mapa te dice cuál te hace falta!',
  parar: 'Pasas por una estación que te falta. ¡Puedes parar y jugarte su emblema!',
  estrellita: '¡Una estrellita! Con tres te llevas un truco para el dado. Fallar no apaga ninguna.',
  estacion: '¡Una estación! Si aciertas, te llevas su emblema. Tienes dos preguntas.',
  segunda: 'Hay otra pregunta del mismo planeta. Fallar nunca quita nada.',
  cometa: 'Los cometas dan otra tirada.',
  remolino: 'Los remolinos te llevan hasta su pareja. ¡Un atajo!',
  lumi: 'En la casilla de Lumi eliges tú el planeta.',
  puerta: '¡Ya tienes todos los emblemas! La puerta dorada se abre: ve a la Gran Estrella.',
  estrella: 'Quien acierte aquí gana. ¡Pero la ronda se termina, y aún pueden llegar más!',
  ballena: '¡Viene la ballena! Si aciertas, te lleva a la estación que elijas.',
  orbita: 'Al acabar la ronda, la órbita gira y te lleva. Si pasas por tu estación, te bajas.',
  objeto: 'Tienes un truco para el dado. Úsalo en tu turno, cuando quieras.',
  reloj: 'Ya no queda tiempo: se acaba esta ronda y gana quien más emblemas tenga.',
};
/** Cuántos han jugado ya esta ronda, para los billetes del tren: quien está en su turno cuenta desde que se ha movido. */
const playedOf = ({ turn, phase }) => (turn === null ? 0 : turn + (['turno', 'numero', 'destino'].includes(phase) ? 0 : 1));
const still = (base) => ({ spec: () => base, update() {}, preview: () => null, play: () => Promise.resolve(), tell: () => '', finish() {}, pause() {}, destroy() {} });

export function GameScreen(env, { fresh = false } = {}) {
  const { ctx, br } = env, life = new AbortController(), on = { signal: life.signal };
  const mqPhone = matchMedia('(max-width: 640px)'), mqLow = matchMedia('(min-width: 641px) and (max-height: 520px)');
  const first = br.snapshot, g0 = first.game;
  let dead = false, built = false, latest = first, painted = null, running = false, behind = 0, rebuild = false, wasZoomed = null, goals = [], mini = null, miniHost = null, miniLoading = null, miniAgain = 0;

  const nameOf = (id) => br.room?.players.find((p) => p.id === id) ?? first.room.players.find((p) => p.id === id) ?? {};
  /** Lo que guarda cada uno. Sin minijuegos no hay objetos, y su hueco no sale en el pasaporte. */
  const itemOf = (p) => (first.room.config?.minis === false ? undefined : p.item), hitsOf = (p) => (first.room.config?.minis === false ? undefined : (p.hits ?? 0));
  const pawns = g0.players.map((p, i) => styled({ ...nameOf(p.id), ...p, item: itemOf(p), hits: hitsOf(p), emblems: [...p.emblems], connected: true }, i));

  /* ---------- armazón ---------- */
  const el = h('div.via-juego', h('p.via-cargando', { role: 'status' }, 'Preparando el tablero…'));
  const map = h('div.tb__map'), edges = h('div.tb-edges'), stage = h('div.tb__stage', map, edges), layer = h('div.via-capa');
  const round = h('b'), notice = h('span.via-ronda__aviso'), timeText = h('span.via-ronda__reloj', { role: 'timer', hidden: true }), live = h('p.tb-sr', { role: 'status' });
  const exitBtn = h('button.via-volver', { type: 'button', aria: { label: 'Salir de la partida' }, dataset: { act: 'salir' }, 'on:click': () => { ctx.sfx.play('back'); env.exit(); } }, uiIcon('atras', { size: 26 }));
  const zoomTxt = h('span.tb-tool__txt', 'Acercar'), meAv = h('span.tb-tool__av', { aria: { hidden: 'true' } });
  const zoomBtn = h('button.tb-tool.tb-tool--zoom', { type: 'button', aria: { label: 'Acercar el mapa', pressed: 'false' }, 'on:click': () => { v.cam?.toggle(); v.frame(goals.length ? goals : undefined); } }, h('span.tb-tool__ico.tb-tool__ico--zoom', { aria: { hidden: 'true' } }), zoomTxt);
  const meBtn = h('button.tb-tool.tb-tool--me', { type: 'button', aria: { label: 'Volver a la ficha que juega' }, 'on:click': () => v.frame(goals.length ? goals : undefined) }, meAv);
  const helpBtn = h('button.tb-tool.tb-tool--help', { type: 'button', aria: { label: '¿Qué es cada casilla?' }, 'on:click': () => openHelp() }, h('span.tb-tool__ico', { aria: { hidden: 'true' } }, '?'), h('span.tb-tool__txt', 'Ayuda'));
  const emotes = EmoteBar(env, { anchor: (id) => v.passes[pawns.findIndex((p) => p.id === id)]?.querySelector('.tb-pass__av') ?? null, quiet: () => Boolean(br.you?.question?.q?.sound), avoid: () => `.tb__stage, .via-q .qcard, .tb-turn, .via-ronda${mqPhone.matches || mqLow.matches ? '' : ', .tb-pass'}`, soft: '.tb-pass' });
  const head = h('header.tb-head.via-cabecera', exitBtn, h('div.via-ronda', round, timeText, notice), h('div.tb-head__tools', meBtn, zoomBtn, helpBtn, emotes.el));
  const passBox = h('section.tb-passes', { aria: { label: 'Pasaportes' }, class: { 'tb-passes--many': pawns.length > 4 } });
  const away = h('div.via-descansa', { role: 'status', hidden: true }, h('b', 'Estás descansando'), h('span', 'La partida sigue. ¡Vuelve cuando quieras!'), Button({ label: '¡Ya estoy!', size: 'md', dataset: { act: 'ya-estoy' }, onClick: () => br.act('here').catch(() => {}) }));
  let app = null, side = null;

  const v = {
    ctx, stage, pawns, passes: [], keys: false, cam: null, board: null, surprise: null, index: first.you.index ?? -1, mapa: g0.mapa, quick: !!g0.quick,
    get app() { return app; },
    spec: () => v.surprise?.spec() ?? base,
    icon: (kind, o) => cellIconEl(kind, { ...o, mapa: g0.mapa }),
    iconOf: (c) => v.icon(c.kind, { pack: c.pack, pair: c.pair, size: null }),
    nameOf: (c) => (c.kind === 'station' || c.kind === 'planet' ? shortName(c.pack) : c.kind === 'worm' ? WORM_NAMES[c.pair].replace(/ de(l| la) /, ' ') : c.kind === 'lumi' ? 'Lumi' : cellName(c)),
    shortOf: (c) => (c.star ? 'Gran Estrella' : c.kind === 'worm' ? { a: 'Rayo', b: 'Corazón', c: 'Luna' }[c.pair] : v.nameOf(c)),
    packOf: (id) => v.packs.find((p) => p.id === id) ?? null,
    hasAll: (p) => hasAllEmblems(v.plan, p.emblems),
    names: (list) => listOf(list),
    /** A quién lleva el mapa y a dónde: [{ player, to }] → «¡Te lleva a Vital, con Leo! Y a Noa a Cronos». Sin `to`, solo a quién. Vacío si a nadie. would: «Te llevaría…», mientras se elige. */
    takes(rides, would = false) {
      const me = rides.find((m) => m.player === v.index), to = (m) => { const c = m.to == null ? null : v.spec().cells[m.to]; return c ? ` a ${c.pack ? shortName(c.pack) : 'la puerta dorada'}` : ''; }, by = new Map();
      for (const m of rides) if (m !== me) by.set(to(m), [...(by.get(to(m)) ?? []), pawns[m.player].name]);
      const same = me && to(me) ? by.get(to(me)) : null; if (same) by.delete(to(me));
      const rest = [...by].map(([where, who]) => `a ${listOf(who)}${where}`);
      return [me ? `¡Te ${would ? 'llevaría' : 'lleva'}${to(me)}${same ? `, con ${listOf(same)}` : ''}!` : '', rest.length ? `${me ? 'Y' : would ? 'Se llevaría' : 'Se lleva'} ${listOf(rest)}` : ''].filter(Boolean).join(' ');
    },
    askLeft: () => question.leaving,
    /** De pie, los lazos del ocho están arriba y abajo. */
    leverName: (lever) => (base?.vertical ? { izquierda: 'Arriba', derecha: 'Abajo' } : { izquierda: 'Izquierda', derecha: 'Derecha' })[lever],
    leverIcon: (side_) => { try { return v.leverEl(side_, { size: null, vertical: base?.vertical }); } catch { return h('span.via-flecha', (base?.vertical ? ['↑', '↓'] : ['←', '→'])[side_ === 'izquierda' ? 0 : 1]); } },
    say(text) { if (live.textContent !== text) live.textContent = text; },
    banner: (o) => boardBanner(stage, o),
    follow(id) { if (v.cam?.on) v.cam.follow(id); },
    /** Encuadre: la ficha del turno y, al elegir, todos sus destinos. */
    frame(options) { const p = pawns[v.turn]; if (!v.cam?.on || !p) return; if (options?.length) v.cam.fit([p.cell, ...options.map((o) => o.id)]); else v.cam.follow(p.cell); },
    /** ¿Queda el dado fuera del visor? Entonces el número sale en grande encima del mapa. */
    dieInView(i) { if (!v.cam.on) return false; const both = [pawns[i].cell, v.board.tray]; if (v.cam.fits(both)) { v.cam.fit(both, { pad: 40 }); return false; } return true; },
    bigNumber(n, i) { const e = h('span.tb-bignum', { aria: { hidden: 'true' }, style: { '--pc': pawns[i].color } }, String(n)); stage.append(e); setTimeout(() => e.remove(), 950); },
    /** El mapa entero mientras pasa algo de todos (el tren, el giro, la ballena); luego, como estaba. */
    whole(yes) { if (!v.cam) return; if (yes) { wasZoomed = v.cam.on; if (wasZoomed) v.cam.set(false); } else if (wasZoomed) { v.cam.set(true); wasZoomed = null; v.frame(); } },
    setGoals(list) { goals = list; syncEdges(); },
    /** Sobre el mapa, el número que hace falta en cada sitio que está a tiro (lo ven todos): es lo que da emoción a la tirada. Sin argumento, se quita. */
    wish(i = -1) {
      const p = pawns[i], near = p && !p.gone ? goalsFrom(v.spec(), p, { quick: v.quick }).near : [];
      v.board.setWish(near);
      if (near.length && v.cam?.on) { const both = [p.cell, near[0].id]; if (v.cam.fits(both)) v.cam.fit(both); }      // con el mapa acercado, que se vea a dónde se quiere llegar
    },
    setRound(n, agenda) { v.round = n; v.agenda = agenda; paintHead(); if (agenda === 'mini') loadMinis().catch(() => {}); },      // se pide antes de que haga falta: con mala wifi, da tiempo
    setTurn(i, { quiet = false } = {}) {
      v.turn = i ?? -1;
      const p = pawns[v.turn];
      v.board.setTurn(v.turn); v.passes.forEach((c, j) => c.setTurn(j === v.turn)); v.turnCard.who(v.turn);
      if (!p) { v.board.setLiveStation(null); return; }
      const here = v.spec().cells[p.cell];
      v.board.setGates(v.hasAll(p)).setOwned(p.emblems).setLiveStation(here.kind === 'station' ? here.pack.id : null);
      mount(meAv, avatarUse(p.avatar)); meBtn.style.setProperty('--pc', p.color);
      v.follow(p.cell);
      if (quiet) return;
      v.wish(v.turn);
      const { near } = goalsFrom(v.spec(), p, { quick: v.quick }), wish = near.map((o) => `Con ${sayNumbers(o)}, ${o.star ? 'la Gran Estrella' : shortName(o.pack)}.`).join(' ');
      if (v.turn === v.index) { ctx.sfx.play('notify'); v.say(`¡Te toca, ${p.name}! ${wish}`.trim()); if (near.some((o) => !o.star) && !v.quick) v.tip('justo'); } else v.say(`Le toca a ${p.name}. ${wish}`.trim());
    },
    leave(i) { pawns[i].gone = true; markGone(); },
    /** La pregunta tapa el mapa (y, en pantallas pequeñas, todo): lo de debajo se queda quieto y fuera del teclado. */
    cover(yes) { stage.inert = yes; nextTip(); if (side) side.inert = yes && (mqPhone.matches || mqLow.matches || matchMedia('(max-width: 1000px)').matches); pauseBoard(); },
    tip, learn,
  };
  const question = QuestionPanel(env, v), player = createPlayer(v);
  v.turnCard = TurnCard(env, v);
  const whale = WhalePanel(env, v);
  let base = null;

  /* ---------- explicaciones de la primera vez ---------- */
  const seenKey = `viaje:${g0.id}:${env.code}`, queue = [];
  let seen; try { seen = new Set(JSON.parse(sessionStorage.getItem(seenKey) ?? '[]')); } catch { seen = new Set(); }
  let tipTimer = 0;
  const tipLumi = createGuide({ size: 64, mood: 'point' }), tipText = h('p'), tipEl = h('button.via-aviso', { type: 'button', hidden: true, 'on:click': () => nextTip() }, h('span.via-aviso__lumi', { aria: { hidden: 'true' } }, tipLumi.el), tipText, h('span.via-aviso__ok', { aria: { hidden: 'true' } }, uiIcon('cruz', { size: 18 })));
  function tip(id) { const text = learn(id); if (text) { queue.push(text); if (tipEl.hidden) nextTip(); } }
  /** El texto, si es la primera vez que pasa; desde entonces, nada. */
  function learn(id) {
    if (seen.has(id) || !TIPS[id]) return '';
    seen.add(id); try { sessionStorage.setItem(seenKey, JSON.stringify([...seen])); } catch { /* sin almacenamiento, se repite al recargar */ }
    return TIPS[id];
  }
  function nextTip() {
    clearTimeout(tipTimer);
    const text = question.open ? null : queue.shift();          // con una pregunta delante no se tapa nada: esperan a que se cierre
    tipEl.hidden = !text;
    if (!text) return;
    tipText.textContent = text; tipEl.setAttribute('aria-label', `${text} Cerrar`);
    if (!reducedMotion()) tipEl.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
    tipTimer = setTimeout(nextTip, Math.max(5200, text.length * 85));
  }

  /* ---------- cabecera ---------- */
  function paintHead() {
    const { game } = latest, last = game.lastRound, agenda = v.agenda;
    round.textContent = last ? '¡Última ronda!' : `Ronda ${v.round}`;
    notice.textContent = last ? '' : agenda === 'ballena' ? 'Luego: ballena' : agenda === 'mini' ? 'Luego: minijuego' : '';
    notice.hidden = !notice.textContent;
    head.classList.toggle('es-ultima', !!last);
    if (last && game.clockEndsAt && br.left(game.clockEndsAt) <= 0) tip('reloj');
    paintTime();
  }
  function paintTime() {
    const at = latest.game.clockEndsAt;
    timeText.hidden = !at || latest.game.lastRound;
    if (timeText.hidden || br.room?.restart) return;
    const s = Math.ceil(br.left(at) / 1000), text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (timeText.textContent !== text) { timeText.textContent = text; timeText.setAttribute('aria-label', `Quedan ${Math.ceil(s / 60)} minutos`); }
  }
  ctx.interval(paintTime, 500);

  /* ---------- hojas: ayuda y pasaportes ---------- */
  let closeSheet = null;
  function sheet(cls, label, kids, button) {
    closeSheet?.();
    let release = () => {};
    const close = () => { closeSheet = null; over.remove(); release(); }, ok = Button({ label: button, onClick: close });
    const over = h(`div.${cls}`, { role: 'dialog', aria: { label }, 'on:click': (ev) => { if (ev.target === over) close(); } }, h(`div.${cls}__box`, kids, h('div.tb-foot', ok)));
    app.append(over); closeSheet = close; release = modalLayer(app, over, { focus: ok });
  }
  const legend = () => [['planet', { pack: v.packs[0] }, 'Casilla', 'pregunta de ese planeta'], ['station', { pack: v.packs[0] }, 'Estación', v.quick ? 'si te falta su emblema, puedes parar al pasar' : 'clava el número y juégate su emblema'], ['comet', {}, 'Cometa', 'tiras otra vez'], ['worm', { pair: 'a' }, 'Remolino', 'atajo hasta su pareja'], ['lumi', {}, 'Lumi', 'eliges tú el planeta'],
    ...(dataOf(g0.mapa).legend ?? []).map((x) => [x.kind, {}, x.title, x.text]), ['gate', { n: v.packs.length }, 'Puerta dorada', 'se abre con todos los emblemas'], ['star', {}, 'Gran Estrella', 'la pregunta final']];
  function openHelp() {
    const surprise = { ballena: TIPS.ballena, orbita: TIPS.orbita, tren: v.trainRule && `${v.trainRule} Si pasas por el cruce, tú eliges qué vía se enciende.` }[latest.game.trip.mechanic];
    sheet('tb-help', '¿Qué es cada casilla?', [h('h2.tb-help__t', '¿Qué es cada casilla?'), h('ul.tb-legend.tb-legend--big', legend().map(([kind, o, a, b]) => h('li.tb-legend__it', v.icon(kind, o), h('span', h('b', a), h('span', b))))),
      h('p.tb-help__p', h('b', v.quick ? 'Partida rápida: si pasas por una estación que te falta, puedes parar.' : 'A una estación se llega con el número justo.'), v.quick ? '' : ' Antes de tirar, el mapa te dice cuál te hace falta.'),
      h('p.tb-help__p', h('b', 'Contesta solo quien tira.'), ' Los demás miráis la pregunta y luego la solución. Con la ballena y en los minijuegos jugáis todos a la vez.'),
      h('p.tb-help__p', h('b', `Tienes ${br.room?.config.hurry ? 'unos segundos' : 'un minuto'} para elegir.`), ' Si se acaba, el juego elige por ti.'),
      h('p.tb-help__p', 'Reúne un emblema de cada planeta, cruza la puerta dorada y acierta la pregunta final. Fallar no quita nada: en tu próximo turno puedes volver a intentarlo.'),
      pawns[0].hits === undefined ? null : h('p.tb-help__p', h('b', 'Tres estrellitas, un truco para el dado.'), ' Enciendes una cada vez que aciertas en tu turno, si no te juegas un emblema. También eliges uno si superas un minijuego.'), surprise ? h('p.tb-help__p', h('b', surprise)) : null], '¡Entendido!');
  }
  const openPasses = () => sheet('tb-sheet', 'Pasaportes de todos', [h('h2.tb-sheet__t', 'Pasaportes'), ...pawns.filter((p) => !p.gone).map((p) => passportEl(p, v.packs).setTurn(pawns.indexOf(p) === v.turn))], 'Cerrar');
  passBox.addEventListener('click', () => { if (mqPhone.matches) openPasses(); });
  passBox.addEventListener('keydown', (ev) => { if (mqPhone.matches && ev.target === passBox && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); openPasses(); } });
  function syncPassBox() {
    if (mqPhone.matches) { passBox.setAttribute('role', 'button'); passBox.tabIndex = 0; passBox.setAttribute('aria-label', 'Pasaportes: toca para verlos enteros'); } else { passBox.removeAttribute('role'); passBox.removeAttribute('tabindex'); passBox.setAttribute('aria-label', 'Pasaportes'); }
  }

  /* ---------- tablero ---------- */
  let boards = 0, slow = false;
  async function buildBoard() {
    const mine = ++boards, { game, you } = latest, mechanic = game.trip.mechanic, zoomed = v.cam?.on;
    v.surprise?.destroy(); v.cam?.destroy(); v.board?.destroy();
    base = boardSpec(boardLayout({ mapa: g0.mapa, vertical: mqPhone.matches, planets: v.packs.length }), v.packs);
    v.surprise = still(base);            // mientras se monta la de verdad: al girar el móvil puede llegar una jugada justo ahora
    v.board = boardEl(base, { surprise: !!mechanic });
    v.board.classList.toggle('is-tranquilo', slow); mount(map, v.board); app.classList.toggle('tb--v', !!base.vertical);
    v.board.setTokens(pawns); markGone();
    v.cam = boardCamera(stage, v.board, { zoom: 1.6, minCell: 46, onChange: (z) => { zoomBtn.setAttribute('aria-pressed', String(z)); zoomBtn.setAttribute('aria-label', z ? 'Ver todo el mapa' : 'Acercar el mapa'); zoomTxt.textContent = z ? 'Ver todo' : 'Acercar'; }, onMove: () => syncMe() });
    if (zoomed ?? (base.vertical || mqLow.matches)) v.cam.set(true);
    let s; try { s = await mountSurprise(v.board, { mechanic, base, trip: game.trip, players: pawns, you: you.index ?? -1, calm: reducedMotion(), stage, played: playedOf(game), sides: game.now?.sides, sound: (name) => ctx.sfx.play(name) }); } catch (e) { console.warn('[El Gran Viaje] sin la sorpresa del mapa:', e.message); s = still(base); }
    if (dead || mine !== boards) { s.destroy(); return; }
    v.surprise = s; rebuild = false; player.mend(); pauseBoard(); v.turnCard.redo(); syncPassBox();
  }
  const markGone = () => { pawns.forEach((p, i) => { if (!p.gone) return; v.board?.querySelectorAll(`[data-player="${i}"]`).forEach((n) => { n.style.display = 'none'; }); v.passes[i]?.classList.add('se-ha-ido'); }); };
  const resting = () => document.hidden || question.open || !!mini || !!pauseEl;
  const pauseBoard = () => { const yes = resting(); v.board?.pause(yes); v.surprise?.pause(yes); mini?.pause?.(!!pauseEl); };
  function syncMe() { if (!v.cam || !base) return; const p = pawns[v.turn]; meBtn.classList.toggle('is-on', !!p && v.cam.on && !running && !v.cam.sees(p.cell)); syncEdges(); }
  /** Si un destino queda fuera del visor, una flecha con su letra lo señala en el borde. */
  function syncEdges() {
    const out = [];
    if (v.cam?.on && goals.length && !running) {
      const sw = stage.clientWidth, sh = stage.clientHeight, m = 30;
      goals.forEach((o, i) => {
        const w = v.cam.where(o.id);
        if (w.visible) return;
        const x = Math.min(sw - m, Math.max(m, w.x)), y = Math.min(sh - m, Math.max(m, w.y)), c = v.spec().cells[o.id];
        out.push(h('button.tb-edge', { type: 'button', aria: { label: `Ver la opción ${'ABCDEF'[i]}: ${c.star ? 'Gran Estrella' : v.nameOf(c)}` }, style: { left: `${Math.round(x)}px`, top: `${Math.round(y)}px`, '--a': `${Math.round(Math.atan2(w.y - y, w.x - x) * 180 / Math.PI)}deg` }, 'on:click': () => v.cam.follow(o.id) }, h('i', { aria: { hidden: 'true' } }), h('b', goals.length > 1 ? 'ABCDEF'[i] : '★')));
      });
    }
    if (out.length || edges.firstChild) edges.replaceChildren(...out);
  }

  /** Lo que enseña el mapa de lo que va a pasar. Cambia también sin cambiar de fase: alguien se va, vuelve o descansa, o suena el reloj. */
  let foreseen = '';
  const foresees = ({ lastRound, now, players }) => JSON.stringify([lastRound, now?.sides, players.map((p) => [p.away, p.gone])]);
  function paintSurprise(game) {
    foreseen = foresees(game); const { turn, trip } = game;
    // sin turno de nadie la ronda ya se ha jugado: se anuncia la siguiente
    v.surprise.update({ trip: turn === null ? { ...trip, round: trip.round + 1 } : trip, players: pawns, agenda: game.agenda, last: game.lastRound, played: playedOf(game), sides: game.now?.sides });
  }
  /** Todo donde dice el servidor, sin animar. */
  function sync(snap) {
    const { game } = snap;
    game.players.forEach((p, i) => { Object.assign(pawns[i], p, { item: itemOf(p), hits: hitsOf(p), emblems: [...p.emblems] }); });
    v.round = game.trip.round; v.agenda = game.agenda;
    paintSurprise(game);
    markGone(); v.board.place(); v.passes.forEach((c) => c.refresh());
    v.setTurn(game.turn, { quiet: true });
    paintSeats(snap); paintHead();
  }
  /** Lo que cambia sin que cambie la fase: quién está conectado, quién descansa. */
  function paintSeats({ room, game, you }) {
    game.players.forEach((p, i) => {
      const seat = room.players.find((x) => x.id === p.id);
      Object.assign(pawns[i], { away: p.away, gone: p.gone, item: itemOf(p), hits: hitsOf(p) });
      v.passes[i]?.classList.toggle('esta-fuera', !p.gone && (p.away || seat?.connected === false));
      v.passes[i]?.setAttribute('data-estado', p.gone ? 'Se ha ido' : p.away ? 'Descansando' : seat?.connected === false ? 'Reconectando…' : '');
    });
    away.hidden = !game.players[you.index]?.away || room.phase !== 'playing';
  }

  /* ---------- lo de cada fase ---------- */
  const loadMinis = () => import('/js/views/viaje-minis/index.js'), inMini = () => !dead && br.game && latest.game.phase.startsWith('mini-') && !!latest.game.mini;
  async function openMini(game, you) {
    if (mini) { mini.update(game, you); return; }
    if (miniLoading) return;
    clearTimeout(miniAgain); miniHost?.remove();          // si la otra vez no se pudo cargar, su cartel sigue ahí
    miniHost = h('div.via-mini', { role: 'region', aria: { label: MINIS[game.mini.id]?.name ?? 'Minijuego' } });
    layer.append(miniHost); stage.inert = side.inert = true;
    const host = miniHost;
    try {
      miniLoading = loadMinis().then((m) => m.mountMini(host, { ctx, br, players: game.players, you, calm: reducedMotion(), spec: v.spec(), exit: env.exit }));
      const made = await miniLoading;
      miniLoading = null;
      if (dead || host !== miniHost) { made.destroy(); if (!miniHost && !running && inMini()) openMini(latest.game, latest.you); return; }
      mini = made; pauseBoard();
      if (latest.game.mini) mini.update(latest.game, latest.you);
    } catch (e) {
      miniLoading = null; console.error('[El Gran Viaje] minijuego', e);
      if (host === miniHost) mount(host, h('p.via-cargando', { role: 'status' }, '¡Minijuego en marcha! Volvemos al tablero enseguida.'));
      miniAgain = setTimeout(() => { if (host === miniHost && inMini()) openMini(latest.game, latest.you); }, 1500);      // ha fallado la red: se prueba otra vez
    }
  }
  function closeMini() { clearTimeout(miniAgain); if (!miniHost) return; mini?.destroy(); mini = null; miniHost.remove(); miniHost = null; stage.inert = side.inert = false; pauseBoard(); }

  function openPhase(snap) {
    if (!br.game) return;
    const { game, you } = snap, { phase } = game;
    const asks = ASK.has(phase) && you.question && !(phase === 'ballena-segunda' && you.whale?.step !== 'pregunta'), chooses = phase === 'ballena-elige' || (phase.startsWith('ballena-') && !asks);
    if (phase.startsWith('mini-') && game.mini) { question.close(); whale.clear(); openMini(game, you); } else closeMini();
    if (asks || chooses || game.mini || game.turn === you.index) closeSheet?.();       // la ayuda no tapa lo que me toca hacer
    if (asks) { whale.clear(); question.update(game, you); } else question.close();
    if (chooses) { question.close(); v.turnCard.el.hidden = true; whale.update(game, you); } else { whale.clear(); if (pawns[v.turn]) v.turnCard.el.hidden = false; }
    if (['turno', 'numero'].includes(phase) && !game.now?.final) { v.wish(game.turn); if (phase === 'numero') v.board.hitWish(...game.now.numbers); } else v.wish();
    if (!asks && !chooses) v.turnCard.update(game, you); else if (phase === 'pregunta' || phase === 'solucion') v.turnCard.asking(game); else v.turnCard.idle(null);
    pauseBoard();
  }
  /** Antes de animar se quita lo que tapa el tablero. La pregunta se queda entre una fase y otra si no hay nada que enseñar. */
  function clearFor({ game, you }) {
    closePicture();                       // una imagen ampliada taparía lo que viene
    const same = ASK.has(game.phase) && !game.events.length;
    if (!same) question.close();
    if (!game.phase.startsWith('mini-') || game.events.some((e) => e.t !== 'mini')) closeMini();
    if (!game.phase.startsWith('ballena-') || you.whale?.step === 'pregunta') whale.clear();
    v.turnCard.idle(null);
  }

  /* ---------- la cola ---------- */
  const isNew = ({ game }) => !painted || game.id !== painted.id || game.seq > painted.seq || (latest.room.restart && game.seq !== painted.seq);
  async function pump() {
    if (!built || dead || !br.game) return;                 // quien acaba de salir de la sala ya no tiene partida que pintar
    if (running) {
      // ya hay algo más nuevo: un respiro para acabar el gesto, y a lo último
      if (isNew(latest)) behind ||= setTimeout(() => player.stop(), 350);
      return;
    }
    if (!isNew(latest)) { light(latest); return; }
    running = true;
    try {
      while (!dead && br.game && isNew(latest)) {
        const snap = latest, { game } = snap, start = !painted;
        painted = { id: game.id, seq: game.seq };
        clearTimeout(behind); behind = 0;
        clearFor(snap); paintPause(snap.room);
        const now = document.hidden || !!snap.room.restart || (start && !fresh);
        if (start) { pawns.forEach((p) => { if (fresh) Object.assign(p, { cell: v.plan.start, emblems: [] }); }); v.board.place({ instant: true }); }
        await player.play(game.events, { late: Math.max(0, ws.serverNow() - snap.now), now });
        if (dead || !br.game) return;
        if (player.torn || rebuild) await buildBoard();
        if (dead || !br.game) return;
        if (isNew(latest)) { settleTo(latest); continue; }
        sync(latest); openPhase(latest);
      }
    } finally { running = false; syncMe(); }
    if (!dead && br.game && isNew(latest)) pump();
  }
  /** Hay otra detrás: las fichas parten de donde las deja esta, sin abrir nada. */
  const settleTo = ({ game }) => { v.round = game.trip.round; };
  function light(snap) {
    paintPause(snap.room); paintSeats(snap); paintHead();
    if (foresees(snap.game) !== foreseen) paintSurprise(snap.game);
    if (!snap.room.restart) openPhase(snap);
  }

  /* ---------- pausa por actualización ---------- */
  let pauseEl = null, pauseTimer = 0;
  function paintPause(room) {
    const slow = br.updating && Date.now() - br.updating.since >= UPDATING.slowMs;
    const info = br.updating ? { title: UPDATING.title, text: slow ? UPDATING.slow : UPDATING.text } : room?.restart ? { title: '¡Ya estamos otra vez!', text: `El juego se ha actualizado. ${backText(room.restart)} jugadores.`, at: room.restart.resumesAt } : null;
    if (!info) {
      if (!pauseEl) return;
      clearInterval(pauseTimer); pauseEl.remove(); pauseEl = null; app.inert = false; question.pause(false); pauseBoard();
      return;
    }
    if (!pauseEl) {
      pauseEl = h('div.sala-pause.via-pausa', { role: 'status' }, guideEl({ size: 150, mood: 'sleep', animated: true }), h('h2.sala-pause__title'), h('p.sala-pause__text'), h('p.sala-pause__count', { aria: { hidden: 'true' } }), Button({ label: 'Salir', icon: 'salir', variant: 'secondary', dataset: { act: 'salir-pausa' }, onClick: () => env.exit() }));
      el.append(pauseEl); app.inert = true; question.pause(true); pauseBoard();
      pauseTimer = setInterval(() => { if (pauseEl) paintPause(br.room); }, 500);
    }
    const [, title, text, count] = pauseEl.children, left = info.at ? Math.ceil(br.left(info.at) / 1000) : null;
    if (title.textContent !== info.title) title.textContent = info.title;
    if (text.textContent !== info.text) text.textContent = info.text;
    count.hidden = left == null; if (left != null) count.textContent = left > 0 ? `Seguimos en ${left} s, o en cuanto estéis todos.` : '¡Seguimos enseguida!';
    pauseEl.querySelector('.btn').hidden = !!br.updating && !slow;
  }

  /* ---------- montar ---------- */
  async function build() {
    await Promise.all(['/css/tablero.css', '/css/tablero-sorpresas.css', '/css/views/sala.css', '/css/emotes-sala.css'].map((c) => useCss(c)));
    await loadMap(g0.mapa);
    if (g0.trip.mechanic === 'tren') await import('/js/art/tablero/sorpresas/tren.js').then((m) => Object.assign(v, { leverEl: m.leverEl, ridesEl: m.ridesEl, leverWait: m.leverWait, trainRule: m.TRAIN_RULE }), () => {});
    if (dead) return;
    v.packs = tripPacks(g0.packs.map((id) => first.room.packs.find((p) => p.id === id)).filter(Boolean));
    v.plan = boardSpec(boardLayout({ mapa: g0.mapa, planets: v.packs.length }), v.packs); v.words = mapWords(v.plan);
    side = h('aside.tb__side', head, v.turnCard.el, whale.el, passBox);
    app = h('div.tb.via-tb', { dataset: { mapa: g0.mapa }, class: { 'tb--many': pawns.length > 4, 'tb--cruces': optionStats(v.plan).max > 2 } }, stage, side, layer, live, away);
    stage.append(tipEl);                   // en el mapa y abajo del todo: no tapa ni la cabecera, ni los pasaportes, ni la tarjeta
    mount(el, app);
    v.passes = pawns.map((p) => passportEl(p, v.packs, { compact: pawns.length > 4 })); v.passes[g0.players.findIndex((p) => p.id === latest.you.id)]?.append(h('span.via-tu', 'Tú')); mount(passBox, v.passes);
    v.round = g0.trip.round; v.agenda = g0.agenda; v.turn = -1;
    await buildBoard();
    if (dead) return;
    built = true;
    // lento de forma sostenida: se paran los adornos del mapa, nada más
    if (!reducedMotion()) { const pace = Rhythm({ resting: () => !v.board || resting(), onSlow: () => { slow = true; v.board?.classList.add('is-tranquilo'); } }); on.signal.addEventListener('abort', () => pace.stop(), { once: true }); }
    await pump();
  }
  addEventListener('keydown', () => { v.keys = true; }, on); addEventListener('pointerdown', () => { v.keys = false; }, on);
  document.addEventListener('visibilitychange', () => { if (document.hidden) player.stop(); pauseBoard(); }, on);
  const remake = () => { if (!built) return; if (running) { rebuild = true; return; } buildBoard().then(() => { if (!dead && !running && br.game) { sync(latest); v.turnCard.redo(); openPhase(latest); } }); };
  mqPhone.addEventListener('change', remake, on);
  let resizeTimer = 0; const reframe = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (!dead && built && !running) { v.cam?.refresh(); v.frame(goals.length ? goals : undefined); syncMe(); } }, 160); };
  addEventListener('resize', reframe, on);
  // en el móvil el mapa cede sitio a la tarjeta (al elegir el número de un truco, por ejemplo): con otro tamaño, el encuadre es otro
  if ('ResizeObserver' in window) { let tall = 0; const ro = new ResizeObserver(([e]) => { const now = e.contentRect.height; if (Math.abs(now - tall) > 24) { tall = now; if (v.cam?.on) reframe(); } }); ro.observe(stage); on.signal.addEventListener('abort', () => ro.disconnect(), { once: true }); }
  build().catch((e) => { console.error('[El Gran Viaje]', e); if (!dead) { toast('No se ha podido abrir el tablero. Vamos a probar otra vez.', { type: 'error', id: 'viaje-sala' }); mount(el, h('div.via-cargando', h('p', 'No se ha podido abrir el tablero.'), Button({ label: 'Reintentar', icon: 'recargar', onClick: () => location.reload() }))); } });

  const offs = [br.on('answered', () => { if (built && !running) question.answered(br.game); }), br.on('mini', () => { if (mini) mini.update(br.game, br.you); })];
  return {
    el,
    update(snap) { latest = snap; pump(); },
    /** Se acaba: se enseña lo último (el emblema, la Gran Estrella, «¡Fin del viaje!») y entonces salen los resultados. */
    async finish(snap) {
      latest = snap;
      for (let n = 0; n < 40 && !built && !dead; n++) await wait(100);
      if (!built || dead) return;
      player.stop();
      for (let n = 0; n < 40 && running && !dead; n++) await wait(50);
      if (dead) return;
      running = true; painted = { id: snap.game.id, seq: snap.game.seq };
      clearFor(snap); question.close(); closeMini();
      await player.play(snap.game.events, { late: Math.max(0, ws.serverNow() - snap.now), now: document.hidden });
    },
    hold() { if (built) paintPause(br.room); },
    onEmote: (m) => { if (built) emotes.show(m); },
    /** Escape: cierra lo que haya abierto encima. */
    back() { if (closeSheet) { closeSheet(); return true; } if (!tipEl.hidden) { nextTip(); return true; } return false; },
    destroy() {
      dead = true; life.abort(); offs.forEach((off) => off()); player.stop(); clearTimeout(behind); clearTimeout(tipTimer); clearTimeout(resizeTimer); clearTimeout(miniAgain); clearInterval(pauseTimer);
      closeSheet?.(); question.destroy(); whale.destroy(); v.turnCard.destroy(); emotes.destroy(); mini?.destroy(); tipLumi.destroy?.();
      v.surprise?.destroy(); v.cam?.destroy(); v.board?.destroy(); releaseSheet();
      document.querySelectorAll('.tb-fly-emblem').forEach((n) => n.remove());
    },
  };
}
