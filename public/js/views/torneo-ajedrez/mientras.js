// Clásicos · AJEDREZ · TORNEO · QUIEN JUEGA · MIENTRAS LOS DEMÁS JUEGAN (docs/TORNEO-AJEDREZ.md §6.2): quien acaba antes, quien descansa, quien espera a que empiece
// y quien llega tarde. Dos cosas y ninguna obligatoria: hacer retos (los de siempre, con sus premios de siempre) o mirar una partida: «Mira y piensa. ¡Sin soplar!».
// Al empezar la ronda siguiente se corta sola (la pantalla se cambia); el reto a medias no se pierde ni cuenta como fallo: se guarda por dónde se iba.
//
//   Mientras(env, s, { cabeza: { titulo, sub, extra }, lado?, cuadro? }) → { el, destroy() }
//     env.modo: { que: 'reto' | 'mira', n? }      lo que hace ahora; cambia con env.ir(modo)
//     lado: lo que va a la derecha en vez de las mesas (en la sala de espera, lo de hoy) · cuadro: hay cuadro que enseñar («El cuadro»)
import { h, mount } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { hintsOf, openStep, tryStep } from '/shared/clasicos/ajedrez/aprender.js';
import { legalFrom } from '/shared/clasicos/ajedrez/reglas.js';
import { Guia } from '/js/ui/torneo/piezas.js';
import { reloj, rey } from '/js/ui/torneo-ajedrez/piezas.js';
import { saveLearned } from '../ajedrez/escuela.js';
import { showPrize } from '../ajedrez/leccion.js';
import { chessContent, chessMe } from '../ajedrez/portal.js';
import { puzzleStep } from '../ajedrez/retos.js';
import { boardPrefs, mountBoard } from '../ajedrez/tablero.js';
import { Cabeza, Cara, Mirar, Nombre, Sala } from './sala.js';

const KIND = 'mate';
/** Las mesas que se pueden mirar, con las del cuadro delante. La suya no sale. */
export function vivas(tour, me) {
  const cup = new Map([...(tour.cup?.semis ?? []).map((g) => [g.n, 'semi']), [tour.cup?.final?.n, 'final']]);
  return tour.tables.filter((x) => x.state === 'playing' && x.white !== me && x.black !== me).map((x) => ({ ...x, cup: tour.stage !== 'rounds' ? cup.get(x.n) ?? null : null })).sort((a, b) => Number(Boolean(b.cup)) - Number(Boolean(a.cup)) || a.n - b.n);
}

