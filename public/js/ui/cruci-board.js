// TriviGalaxia — EL TABLERO DE CRUCIGRAMAS para jugar (docs/CRUCIGRAMAS.md §6.9): tablero, pista, teclado en pantalla y físico, y el
// intento de la palabra secreta. Lo usan la partida (cruci-partida) y la sala en línea. Va encima de las piezas de dibujo de
// /js/art/crucigramas/tablero.js; aquí están la escritura, el foco, los avisos hablados y los ritmos. No habla con el servidor.
//
//   await useBoardCss();                                            // sus hojas de estilo
//   const b = CrosswordBoard(ctx, { view, map: 'pirata', zone: 2, header, helps,
//     onWord: async (row, word) => { const r = await mandar(row, word); b.update(r.board, r.outcome); },
//     onSecret: async (word) => { … b.update(r.board, r.outcome); } });
//   contenedor.append(b.el);                                        // ocupa todo su contenedor, que necesita un alto
//
// Lo que se teclea se ve al momento y no se pierde: si onWord falla por la red (error.isNetwork), la palabra se queda puesta y se
// vuelve a mandar sola al recuperar la conexión. Mientras se comprueba una fila se puede seguir escribiendo.
import { h, animate, reducedMotion, wait, useCss } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { cruSfx } from '../audio/crucigramas.js';
import { CRU_MAPS_CSS, applyMapPalette } from '../art/crucigramas/mapas.js';
import { sheetsOf, wordCount } from '../art/crucigramas/hojas.js';
import { CRU_BOARD_CSS, boardArt, clueArt, keyboardArt, stageEl } from '../art/crucigramas/tablero.js';
import { guideName } from '../art/guias/index.js';
import { guideMapEl } from '../art/guias/gorros.js';
import { line } from '../art/guias/frases/index.js';
import { openPicture } from './picture.js';
import { Button } from './button.js';
import { LETTERS, isLetter, onlyLetters } from '/shared/crosswords.js';

/** Hojas que necesita el tablero. */
export const useBoardCss = () => Promise.all(['/js/art/art.css', CRU_MAPS_CSS, CRU_BOARD_CSS, '/css/cruci-board.css'].map(useCss));

const letras = (n) => `${n} ${n === 1 ? 'letra' : 'letras'}`;
/** Tiempo para leer una curiosidad: los pequeños leen unas dos palabras por segundo. */
const tiempoDato = (texto) => Math.min(11000, 2200 + texto.length * 85);

/** Fila en la que la Llave destapa algo: `row` o, si su letra dorada ya se ve, la siguiente a la que le falte. -1 si se ven todas. */
export function keyRow(view, row = 0) {
  const n = view.rows.length;
  for (let k = 0; k < n; k++) { const i = (row + k) % n, r = view.rows[i]; if (!r.done && !r.cells[view.col - r.start]) return i; }
  return -1;
}

/** Un crucigrama con las palabras del docente puede no llevar palabra secreta (`secret: null`): sin columna dorada y sin nada que adivinar. */
const NONE = Object.freeze({ none: true, len: 0, letters: [], known: false, guessed: false, by: null, triesLeft: 0, hidden: 0, word: null, phrase: null });
const withSecret = (board) => (board.secret ? board : { ...board, secret: NONE });

/**
 * @param {object} ctx el de la vista (keys, on, timeout, tts, signal)
 * @param {{ view: object, onWord: (row: number, word: string) => Promise, onSecret?: (word: string) => Promise, onSelect?: (row: number) => void,
 *   onSecretMode?: (on: boolean) => void, onOtherClue?: (row: number) => void, onDraft?: (drafts: object) => void, leadIn?: () => string|null, drafts?: object, players?: object,
 *   readOnly?: boolean, map?: string, zone?: number, header?: Node, helps?: Node, secretPrize?: () => number }} o
 *   view: el `board` de §6.4 · map y zone: paleta y fondo · header y helps: lo que cada pantalla pone en esos huecos · players: { p1: { name, color } }
 *   onOtherClue: si está, la pista de reto ofrece «Otra pista» (con `clues: 'hard'` en setClues) · drafts/onDraft: para guardar lo tecleado
 *   phrase: true en un gigante: la columna dorada forma una frase, y así se le llama (en un mensaje, que también va en hojas, «mensaje»)
 *   leadIn(): lo que hay que leer en voz alta antes de la próxima pista (la frase del tutorial), o null
 */