/** Un reto en el tablero, aquí mismo: una pista, otro reto, y el premio lo dice el servidor. */
function Reto(env, yo) {
  const { ctx } = env, KEY = `tg:ajedrez:reto:${ctx.session.me?.id}:${KIND}`, caja = h('div.ta-reto__t'), head = h('h2', { tabindex: '-1' }, 'Un momento…'), text = h('p', { role: 'status' }), premio = h('div.ta-reto__p');
  let list = [], done = new Set(), at = 0, step = null, st = null, hint = 0, solved = false, board = null, dead = false, turn = 0;
  const pista = Button({ label: 'Pista', icon: 'ayuda', variant: 'info', dataset: { act: 'pista' }, onClick: () => tip() }), otro = Button({ label: 'Otro reto', icon: 'siguiente', variant: 'secondary', dataset: { act: 'otro' }, onClick: () => { ctx.sfx.play('click'); go((at + 1) % list.length, true); } });
  const el = h('section.cla-panel.ta-reto', { aria: { label: 'Un reto' } }, caja, h('div.ta-reto__x', h('span.ta-reto__g', { aria: { hidden: 'true' } }, Guia(yo, 'cheer', { animated: true })), head, text, premio, h('div.ta-reto__b', pista, otro)));
  const say = (t) => { text.textContent = t; };
  function go(i, focus = false) {
    at = i; turn++; hint = 0; solved = false; mount(premio);
    try { sessionStorage.setItem(KEY, list[i].id); } catch { /* modo privado */ }
    const made = puzzleStep(KIND, list[i]); step = made.step; st = openStep(step);
    head.textContent = made.head; say('¿Qué pieza mueves?'); pista.hidden = false; otro.setLabel('Otro reto');
    board.set({ pos: st.pos, last: step.before ? { from: step.before.slice(0, 2), to: step.before.slice(2, 4) } : null, marks: [], turn: st.pos.turn }, { animate: false });
    if (focus) board.focus(hintsOf(step, st)?.from ?? 'e4');
  }
  function tip() {
    if (solved || hint >= 2 || !st) return;
    const way = hintsOf(step, st); if (!way) return;
    hint += 1; board.set({ marks: hint === 1 ? [way.from] : [way.from, way.to] }); say(hint === 1 ? 'Mueve esta pieza.' : 'Y va aquí.'); pista.hidden = hint >= 2; board.focus(hint === 1 ? way.from : way.to);
  }
  function again() { const mine = ++turn; ctx.timeout(() => { if (dead || mine !== turn || solved) return; st = openStep(step); board.set({ pos: st.pos, marks: [], turn: st.pos.turn }); say('Prueba otra.'); }, 2600); }
  (async () => {
    try {
      const [book, mine] = await Promise.all([chessContent(ctx), chessMe(ctx).catch(() => ({ learned: [] }))]);
      if (dead) return;
      list = book[KIND] ?? []; done = new Set(mine.learned ?? []);
    } catch { if (!dead) { head.textContent = 'Los retos no se han podido cargar'; say('Mientras, puedes mirar una partida.'); pista.hidden = otro.hidden = true; } return; }
    if (!list.length) { head.textContent = 'Hoy no hay retos'; pista.hidden = otro.hidden = true; return; }
    const prefs = boardPrefs();
    board = mountBoard(caja, {
      theme: prefs.theme, coords: prefs.letters ? undefined : false, help: true, confirm: false, flip: false,
      legal: (sq) => (solved || !st ? [] : legalFrom(st.pos, sq)),
      onRefuse(from, to) { if (solved) return; const { why } = tryStep(step, st, { from, to }); if (why) { board.set({ marks: why.squares }); say(why.text); } },
      onMove(m) {
        if (solved) return;
        const one = { from: m.from, to: m.to, ...(m.promo && { promo: m.promo }) }, r = tryStep(step, st, one);
        if (r.status === 'no') { board.back(); say(r.why.text); return; }
        if (r.status !== 'done') { board.set({ pos: r.end, last: m, marks: r.why?.squares ?? [], turn: null }); say(r.why?.text ?? 'Todavía no.'); again(); return; }
        solved = true; turn++; done.add(list[at].id); board.set({ pos: r.end, last: m, marks: [], turn: null }); ctx.sfx.play('correct'); head.textContent = '¡Jaque mate!'; say('¡Lo has encontrado!'); pista.hidden = true; otro.setLabel('Otro reto');
        const id = list[at].id; saveLearned(ctx, id, [[one]]).then((res) => { if (!dead && list[at]?.id === id && solved) showPrize(ctx, res, premio, { quiet: true }); });
        otro.focus({ preventScroll: true });
      },
    });
    let was = -1; try { was = list.findIndex((x) => x.id === sessionStorage.getItem(KEY)); } catch { /* modo privado */ }
    const first = list.findIndex((x) => !done.has(x.id));
    go(was >= 0 && !done.has(list[was].id) ? was : Math.max(0, first));
  })();
  return { el, destroy() { dead = true; turn++; board?.destroy(); } };
}

/** Una partida, en grande, para mirarla: quién juega, a quién le toca y sus relojes. */
function Mira(env, s, table) {
  const caja = h('div.ta-mira__t'), prefs = boardPrefs(), board = mountBoard(caja, { readOnly: true, theme: prefs.theme, coords: prefs.letters ? undefined : false, sfx: false });
  const white = env.quien(table.white), black = env.quien(table.black), jaque = h('b', { hidden: true }, '¡Jaque!'), dice = h('p', { role: 'status' });
  const fila = (p, c) => { const turno = h('small', { hidden: true }, 'Le toca'), r = h('span.ta-mira__r'), el = h('div.ta-mira__p', h('span.ta-mira__c', Cara(p), rey(c)), Nombre(p), turno, r); return { el, turno, r }; };
  const w = fila(white, 'w'), b = fila(black, 'b');
  const que = table.cup === 'final' ? 'La Gran Final' : table.cup === 'semi' ? 'Semifinal' : `Tablero ${table.n}`, sub = table.cup === 'final' ? 'Quien gane se lleva la Copa.' : table.cup === 'semi' ? 'Quien gane juega la Gran Final.' : '';
  const el = h('section.cla-panel.ta-mira', { aria: { label: `${que}: ${white.name} y ${black.name}` } }, caja, h('div.ta-mira__x', b.el, h('div.ta-mira__m', { class: { 'es-semi': table.cup } }, h('span.ta-mira__mesa', que), jaque, dice, sub ? h('p', sub) : null, h('p.ta-mira__s', 'Mira y piensa. ¡Sin soplar!')), w.el));
  let seen = null;
  function pinta() {
    const one = env.ct.boards.get(table.n);
    if (!one) return;
    const key = `${one.b}${one.t}${one.l}`;
    if (key !== seen) {
      seen = key;
      board.set({ pos: { board: one.b, turn: one.t, castle: '', ep: null, half: 0, full: 1 }, last: one.l ? { from: one.l.slice(0, 2), to: one.l.slice(2, 4) } : null, turn: null });
      jaque.hidden = !one.k; dice.textContent = one.k ? `${(one.t === 'w' ? white : black).name} tiene que salvar a su rey.` : '';
      for (const [f, c] of [[w, 'w'], [b, 'b']]) { f.el.classList.toggle('es-turno', one.t === c); f.turno.hidden = one.t !== c; }
    }
    for (const [f, c] of [[w, 'w'], [b, 'b']]) mount(f.r, reloj(env.ct.clock(one, c), { on: one.t === c }));
  }
  pinta();
  return { el, pinta, destroy() { board.destroy(); } };
}

export function Mientras(env, s, { cabeza, lado = null, cuadro = false }) {
  const { tour, you } = s, yo = env.quien(you.id), todas = vivas(tour, you.id);
  let { que, n } = env.modo;
  if (que === 'mira' && !todas.some((x) => x.n === n)) n = todas[0]?.n ?? null;
  if (que === 'mira' && n === null) que = 'reto';
  const mirada = que === 'mira' ? todas.find((x) => x.n === n) : null, mirar = (k) => { env.ctx.sfx.play('click'); env.ir({ que: 'mira', n: k }); };
  const main = mirada ? Mira(env, s, mirada) : Reto(env, yo), sitio = h('div.ta-sala__lado');
  let botones = [];
  /** Lo de la derecha: lo que venga dado (`lado`) o las mesas que se pueden mirar, con las del cuadro delante. Se rehace solo cuando cambia algo. */
  function derecha(now) {
    if (lado) { mount(sitio, lado(now)); return; }
    const otras = vivas(now.tour, you.id).filter((x) => x.n !== mirada?.n).slice(0, 4), k = otras.map((x) => x.n).join();
    if (sitio.dataset.k === k) return;
    const dentro = document.activeElement?.closest?.('.ta-mirar')?.dataset.mesa;
    sitio.dataset.k = k;
    botones = otras.map((x) => Mirar(env, x, { semi: x.cup === 'semi', final: x.cup === 'final', onClick: mirar }));
    const dos = Boolean(mirada) && cuadro;
    const retos = mirada ? Button({ label: dos ? 'Retos' : 'Hacer retos', icon: 'cerebro', variant: 'info', block: !dos, dataset: { act: 'retos' }, onClick: () => env.ir({ que: 'reto' }) }) : null;
    const verCuadro = cuadro ? Button({ label: 'El cuadro', icon: 'corona', block: !dos, dataset: { act: 'cuadro' }, onClick: () => env.ir({ que: 'cuadro' }) }) : null, pie = dos ? h('div.ta-mesas__b', verCuadro, retos) : retos ?? verCuadro;
    mount(sitio, otras.length
      ? h('section.cla-panel.ta-mesas', { class: { 'es-lista': mirada } }, h('h2', mirada ? 'Mira otra partida' : 'O mira una partida'), h('div.ta-mesas__l', botones), pie)
      : h('section.cla-panel.ta-mesas.es-nada', h('h2', mirada ? 'Es la única que queda' : 'Ya no quedan partidas en juego'), h('p', mirada ? 'Mira y piensa. ¡Sin soplar!' : 'Enseguida seguimos.'), pie));
    if (dentro) sitio.querySelector(`.ta-mirar[data-mesa="${dentro}"]`)?.focus({ preventScroll: true });
    // lo que se mira llega por `ct_look`: la grande y las pequeñas, cinco como mucho
    env.ct.look([mirada, ...otras].filter(Boolean).map((x) => x.n)).catch(() => {});
  }
  derecha(s);
  if (lado && mirada) env.ct.look([mirada.n]).catch(() => {});
  const el = Sala(null, Cabeza({ cara: Cara(yo, { animated: true }), ...cabeza }), h('div.ta-sala__dos', { class: { 'es-mira': mirada } }, main.el, sitio));
  const off = env.ct.on('boards', () => { main.pinta?.(); for (const b of botones) b.pinta(); });
  if (mirada) env.cada(500, () => main.pinta());
  return { el, update: derecha, destroy() { off(); main.destroy(); if (!lado && env.ct.state) env.ct.look([]).catch(() => {}); } };
}