export function CrosswordBoard(ctx, o) {
  let view = withSecret(o.view), players = o.players ?? null, bloqueado = false, soloVer = !!o.readOnly, dificil = false, vivo = true;
  let sel = { row: 0, cell: 0 };
  const drafts = {};                    // lo tecleado sin comprobar, por fila
  const enCurso = new Map();            // fila → 'mira' (se está comprobando) | 'espera' (sin red) | 'mal' (se están borrando las malas)
  const cola = [];                      // letras tecleadas mientras se comprueba la fila (o se borran las malas): no se pierden
  const atascada = new Set();           // filas en las que Lumi propone otra pista o dejarla para luego
  const miradas = new Map();            // a dúo: jugador → fila
  // cómo se llama lo de la columna dorada
  const LA = o.phrase ? { es: 'La frase secreta', de: 'Frase secreta', aqui: 'la frase secreta', probar: '¡Es esta!', escribe: 'Escríbela', no: 'esa', sacas: '¡La sacarás con las filas!' }
    : view.sheets ? { es: 'El mensaje secreto', de: 'Mensaje secreto', aqui: 'la palabra secreta', probar: '¡Es esto!', escribe: 'Escríbelo', no: 'eso', sacas: '¡Lo sacarás con las filas!' }
      : { es: 'Palabra secreta', de: 'Palabra secreta', aqui: 'la palabra secreta', probar: '¡Es esta!', escribe: 'Escríbela', no: 'esa', sacas: '¡La sacarás con las filas!' };
  let secreta = null;                   // { cells, i } mientras se escribe la palabra secreta
  let pausa = null, notaT = 0;          // lectura de la curiosidad antes de pasar de fila · aviso corto
  const offs = [];

  /* ───────── piezas ───────── */
  const art = boardArt(view, { row: 0, cell: 0, drafts, players, secret: LA.aqui, onPick: tocar, onSheet: irHoja });
  const clue = clueArt({ row: 0, len: view.rows[0].len, clue: view.rows[0].clue, map: o.map, onListen: () => escuchar(true) });
  const kb = keyboardArt({ onKey: tecla });
  const aviso = h('div.sr-only', { role: 'status', aria: { live: 'polite', atomic: 'true' } });
  const nota = h('p.cru-nota', { hidden: true, aria: { hidden: 'true' } });
  const ficha = h('div.cru-pista__fichas');
  const papel = clue.el.querySelector('.cru-pista__papel');
  papel.append(nota, ficha);
  const marco = clue.el.querySelector('.cru-pista__marco');
  const adivina = hacerAdivina();
  const hueco = h('div.cru-hueco', o.helps ?? null);
  const el = h('div.cru-partida', o.map ? stageEl(o.map, { zone: o.zone ?? 1 }) : null, o.header ?? h('div.cru-cabecera.es-vacia'), art.el, clue.el, adivina.el, hueco, kb.el, aviso);
  if (o.map) applyMapPalette(el, o.map);
  // el remate de la columna también abre el intento de la secreta
  offs.push(escucha(art.tray, 'click', (e) => { if (e.target.closest('.cru-columna')) askSecret(); }));
  const ampliar = () => { const { image } = view.rows[sel.row]; if (image) openPicture({ ...image, alt: 'Dibujo de la pista' }); };
  offs.push(escucha(marco, 'click', ampliar));
  offs.push(escucha(marco, 'keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); ampliar(); } }));
  offs.push(escucha(papel, 'click', (e) => { if (pausa && !e.target.closest('button, .cru-pista__marco')) seguir(); }));

  function escucha(target, tipo, fn, opts) { target.addEventListener(tipo, fn, opts); return () => target.removeEventListener(tipo, fn, opts); }

  /* ───────── utilidades ───────── */
  const fila = (r) => view.rows[r];
  const letraEn = (r, c) => fila(r).cells[c] ?? drafts[r]?.[c] ?? null;
  const llena = (r) => fila(r).cells.every((_, c) => letraEn(r, c));
  const vacia = (r, desde = 0) => { const n = fila(r).len; for (let k = 0; k < n; k++) { const c = (desde + k) % n; if (!letraEn(r, c)) return c; } return -1; };
  /** Siguiente fila sin hacer (y sin estar comprobándose), dando la vuelta. */
  function pendiente(desde, paso = 1) {
    const n = view.rows.length;
    for (let k = 1; k <= n; k++) { const r = (desde + paso * k + n * k) % n; if (!fila(r).done && enCurso.get(r) !== 'mira') return r; }
    return -1;
  }
  const decir = (texto) => { aviso.textContent = ''; setTimeout(() => { if (vivo) aviso.textContent = texto; }, 60); };
  function avisar(texto, { tono = 'info', ms = 3600, voz = true } = {}) {
    clearTimeout(notaT);
    nota.textContent = texto; nota.className = `cru-nota es-${tono}`; nota.hidden = false;
    if (!reducedMotion()) animate(nota, [{ transform: 'translateY(60%) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'back', fill: 'none' });
    if (ms) notaT = setTimeout(callar, ms);
    if (voz) decir(texto);
  }
  const callar = () => { clearTimeout(notaT); nota.hidden = true; };
  const dejarHablar = () => { if (!nota.classList.contains('es-guia')) callar(); };      // un aviso es de su fila; lo que dice el guía, no
  /** El guía elegido comenta algo desde la tarjeta (Lumi, no: ahí nunca ha hablado). No tapa un aviso ni se lee en voz alta. */
  function comentar(momento) {
    if (el.querySelector('.cruc-guia--una')) return;      // ya está diciendo otra cosa: de una en una
    const texto = nota.hidden || nota.classList.contains('es-guia') ? line(momento) : '';
    if (!texto) return;
    if (secreta) adivina.el.querySelector('.cru-pista__papel').append(nota);
    avisar(texto, { tono: 'guia', ms: 2800, voz: false });
  }
  const guardar = () => o.onDraft?.(Object.fromEntries(Object.entries(drafts).filter(([, d]) => d?.some(Boolean))));
  const enTablero = () => { const a = document.activeElement; return !a || a === document.body || a.id === 'view' || el === a || art.tray.contains(a); };
  /** ¿El foco está en un botón de fuera del tablero? Entonces Intro, espacio y tabulador son suyos. */
  const enBoton = () => !enTablero() && document.activeElement.matches?.('button, a, input, select, textarea, [role="button"]');
  /** Escribir es del tablero: si el foco se había quedado en un botón, vuelve a la casilla y el Intro que venga detrás comprueba la palabra. */
  const alTablero = (fn) => () => { if (enBoton()) { document.activeElement.blur(); enfocar(); } return fn(); };
  const enfocar = () => { if (enTablero() && !soloVer) (secreta ? art.cellEl(secreta.i, view.col - fila(secreta.i).start) : art.cellEl(sel.row, sel.cell))?.focus({ preventScroll: true }); };

  /* ───────── pintar ───────── */
  let abiertas = 0, aciertos = 0;       // pistas abiertas y filas acertadas: el guía comenta algunas, no todas
  let hojaVista = 0;                    // la que se mira cuando no se escribe
  function pintar() {
    const mezcla = secreta ? view.rows.map((r, i) => { const d = [...(drafts[i] ?? Array(r.len).fill(null))]; d[view.col - r.start] = secreta.cells[i]; return d; }) : drafts;
    art.update(view, { row: secreta || soloVer ? -1 : sel.row, cell: secreta || soloVer ? -1 : sel.cell, drafts: mezcla, players, sheet: secreta ? art.sheetOf(secreta.i) : hojaVista, look: secreta?.i });
    hojaVista = art.sheet;
    art.tray.classList.toggle('es-adivinando', !!secreta);
    view.rows.forEach((r, i) => {
      const f = art.cellEl(i, 0).parentElement, estado = enCurso.get(i);
      f.classList.toggle('es-mirando', estado === 'mira'); f.classList.toggle('es-esperando', estado === 'espera');
      if (secreta) art.cellEl(i, view.col - r.start).classList.toggle('es-cursor', i === secreta.i);
      const quien = [...miradas].find(([, x]) => x === i)?.[0], p = quien && players?.[quien];
      let tira = f.querySelector('.cru-mirada');
      if (!p || r.done) tira?.remove();
      else { if (!tira) f.append(tira = h('span.cru-mirada', { aria: { hidden: 'true' } })); tira.textContent = p.name; tira.style.setProperty('--quien', p.color ?? '#FFD23F'); }
    });
    kb.update(secreta || fila(sel.row).done ? [] : fila(sel.row).removed);
    if (secreta) adivina.poner();
  }
  function pintarPista({ mood } = {}) {
    const r = fila(sel.row);
    clue.update({ row: sel.row, len: r.len, clue: r.clue, image: r.image, done: r.done, word: r.word, fact: r.fact, mood });
    if (r.image) { marco.setAttribute('role', 'button'); marco.setAttribute('aria-label', 'Ver el dibujo en grande'); marco.tabIndex = 0; } else marco.removeAttribute('tabindex');
    const chapas = [];
    if (pausa && !pausa.corta) chapas.push(h('button.cru-chapita.es-seguir', { type: 'button', style: { '--ms': `${pausa.ms}ms` }, 'on:click': seguir }, h('span', 'Seguir')));
    else if (!r.done && !soloVer && ((o.onOtherClue && dificil) || atascada.has(sel.row))) {
      if (o.onOtherClue) chapas.push(h('button.cru-chapita', { type: 'button', 'on:click': () => { sfx.play('click'); o.onOtherClue(sel.row); } }, h('span', 'Otra pista')));
      if (atascada.has(sel.row) && pendiente(sel.row) !== sel.row) chapas.unshift(h('button.cru-chapita.es-luego', { type: 'button', 'on:click': () => { atascada.delete(sel.row); tecla('Tab'); } }, h('span', 'Para luego')));
    }
    ficha.replaceChildren(...chapas);
  }
  function escuchar(force) {
    const r = fila(sel.row), antes = !force && !r.done && ctx.tts?.enabled ? o.leadIn?.() : null;
    ctx.tts?.speak(r.done ? `${(r.word ?? '').toLowerCase()}. ${r.fact ?? r.clue}` : `${antes ? `${antes} ` : ''}${r.clue}. ${letras(r.len)}.`, { force, onEnd: pausa?.voz });
  }

  /* ───────── elegir fila ───────── */
  function elegir(row, cell = null, { hablar = true } = {}) {
    pararPausa();
    const otra = row !== sel.row, antes = art.sheet;
    sel = { row, cell: cell ?? Math.max(0, vacia(row)) };
    if (secreta) cerrarSecreta(false);
    pintar(); pintarPista(); enfocar();
    if (otra) { dejarHablar(); o.onSelect?.(row); if (hablar) escuchar(false); }
    if (art.sheet !== antes) decir(`Hoja ${art.sheet + 1} de ${art.sheets.length}`);
  }
  /** Otra hoja del mensaje: a la primera fila que le falte. Mirando se puede pasear por todas; escribiendo, el cursor va detrás. */
  function irHoja(i) {
    if (i === art.sheet || bloqueado) return;
    const { from, to } = art.sheets[i], suyas = view.rows.map((_, r) => r).slice(from, to);
    cruSfx.play('pagina');
    if (soloVer) { hojaVista = i; pintar(); return; }
    if (secreta) { const falta = suyas.find((r) => !view.secret.letters[r] && !secreta.cells[r]) ?? suyas.find((r) => !view.secret.letters[r]); if (falta != null) secreta.i = falta; pintar(); enfocar(); return; }
    elegir(suyas.find((r) => !fila(r).done) ?? from);
  }
  const otraHoja = (paso) => () => { const i = art.sheet + paso; if (art.sheets[i]) irHoja(i); };
  function tocar(row, cell) {
    if (bloqueado) return;
    if (secreta && view.rows[row].start + cell === view.col && !view.secret.letters[row]) { secreta.i = row; pintar(); enfocar(); return; }
    const otra = row !== sel.row;
    if (otra) cruSfx.play('pagina');
    elegir(row, cell);
    if (otra && !fila(row).done && !(++abiertas % 3)) comentar('clue');
  }
  /** Fila hecha: se queda un momento para leer la palabra (y su curiosidad, si la trae) y pasa a la siguiente. */
  function pausar(row) {
    pararPausa();
    if (view.done || pendiente(row) < 0) { pintarPista({ mood: 'happy' }); return; }
    const dato = fila(row).fact, ms = dato ? tiempoDato(dato) : 900;
    pausa = { t: setTimeout(seguir, ms), ms, voz: null, corta: !dato };
    if (dato) {
      cruSfx.play('dato', { delay: 0.55 });
      // si se lee en voz alta, espera a que acabe
      if (ctx.tts?.enabled) { const mia = pausa; clearTimeout(pausa.t); pausa.voz = () => { if (pausa === mia) { clearTimeout(mia.t); mia.t = setTimeout(seguir, 700); } }; pausa.t = setTimeout(seguir, ms * 2); escuchar(false); }
    }
    pintarPista({ mood: 'happy' });
  }
  function pararPausa() { if (pausa) { clearTimeout(pausa.t); pausa = null; } }
  function seguir() {
    if (!vivo) return;
    pararPausa();
    const r = pendiente(sel.row);
    if (r >= 0) { elegir(r); vaciarCola(); } else pintarPista();
  }

  /* ───────── escribir ───────── */
  function tecla(k) {
    if (bloqueado || soloVer) return;
    if (k === 'Tab') { sfx.play('click'); if (secreta) cerrarSecreta(); else if (pausa) seguir(); else { const r = pendiente(sel.row); if (r >= 0) elegir(r); } return; }
    if (k === 'Backspace') borrar(); else letra(k);
  }
  function letra(l) {
    if (!isLetter(l) || bloqueado || soloVer) return;
    kb.press(l);
    if (secreta) { letraSecreta(l); return; }
    const estado = enCurso.get(sel.row);
    if (estado === 'mira' || estado === 'mal') { if (cola.length < 10) cola.push(l); return; }
    if (estado === 'espera') { mandar(sel.row); return; }
    if (fila(sel.row).done) { if (pendiente(sel.row) >= 0) { cola.push(l); seguir(); } return; }     // ya es de la fila siguiente
    const { row } = sel, r = fila(row);
    if (r.removed.includes(l)) { cruSfx.play('casi'); avisar(`La ${l} no está en esta palabra`); return; }
    let { cell } = sel;
    if (r.cells[cell]) { cell = vacia(row, cell); if (cell < 0) return; }
    (drafts[row] ??= Array(r.len).fill(null))[cell] = l;
    cruSfx.play('ficha', { i: r.start + cell });
    const libre = vacia(row, cell + 1);
    if (libre < 0) { sel.cell = cell; mandar(row); } else { sel.cell = libre; pintar(); enfocar(); }
    guardar();
  }
  function borrar() {
    if (secreta) { borrarSecreta(); return; }
    const { row } = sel, r = fila(row), estado = enCurso.get(row);
    if (cola.length) { cola.pop(); return; }
    if (r.done || estado === 'mira' || estado === 'mal') return;
    if (estado === 'espera') { olvidarEspera(row); }
    const d = drafts[row]; let { cell } = sel;
    if (!d?.[cell]) { let c = cell - 1; while (c >= 0 && r.cells[c]) c--; if (c < 0) { if (!d?.some(Boolean)) return; c = d.findLastIndex(Boolean); } cell = c; }
    if (d?.[cell]) { d[cell] = null; cruSfx.play('borrar'); kb.press('Backspace'); }
    sel.cell = cell; pintar(); enfocar(); guardar();
  }
  function mover(dc, dr) {
    if (bloqueado || soloVer) return;
    if (secreta) { const n = view.rows.length; let i = secreta.i; do i = (i + (dr || dc) + n) % n; while (view.secret.letters[i] && i !== secreta.i); secreta.i = i; pintar(); enfocar(); return; }
    if (dr) { const n = view.rows.length, row = (sel.row + dr + n) % n, col = fila(sel.row).start + sel.cell, f = fila(row); elegir(row, Math.min(f.len - 1, Math.max(0, col - f.start))); return; }
    const c = sel.cell + dc;
    if (c < 0 || c >= fila(sel.row).len) return;
    sel.cell = c; pintar(); enfocar();
  }
  function intro() {
    if (enBoton()) return false;
    if (bloqueado || soloVer) return undefined;
    if (secreta) { probarSecreta(); return undefined; }
    if (pausa) { seguir(); return undefined; }
    const { row } = sel;
    if (fila(row).done) { tecla('Tab'); return undefined; }
    if (enCurso.get(row) === 'espera') { mandar(row); return undefined; }
    if (enCurso.has(row)) return undefined;
    if (llena(row)) { mandar(row); return undefined; }
    const faltan = fila(row).cells.filter((_, c) => !letraEn(row, c)).length;
    avisar(`Te ${faltan === 1 ? 'falta 1 letra' : `faltan ${faltan} letras`}`);
    return undefined;
  }
  function tabula(paso) {
    if (enBoton() || bloqueado || soloVer || secreta) return false;
    // de arriba abajo, y al salir de la última el tabulador sigue hacia la pista y los botones
    for (let r = sel.row + paso; r >= 0 && r < view.rows.length; r += paso) if (!fila(r).done) { elegir(r); return undefined; }
    return false;
  }

  /* ───────── comprobar ───────── */
  const palabra = (r) => fila(r).cells.map((_, c) => letraEn(r, c)).join('');
  const esperas = new Map();
  function olvidarEspera(r) { clearTimeout(esperas.get(r)?.t); esperas.delete(r); enCurso.delete(r); }
  async function mandar(r) {
    if (enCurso.get(r) === 'mira' || !llena(r)) return;
    const veces = esperas.get(r)?.veces ?? 0;
    clearTimeout(esperas.get(r)?.t);
    enCurso.set(r, 'mira'); callar(); pintar(); enfocar();
    try {
      await o.onWord(r, palabra(r));
      esperas.delete(r);
      if (enCurso.get(r) === 'mira') { enCurso.delete(r); pintar(); }      // quien la usa no ha llamado a update()
    } catch (e) {
      if (!vivo || e?.name === 'AbortError') return;
      if (e?.isNetwork || e?.code === 'rate_limited' || e?.status >= 500) {
        const ms = e.retryAfter ? e.retryAfter * 1000 : Math.min(15000, 1500 * 2 ** Math.min(4, veces));
        enCurso.set(r, 'espera');
        esperas.set(r, { veces: veces + 1, t: setTimeout(() => { if (enCurso.get(r) === 'espera') mandar(r); }, ms) });
        if (veces === 0 || r === sel.row) avisar(e.code === 'rate_limited' ? '¡Vas muy deprisa! Espera un momentito' : 'Sin conexión. Guardo tu palabra y la mando al volver', { tono: 'espera', ms: 0, voz: veces === 0 });
      } else { enCurso.delete(r); avisar(e?.message ?? 'Algo no ha salido bien. Prueba otra vez', { tono: 'mal' }); }
      pintar();
    }
  }
  offs.push(escucha(window, 'tg:online', () => { for (const r of [...esperas.keys()]) if (enCurso.get(r) === 'espera') mandar(r); }));
  function vaciarCola() { const mias = cola.splice(0); for (const l of mias) letra(l); }

  /**
   * Vista nueva (y qué la ha causado). Repinta y anima lo que ha cambiado: filas acertadas, letras destapadas, fallo.
   * @returns {Promise<void>} cuando terminan las animaciones
   */
  async function update(given, outcome = null) {
    if (!vivo) return;
    const next = withSecret(given);
    const antes = view, distinto = next.rows.length !== antes.rows.length || next.rows.some((r, i) => r.len !== antes.rows[i].len || r.start !== antes.rows[i].start);
    view = next;
    if (distinto) { for (const r of Object.keys(drafts)) delete drafts[r]; enCurso.clear(); secreta = null; sel = primera(); pintar(); pintarPista(); return; }
    const r = outcome?.row, mia = outcome?.type === 'word' && enCurso.get(r) === 'mira';
    const nuevas = next.rows.map((x, i) => i).filter((i) => next.rows[i].done && !antes.rows[i].done);
    const destapadas = next.rows.flatMap((x, i) => (x.done ? [] : x.cells.map((l, c) => (l && !antes.rows[i].cells[c] ? [i, c] : null)).filter(Boolean)));
    const adivinada = next.secret.known && !antes.secret.known;
    for (const i of nuevas) { delete drafts[i]; if (enCurso.has(i)) olvidarEspera(i); }
    for (const [i, c] of destapadas) if (drafts[i] && !(mia && i === r)) drafts[i][c] = null;
    const trabajos = [];

    if (mia && outcome.status === 'wrong') {
      const d = drafts[r] ?? [], malas = next.rows[r].cells.map((l, c) => (l ? null : c)).filter((c) => c !== null && d[c]);
      next.rows[r].cells.forEach((l, c) => { if (l && d.length) d[c] = null; });
      cola.length = 0; enCurso.set(r, 'mal'); pintar(); cruSfx.play('casi');
      const buenas = next.rows[r].cells.filter(Boolean).length;
      avisar(buenas === 0 ? 'No es esa. ¡Prueba otra!' : `¡Casi! ${buenas === 1 ? '1 letra está' : `${buenas} letras están`} en su sitio`, { tono: 'casi', ms: 4200 });
      trabajos.push(art.wrongRow(r, malas).then(() => { if (!vivo) return; delete drafts[r]; enCurso.delete(r); if (sel.row === r) sel.cell = Math.max(0, vacia(r)); pintar(); enfocar(); guardar(); if (sel.row === r) vaciarCola(); }));
    } else {
      if (mia) { enCurso.delete(r); esperas.delete(r); }
      if (secreta && (adivinada || next.secret.known)) {
        secreta = null; adivina.cerrar(); o.onSecretMode?.(false);
        // se abrió desde una fila ya hecha: se sigue por la primera que falte, no en una donde no hay nada que escribir
        if (fila(sel.row).done && !nuevas.includes(sel.row)) { const p = pendiente(sel.row); if (p >= 0) { sel = { row: p, cell: Math.max(0, vacia(p)) }; o.onSelect?.(p); } }
      }
      if (fila(sel.row).done === false && fila(sel.row).cells[sel.cell]) { const c = vacia(sel.row, sel.cell); if (c >= 0) sel.cell = c; }
      pintar();
      nuevas.forEach((i, k) => {
        if (fila(i).by !== 'lumi' || k) { if (!adivinada) cruSfx.play('fila', { n: fila(i).len }); }
        trabajos.push(art.rightRow(i));
      });
      if (nuevas.length) { decir(nuevas.map((i) => `${quienHizo(i)}: ${fila(i).word}.`).join(' ')); dejarHablar(); if (mia && !adivinada && !next.done && fila(r).by !== 'lumi' && aciertos++ % 2 === 0) comentar('correct'); }
      if (!nuevas.includes(sel.row)) pintarPista();
      // la Llave puede destapar una letra de otra hoja: se va a verla
      if (destapadas.length && !adivinada && !secreta && !nuevas.length && !soloVer && destapadas.every(([i]) => art.sheetOf(i) !== art.sheet)) elegir(destapadas[0][0], null, { hablar: false });
      for (const [i, c] of destapadas) brillar(art.cellEl(i, c));
      if (destapadas.length && !adivinada) decir(destapadas.map(([i, c]) => `Fila ${i + 1}, letra ${c + 1}: ${fila(i).cells[c]}.`).join(' '));
      if (nuevas.includes(sel.row)) { pausar(sel.row); if (cola.length) trabajos.push(wait(260).then(() => { if (vivo && cola.length) seguir(); })); enfocar(); }
      guardar();
    }
    if (outcome?.type === 'secret') {
      if (outcome.status === 'wrong' && secreta) falloSecreta();
      else if (outcome.status === 'spent') { cerrarSecreta(); avisar(`No quedan intentos. ${LA.sacas}`); }
    }
    // con una letra recién destapada puede quedar completa una fila a medio escribir
    view.rows.forEach((x, i) => { if (!x.done && !enCurso.has(i) && drafts[i]?.some(Boolean) && llena(i)) mandar(i); });
    await Promise.all(trabajos);
  }
  const quienHizo = (i) => { const { by } = fila(i); return players?.[by] ? players[by].name : by === 'lumi' ? `La ha dicho ${guideName()}` : '¡Bien!'; };
  function brillar(celda) {
    if (!celda || reducedMotion()) return;
    const luz = h('span.cru-brillo', { aria: { hidden: 'true' } }); celda.append(luz);
    animate(luz, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.5)', opacity: 1, offset: 0.35 }, { transform: 'scale(2.3)', opacity: 0 }], { duration: 620 }).finished.then(() => luz.remove());
  }

  /* ───────── la palabra secreta ───────── */
  function hacerAdivina() {
    const cabeza = h('p.cru-pista__fila'), texto = h('p.cru-pista__texto'), va = h('p.cru-adivina__va', { hidden: true, aria: { hidden: 'true' } });
    const probar = Button({ label: LA.probar, size: 'sm', variant: 'primary', sound: false, onClick: () => { probarSecreta(); } });
    const volver = Button({ label: 'Volver', size: 'sm', variant: 'ghost', class: 'cru-adivina__volver', sound: 'back', onClick: () => { cerrarSecreta(); } });
    const caja = h('section.cru-pista.cru-adivina', { hidden: true, aria: { label: `Adivinar ${LA.aqui}` } },
      h('div.cru-pista__lumi', { aria: { hidden: 'true' } }, guideMapEl(o.map, { size: null, mood: 'think', animated: false })),
      h('div.cru-pista__papel', h('div.cru-pista__cuerpo', cabeza, texto, va, h('div.cru-adivina__botones', volver, probar))));
    const poner = () => {
      const { len, triesLeft } = view.secret, premio = o.secretPrize?.() ?? 0, n = wordCount(view);
      cabeza.replaceChildren(h('b', LA.es), ` · ${view.sheets ? `${n} ${n === 1 ? 'palabra' : 'palabras'}` : letras(len)}`);
      texto.textContent = `${LA.escribe} en la columna dorada. ${triesLeft === 1 ? 'Te queda 1 intento' : `Te quedan ${triesLeft} intentos`}${premio ? ` y ganas ${premio} monedas` : ''}.`;
      // en hojas solo se ve la mitad: aquí se lee entera, con lo que ya se sabe y lo que se va escribiendo
      const hojas = sheetsOf(view), palabras = [];
      if (hojas.length > 1) for (const [k, hoja] of hojas.entries()) for (const [j, w] of hoja.words.entries()) { const suyas = view.rows.slice(w.from, w.from + w.len).map((_, i) => w.from + i); if (!j && k && hoja.cut) palabras.at(-1).push(...suyas); else palabras.push(suyas); }
      va.hidden = !palabras.length;
      va.replaceChildren(...palabras.map((filas) => h('span', filas.map((i) => h('i', { class: { 'es-aqui': i === secreta?.i } }, view.secret.letters[i] ?? secreta?.cells[i] ?? '')))));
      probar.setDisabled(!secreta?.cells.every((l, i) => l || view.secret.letters[i]));
    };
    return { el: caja, poner, abrir() { caja.hidden = false; clue.el.hidden = true; }, cerrar() { caja.hidden = true; clue.el.hidden = false; papel.append(nota); } };
  }
  const huecoSecreta = (desde = 0) => { const n = view.rows.length; for (let k = 0; k < n; k++) { const i = (desde + k) % n; if (!view.secret.letters[i] && !secreta.cells[i]) return i; } return -1; };
  /** Abre el intento de la secreta: se escribe de arriba abajo en la columna dorada. */
  function askSecret() {
    if (secreta || bloqueado || soloVer || view.secret.none || view.secret.known || !o.onSecret) return false;
    if (view.secret.triesLeft <= 0) { avisar(`No quedan intentos. ${LA.sacas}`); return false; }
    pararPausa(); callar(); cola.length = 0;
    secreta = { cells: view.rows.map(() => null), i: 0, mirando: false };
    secreta.i = Math.max(0, huecoSecreta());
    if (el.contains(document.activeElement)) document.activeElement.blur();       // ahora se escribe: el foco no se queda en «¡Ya la sé!»
    sfx.play('select'); adivina.abrir(); pintar(); enfocar(); o.onSecretMode?.(true);
    decir(`${LA.de} de ${letras(view.secret.len)}. ${LA.escribe} y pulsa Intro. Te quedan ${view.secret.triesLeft} intentos.`);
    comentar('secret');
    return true;
  }
  function cerrarSecreta(repinta = true) {
    if (!secreta) return;
    secreta = null; adivina.cerrar(); o.onSecretMode?.(false);
    if (repinta) { if (fila(sel.row).done) { const r = pendiente(sel.row); if (r >= 0) sel = { row: r, cell: Math.max(0, vacia(r)) }; } pintar(); pintarPista(); enfocar(); }
  }
  function letraSecreta(l) {
    if (secreta.mirando) return;
    if (view.secret.letters[secreta.i]) secreta.i = Math.max(0, huecoSecreta(secreta.i));
    secreta.cells[secreta.i] = l; cruSfx.play('ficha', { i: secreta.i + 3 });
    const libre = huecoSecreta(secreta.i + 1); if (libre >= 0) secreta.i = libre;
    pintar(); enfocar();
  }
  function borrarSecreta() {
    if (secreta.mirando) return;
    let { i } = secreta;
    if (!secreta.cells[i]) { i -= 1; while (i >= 0 && !secreta.cells[i]) i--; if (i < 0) i = secreta.cells.findLastIndex(Boolean); if (i < 0) return; }
    secreta.cells[i] = null; secreta.i = i; cruSfx.play('borrar');
    pintar(); enfocar();
  }
  async function probarSecreta() {
    if (!secreta || secreta.mirando) return;
    const word = view.secret.letters.map((l, i) => l ?? secreta.cells[i] ?? '').join('');
    if (word.length < view.secret.len) { sfx.play('error'); decir('Faltan letras'); return; }
    const mia = secreta; mia.mirando = true; art.tray.classList.add('es-mirando-secreta');
    try { await o.onSecret(word); } catch (e) {
      if (!vivo || e?.name === 'AbortError') return;
      if (secreta === mia) { cerrarSecreta(); avisar(e?.isNetwork ? 'Sin conexión. Inténtalo en un momento' : e?.message ?? 'Prueba otra vez', { tono: 'espera' }); }
    } finally { mia.mirando = false; art.tray.classList.remove('es-mirando-secreta'); }
  }
  function falloSecreta() {
    cruSfx.play('casi');
    const quedan = view.secret.triesLeft;
    view.rows.forEach((r, i) => { const f = art.cellEl(i, view.col - r.start).querySelector('.cru-ficha--puesta'); if (f) f.className = 'cru-ficha cru-ficha--mal'; });
    if (!reducedMotion()) for (const col of art.tray.querySelectorAll('.cru-columna')) animate(col, [0, -6, 6, -5, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 420, fill: 'none' });
    decir(`No es ${LA.no}. ${quedan ? `Te quedan ${quedan} intentos` : 'No quedan intentos'}`);
    const mia = secreta;
    setTimeout(() => {
      if (!vivo || secreta !== mia) return;
      if (!quedan) { cerrarSecreta(); avisar(`No era ${LA.no}. ${LA.sacas}`, { voz: false }); return; }
      view.rows.forEach((r, i) => { art.cellEl(i, view.col - r.start).dataset.v = ''; });
      secreta.cells.fill(null); secreta.i = Math.max(0, huecoSecreta()); pintar(); enfocar();
    }, reducedMotion() ? 700 : 850);
  }

  /* ───────── teclados ───────── */
  // En pantalla se escribe al APOYAR el dedo, no al levantarlo: con dos pulgares, el segundo toque no da «click» y se perdería.
  const armadas = new Set();
  let repite = 0;
  const soltar = () => { clearTimeout(repite); repite = 0; };
  offs.push(escucha(kb.el, 'pointerdown', (e) => {
    const b = e.target.closest('.cru-tecla');
    if (!b || b.disabled || e.button > 0) return;
    armadas.add(b); b.click();
    if (b.classList.contains('es-borrar')) { soltar(); const otra = (ms) => { repite = setTimeout(() => { borrar(); otra(90); }, ms); }; otra(480); }
  }));
  for (const t of ['pointerup', 'pointercancel', 'blur']) offs.push(escucha(window, t, soltar));
  offs.push(escucha(kb.el, 'click', (e) => { const b = e.target.closest('.cru-tecla'); if (b && e.isTrusted && armadas.delete(b) && e.detail > 0) { e.stopPropagation(); e.preventDefault(); } }, true));
  // Con el ratón o el dedo el foco se queda en la casilla: si no, Intro y espacio repetirían la última ayuda. Con el tabulador se llega igual.
  offs.push(escucha(el, 'mousedown', (e) => { if (e.target.closest('button, [role="button"]') && !art.tray.contains(e.target)) e.preventDefault(); }));
  kb.el.querySelector('[aria-label="Borrar"]')?.classList.add('es-borrar');

  const mapa = {};
  for (const l of [...LETTERS, ...'ÁÀÂÄÉÈÊËÍÌÎÏÓÒÔÖÚÙÛÜ']) mapa[l.toLowerCase()] = alTablero(() => letra(onlyLetters(l)));
  Object.assign(mapa, { PageDown: otraHoja(1), PageUp: otraHoja(-1), Enter: intro, Tab: () => tabula(1), 'shift+Tab': () => tabula(-1), Home: () => { if (!secreta) { sel.cell = 0; pintar(); enfocar(); } }, End: () => { if (!secreta) { sel.cell = fila(sel.row).len - 1; pintar(); enfocar(); } },
    ' ': () => { if (enBoton()) return false; sfx.play('click'); escuchar(true); return undefined; } });
  offs.push(ctx.keys(mapa), ctx.keys({ Backspace: alTablero(borrar), Delete: alTablero(borrar), ArrowLeft: alTablero(() => mover(-1, 0)), ArrowRight: alTablero(() => mover(1, 0)), ArrowUp: alTablero(() => mover(0, -1)), ArrowDown: alTablero(() => mover(0, 1)) }, { repeat: true }));

  /* ───────── arranque ───────── */
  function primera() {
    const conAlgo = view.rows.findIndex((r, i) => !r.done && drafts[i]?.some(Boolean)), row = conAlgo >= 0 ? conAlgo : Math.max(0, view.rows.findIndex((r) => !r.done));
    return { row, cell: Math.max(0, vacia(row)) };
  }
  for (const [i, d] of Object.entries(o.drafts ?? {})) {
    const r = view.rows[i];
    if (r && !r.done && Array.isArray(d) && d.length === r.len) drafts[i] = d.map((l, c) => (r.cells[c] || !isLetter(l) ? null : l));
  }
  el.classList.toggle('es-solo-ver', soloVer);
  sel = primera(); pintar(); pintarPista();

  const api = {
    el,
    /** Piezas de dibujo, para lo que cada pantalla quiera animar (secretRects, cellEl…). */
    art,
    clueEl: clue.el,
    update,
    get view() { return view; },
    get selected() { return { row: sel.row, cell: sel.cell }; },
    get drafts() { return drafts; },
    /** ¿Hay palabras esperando a la red? */
    get waiting() { return esperas.size > 0; },
    get guessing() { return !!secreta; },
    select: (row) => elegir(row),
    /** Pone el foco en la casilla elegida y, con la voz encendida, lee la pista. Para onShow(). */
    start() { try { (art.cellEl(sel.row, sel.cell))?.focus({ preventScroll: true }); } catch { /* */ } if (!soloVer) { escuchar(false); if (!abiertas) { abiertas = 1; comentar('clue'); } } },
    setFocus(player, row) { if (row == null) miradas.delete(player); else miradas.set(player, row); pintar(); },
    setPlayers(next) { players = next; pintar(); },
    setBusy(on) { bloqueado = !!on; el.classList.toggle('es-bloqueado', bloqueado); if (on) pararPausa(); },
    /** 'easy' | 'hard': con 'hard' (y onOtherClue) se ofrece «Otra pista». */
    setClues(level) { dificil = level === 'hard'; pintarPista(); },
    /** Lumi echa una mano en una fila que se resiste: «Otra pista» o «Para luego». */
    offer(row) { atascada.add(row); if (row === sel.row) { pintarPista({ mood: 'think' }); const suya = o.onOtherClue ? line('stuck') : ''; avisar(suya || (o.onOtherClue ? '¿Otra pista, o la dejas para luego?' : '¿La dejas para luego?'), { tono: suya ? 'guia' : 'info', ms: 4200 }); } },
    /** Repinta la pista con un texto nuevo para esa fila (lo cambia quien la usa, en su vista). */
    refresh(next) { view = withSecret(next); pintar(); pintarPista(); },
    askSecret, closeSecret: () => cerrarSecreta(),
    /** El guía elegido dice algo de ese momento ('word', 'clue'…, docs/GUIAS.md §9). Con Lumi, nada. */
    comment: comentar,
    /** Aviso corto junto a la pista. tono: 'info' | 'casi' | 'mal' | 'espera'; ms 0 = hasta el siguiente. */
    note: avisar,
    say: decir,
    /** Cambia lo que hay en el hueco de las ayudas (al acabar, por ejemplo). */
    setHelps(node) { hueco.replaceChildren(node ?? ''); },
    /** Solo mirar: sin cursor ni teclado, con todas las palabras puestas (y la secreta con sus tildes, si se da). */
    reveal(words = [], secret = null) {
      pararPausa(); soloVer = true; el.classList.add('es-solo-ver');
      const cells = (r, i) => (words[i] ? [...onlyLetters(words[i])] : r.cells);
      view = { ...view, rows: view.rows.map((r, i) => (r.done || !words[i] ? r : { ...r, cells: cells(r, i), done: true, by: 'lumi', word: words[i] })), secret: view.secret.none ? NONE : { ...view.secret, known: view.secret.known || words.length > 0, word: view.secret.word ?? secret } };
      pintar(); pintarPista();
    },
    destroy() { if (!vivo) return; vivo = false; pararPausa(); soltar(); clearTimeout(notaT); for (const { t } of esperas.values()) clearTimeout(t); for (const off of offs) off?.(); },
  };
  ctx.onCleanup?.(api.destroy);
  return api;
}
