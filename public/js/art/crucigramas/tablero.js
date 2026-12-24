// TriviGalaxia · Arte — CRUCIGRAMAS: la partida. Escenario del mapa, tablero de fichas, pista, ayudas, teclado y el descubrimiento de la
// palabra secreta. Son piezas de dibujo: no saben de reglas ni hablan con el servidor. Reciben el `board` de §6.4 y avisan de los toques.
// Estilos: ./tablero.css (CRU_BOARD_CSS). Interfaz: docs/CRUCIGRAMAS.md, «Arte».
import { h, animate, reducedMotion, wait } from '../../core/dom.js';
import { root, P, defs, starD, stroke, spark } from '../core.js';
import { mapInfo, mapSceneEl, mapStampEl, applyMapPalette } from './mapas.js';
import { helpIconEl, lumiMapEl } from './iconos.js';

export const CRU_BOARD_CSS = '/js/art/crucigramas/tablero.css';

/** Estrella suelta de un color, para marcas y remates. */
const estrella = (cls, fill = '#FFD23F', borde = '#A8660A') => { const s = root('0 0 24 24', { cls }); s.append(P(starD(12, 12.6, 10, 4.8), fill, stroke(borde, 1.8))); return s; };

/* ───────── escenario ───────── */

/**
 * Fondo de la partida: la ilustración del mapa, quieta, centrada en la zona que se juega y velada con su color para que se lea lo de encima.
 * @returns {HTMLElement} .cru-escenario (ocupa todo su contenedor, que debe tener position)
 */
export function stageEl(map, { zone = 1 } = {}) {
  const caja = h('div.cru-escenario', { aria: { hidden: 'true' }, style: { '--zona': Math.min(4, Math.max(1, zone)) } });
  applyMapPalette(caja, map);
  if (mapInfo(map)) mapSceneEl(map, { animated: false }).then((escena) => caja.append(escena)).catch(() => { /* sin dibujo queda el color */ });
  return caja;
}

/* ───────── fichas y tablero ───────── */

/**
 * Una ficha suelta. estado: 'puesta' (tecleada) | 'pista' (destapada con ayuda) | 'bien' | 'lumi' (la dijo Lumi) | 'mal' | 'secreta' (dorada)
 */
export function tileEl(letter, estado = 'puesta', { size } = {}) {
  return h('span', { class: ['cru-ficha', `cru-ficha--${estado}`], style: size ? { '--celda': size } : null }, h('span.cru-ficha__letra', letter));
}

/**
 * El tablero. Dibuja el `board` de §6.4 y lo repinta con update(). Las casillas son botones con su nombre para lectores de pantalla.
 * @param {object} board
 * @param {{ row?: number, cell?: number, drafts?: Record<number, string[]>, onPick?: (row, cell) => void, players?: object }} [o]
 *   drafts: lo tecleado y aún sin comprobar, por fila (casillas vacías: null)
 * @returns {{ el, tray, update(board, o?), cellEl(row, cell), rightRow(row): Promise, wrongRow(row, cells?): Promise, secretRects(): DOMRect[] }}
 */
export function boardArt(board, o = {}) {
  let estado = { row: -1, cell: -1, drafts: {}, ...o };
  const tray = h('div.cru-bandeja', { role: 'group', aria: { label: 'Tablero' } });
  const el = h('div.cru-tablero', tray);
  let filas = [];

  function construir() {
    tray.style.setProperty('--cols', board.cols); tray.style.setProperty('--filas', board.rows.length);
    const columna = h('div.cru-columna', { style: { gridColumn: board.col + 1 }, aria: { hidden: 'true' } }, estrella('cru-columna__remate'));
    filas = board.rows.map((r, i) => {
      const celdas = r.cells.map((_, c) => h('button.cru-celda', { type: 'button', class: { 'es-secreta': r.start + c === board.col }, 'on:click': () => o.onPick?.(i, c) }));
      return { el: h('div.cru-fila', { role: 'group', style: { gridRow: i + 1, gridColumn: `${r.start + 1} / span ${r.len}`, '--len': r.len } }, celdas), celdas };
    });
    tray.replaceChildren(columna, ...filas.map((f) => f.el));
  }

  function pintar() {
    tray.classList.toggle('es-descubierta', Boolean(board.secret?.known));
    board.rows.forEach((r, i) => {
      const { el: fila, celdas } = filas[i], elegida = i === estado.row, borrador = estado.drafts?.[i] ?? [];
      fila.className = `cru-fila${r.done ? ` es-hecha es-de-${r.by ?? 'me'}` : ''}${elegida ? ' es-elegida' : ''}`;
      const dueno = r.done && estado.players?.[r.by];
      if (dueno?.color) fila.style.setProperty('--cru-tono', dueno.color); else fila.style.removeProperty('--cru-tono');
      fila.setAttribute('aria-label', `Fila ${i + 1}, ${r.len} letras${r.done ? ', hecha' : ''}`);
      celdas.forEach((celda, c) => {
        const secreta = r.start + c === board.col, fija = r.cells[c], letra = fija ?? borrador[c] ?? null;
        const tipo = !letra ? null : r.done ? (secreta ? 'secreta' : r.by === 'lumi' ? 'lumi' : 'bien') : fija ? (secreta && board.secret?.known ? 'secreta' : 'pista') : 'puesta';
        celda.classList.toggle('es-cursor', elegida && c === estado.cell && !r.done);
        const clave = `${letra ?? ''}|${tipo ?? ''}`;
        if (celda.dataset.v !== clave) {
          celda.dataset.v = clave;
          celda.replaceChildren(letra ? tileEl(letra, tipo) : secreta ? estrella('cru-celda__marca', '#FFE9A8', '#B4780A') : '');
        }
        celda.setAttribute('aria-label', `Fila ${i + 1}, letra ${c + 1} de ${r.len}${secreta ? ', de la palabra secreta' : ''}: ${letra ? `${letra}${tipo === 'pista' ? ', destapada' : ''}` : 'vacía'}`);
        celda.tabIndex = elegida ? 0 : -1;
      });
    });
    if (estado.row < 0 && filas[0]) filas[0].celdas[0].tabIndex = 0;
  }
  construir(); pintar();

  return {
    el, tray,
    update(next, extra = {}) {
      const otro = next && (next.rows.length !== board.rows.length || next.cols !== board.cols || next.rows.some((r, i) => r.len !== board.rows[i].len || r.start !== board.rows[i].start));
      if (next) board = next;
      estado = { ...estado, ...extra };
      if (otro) construir();
      pintar();
    },
    cellEl: (row, cell) => filas[row]?.celdas[cell] ?? null,
    /** Fila acertada: las fichas saltan una tras otra y suelta unas chispas. Llamar después de update(). */
    async rightRow(row) {
      const f = filas[row]; if (!f) return;
      if (reducedMotion()) return;
      f.celdas.forEach((celda, c) => animate(celda.firstElementChild ?? celda, [
        { transform: 'translateY(0) scale(1, 1)' }, { transform: 'translateY(10%) scale(1.1, .82)', offset: 0.2 }, { transform: 'translateY(-34%) scale(.95, 1.08)', offset: 0.5 }, { transform: 'translateY(0) scale(1.06, .92)', offset: 0.8 }, { transform: 'none' },
      ], { duration: 520, delay: c * 55, easing: 'ease-out' }));
      chispas(f.el, 7);
      await wait(520 + f.celdas.length * 55);
    },
    /** Fila mala: tiembla y las letras que sobran (todas o las de `cells`) se ponen rojas. El borrado lo pide quien la usa con update(). */
    async wrongRow(row, cells = null) {
      const f = filas[row]; if (!f) return;
      f.celdas.forEach((celda, c) => { const ficha = celda.querySelector('.cru-ficha--puesta'); if (ficha && (!cells || cells.includes(c))) ficha.className = 'cru-ficha cru-ficha--mal'; });
      if (!reducedMotion()) animate(f.el, [0, -7, 7, -6, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 420, easing: 'ease-in-out' });
      await wait(reducedMotion() ? 700 : 820);
      f.celdas.forEach((celda) => { if (celda.querySelector('.cru-ficha--mal')) celda.dataset.v = ''; });
    },
    /** Dónde está cada casilla de la columna secreta: de ahí salen volando las letras del descubrimiento. */
    secretRects: () => board.rows.map((r, i) => filas[i].celdas[board.col - r.start]?.getBoundingClientRect()).filter(Boolean),
  };
}

function chispas(sobre, n) {
  const caja = h('span.cru-chispas', { aria: { hidden: 'true' } });
  for (let i = 0; i < n; i++) {
    const s = root('0 0 24 24', { cls: 'cru-chispas__una' }); s.append(spark(12, 12, 10, i % 2 ? '#FFF3B8' : '#FFD23F'));
    s.style.left = `${(i + 0.5) / n * 100}%`; caja.append(s);
    const dx = (i % 3 - 1) * 18, dy = -34 - (i * 37 % 30);
    animate(s, [{ transform: 'translate(-50%, -50%) scale(.2)', opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(80deg)`, opacity: 0 }], { duration: 720, delay: i * 45, easing: 'cubic-bezier(.2,.8,.4,1)', fill: 'both' });
  }
  sobre.append(caja); setTimeout(() => caja.remove(), 1300);
}

/* ───────── pista, ayudas y teclado ───────── */

const altavoz = () => { const s = root('0 0 32 32', { cls: 'cru-pista__altavoz' }), t = { stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }; s.append(P('M5 12H10L17 6V26L10 20H5Z', 'currentColor', t), P('M21.5 11.5Q25 16 21.5 20.5M25.5 7.5Q31.5 16 25.5 24.5', null, t)); return s; };

/**
 * La tarjeta de la pista, dicha por Lumi. update() la cambia sin rehacerla.
 * @param {{ row: number, len: number, clue: string, image?: { src, alt }, done?: boolean, word?: string, fact?: string, map?: string, onListen?: () => void }} o
 */
export function clueArt(o) {
  const texto = h('p.cru-pista__texto'), cabeza = h('p.cru-pista__fila'), marco = h('div.cru-pista__marco');
  const oir = h('button.cru-pista__oir', { type: 'button', aria: { label: 'Escuchar la pista' }, 'on:click': () => o.onListen?.() }, altavoz());
  const lumi = h('div.cru-pista__lumi', { aria: { hidden: 'true' } }, lumiMapEl(o.map, { size: null, mood: 'idle', animated: false }));
  const el = h('section.cru-pista', { aria: { live: 'polite' } }, lumi, h('div.cru-pista__papel', h('div.cru-pista__cuerpo', cabeza, texto), marco, oir));
  const update = (n) => {
    o = { ...o, ...n };
    el.classList.toggle('es-hecha', Boolean(o.done)); el.classList.toggle('con-dibujo', Boolean(o.image) && !o.done);
    cabeza.replaceChildren(h('b', `Fila ${o.row + 1}`), ` · ${o.len} letras`);
    texto.textContent = o.done ? (o.fact || o.clue) : o.clue;
    if (o.done && o.word) cabeza.replaceChildren(h('b', o.word));
    el.style.setProperty('--letras', texto.textContent.length);
    marco.replaceChildren(o.image && !o.done ? h('img', { src: o.image.src, alt: o.image.alt ?? '', draggable: 'false' }) : '');
    lumi.firstElementChild.setAttribute('data-mood', o.mood ?? (o.done ? 'happy' : 'idle'));
  };
  update({});
  return { el, update };
}

const AYUDAS = [
  { kind: 'letter', name: 'Linterna', que: 'destapa una letra' }, { kind: 'column', name: 'Llave', que: 'destapa una letra de la palabra secreta' }, { kind: 'sweep', name: 'Escoba', que: 'quita del teclado letras que no están' }, { kind: 'word', name: 'Susurro', que: 'Lumi te dice la palabra' }, { kind: 'secret', name: '¡Ya la sé!', que: 'adivina la palabra secreta' },
];
/**
 * Fila de ayudas y, en dorado, el botón de adivinar la secreta. Cada una enseña cuántas quedan; con 0 no se apaga (enseña «+»): quien la usa
 * abre «Cómo conseguir más».
 * @param {{ counts: Record<string, number>, off?: string[], onHelp: (kind) => void }} o
 * @returns {{ el: HTMLElement, update: (n) => void, earn: (kind, count, from?: DOMRect) => Promise }}   earn: la ayuda ganada vuela a su botón
 */
export function helpsArt(o) {
  const el = h('div.cru-ayudas', { role: 'group', aria: { label: 'Ayudas' } }), botones = {};
  const globo = (kind) => (kind === 'secret' || o.counts?.[kind] == null ? null : o.counts[kind] > 0 ? h('span.cru-ayuda__quedan', String(o.counts[kind])) : h('span.cru-ayuda__quedan.es-cero', '+'));
  const texto = ({ kind, name, que }) => { const n = o.counts?.[kind]; return kind === 'secret' ? 'Ya la sé: adivinar la palabra secreta' : `${name}: ${que}.${n == null ? '' : n > 0 ? ` Te ${n === 1 ? 'queda 1' : `quedan ${n}`}` : ' No te quedan: cómo conseguir más'}`; };
  for (const a of AYUDAS) botones[a.kind] = h('button.cru-ayuda', { type: 'button', class: `cru-ayuda--${a.kind}`, 'on:click': () => o.onHelp?.(a.kind) }, h('span.cru-ayuda__cara', helpIconEl(a.kind, { size: null })), h('span.cru-ayuda__nombre', a.name));
  el.append(...Object.values(botones));
  const update = (n) => {
    o = { ...o, ...n };
    for (const a of AYUDAS) {
      const b = botones[a.kind], cara = b.firstChild, g = globo(a.kind);
      b.disabled = !!o.off?.includes(a.kind); b.setAttribute('aria-label', texto(a));
      b.classList.toggle('es-vacia', o.counts?.[a.kind] === 0);
      cara.querySelector('.cru-ayuda__quedan')?.remove(); if (g) cara.append(g);
    }
  };
  update({});
  return {
    el, update,
    async earn(kind, count, from) {
      const cara = botones[kind].firstChild;
      if (!reducedMotion() && from) {
        const b = cara.getBoundingClientRect(), v = h('span.cru-ayuda__vuela', { aria: { hidden: 'true' } }, helpIconEl(kind, { size: null }));
        cara.append(v);
        const dx = from.left + from.width / 2 - b.left - b.width / 2, dy = from.top + from.height / 2 - b.top - b.height / 2;
        await animate(v, [{ transform: `translate(${dx}px, ${dy}px) scale(.6)`, opacity: 0 }, { transform: `translate(${dx}px, ${dy - 14}px) scale(1.7)`, opacity: 1, offset: 0.3 }, { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 50}px) scale(1.4)`, opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.4,0,.3,1)' }).finished;
        v.remove();
      }
      update({ counts: { ...o.counts, [kind]: count } });
      if (!reducedMotion()) animate(cara, [{ transform: 'none' }, { transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 260 });
    },
  };
}

/**
 * La barra que da ayudas: tantas casillas como crucigramas hacen falta y, al final, la que toca.
 * @param {{ at: number, every: number, next: string }} o   `bar` de GET /api/crosswords/helps
 */
export function helpBarArt({ at, every, next }) {
  const a = AYUDAS.find((x) => x.kind === next), faltan = every - at;
  return h('div.cru-barra', { role: 'img', aria: { label: `${a.name}: te ${faltan === 1 ? 'falta 1 crucigrama' : `faltan ${faltan} crucigramas`}` } },
    h('span.cru-barra__casillas', Array.from({ length: every }, (_, i) => h('i', { class: i < at ? 'es-hecha' : '' }))), h('span.cru-barra__premio', helpIconEl(next, { size: null })),
    h('span.cru-barra__texto', `Termina ${faltan} más y ganas ${next === 'word' ? 'un' : 'una'} ${a.name}`));
}

const FILAS = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM'];
/** Teclado en pantalla. `removed`: letras apagadas por la ayuda. onKey recibe la letra, 'Backspace' o 'Tab' (fila siguiente). */
export function keyboardArt({ removed = [], onKey } = {}) {
  const teclas = new Map();
  const tecla = (l) => { const b = h('button.cru-tecla', { type: 'button', aria: { label: l === 'Ñ' ? 'Eñe' : l }, 'on:click': () => onKey?.(l) }, h('span', l)); teclas.set(l, b); return b; };
  const especial = (cls, clave, label, dibujo) => h('button.cru-tecla', { type: 'button', class: cls, aria: { label }, 'on:click': () => onKey?.(clave) }, dibujo);
  const trazo = (d) => { const s = root('0 0 32 24', { cls: 'cru-tecla__dibujo' }); s.append(P(d, null, { stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); return s; };
  const el = h('div.cru-teclado', { role: 'group', aria: { label: 'Teclado' } },
    h('div.cru-teclado__fila', [...FILAS[0]].map(tecla)), h('div.cru-teclado__fila', [...FILAS[1]].map(tecla)),
    h('div.cru-teclado__fila', especial('cru-tecla--ancha', 'Tab', 'Siguiente fila', trazo('M16 3V19M8 12L16 20L24 12')), [...FILAS[2]].map(tecla), especial('cru-tecla--ancha', 'Backspace', 'Borrar', trazo('M11 3H29V21H11L3 12ZM16 8.5L23 15.5M23 8.5L16 15.5'))));
  const update = (fuera = []) => teclas.forEach((b, l) => { const no = fuera.includes(l); b.classList.toggle('es-quitada', no); b.disabled = no; });
  update(removed);
  return { el, update, press(l) { const b = teclas.get(l); if (b && !reducedMotion()) animate(b, [{ transform: 'none' }, { transform: 'translateY(12%) scale(.94)' }, { transform: 'none' }], { duration: 130 }); } };
}

/* ───────── la palabra secreta ───────── */

/**
 * El gran momento: las letras doradas salen de la columna y forman la palabra, con rayos, estrellas, Lumi y la postal del mapa con su frase.
 * @param {{ word: string, phrase: string, map: string, stars?: number|null, title?: string, from?: DOMRect[], actions?: Node[] }} o
 * @returns {{ el: HTMLElement, play(): Promise<void> }}   el cubre su contenedor; play() se llama con el nodo ya en la página
 */
export function secretRevealArt({ word, phrase, map, stars = null, title = '¡La palabra secreta!', from = [], actions = [] }) {
  const d = defs(), rayos = root('-500 -500 1000 1000', { cls: 'cru-secreta__rayos' });
  const luz = d.rad([[0, '#FFF6CF', 0.95], [0.3, '#FFD96B', 0.6], [0.7, '#FFC23C', 0.2], [1, '#FFC23C', 0]], 0, 0, 500, true);
  rayos.append(d.el, P(Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8, b = a + Math.PI / 17; return `M0 0L${(Math.cos(a) * 500).toFixed(0)} ${(Math.sin(a) * 500).toFixed(0)}L${(Math.cos(b) * 500).toFixed(0)} ${(Math.sin(b) * 500).toFixed(0)}Z`; }).join(''), luz));
  const letras = [...word].map((l, i) => { const t = tileEl(l, 'secreta'); t.style.setProperty('--i', i - (word.length - 1) / 2); return t; });
  const foto = h('div.cru-postal__foto'); mapStampEl(map).then((s) => foto.append(s)).catch(() => {});
  const est = stars == null ? null : h('div.cru-secreta__estrellas', { role: 'img', aria: { label: `${stars} de 3 estrellas` } }, [1, 2, 3].map((n) => estrella(`cru-secreta__estrella${n <= stars ? ' es-ganada' : ''}`, n <= stars ? '#FFD23F' : '#FFFFFF33', n <= stars ? '#A8660A' : '#FFFFFF88')));
  const confeti = h('div.cru-secreta__confeti', { aria: { hidden: 'true' } }, Array.from({ length: 22 }, (_, i) => h('i', { style: { left: `${(i * 47) % 100}%`, '--c': ['#FFD23F', '#FF6B8A', '#5AD1F0', '#7CF5C4', '#FFFFFF'][i % 5], animationDelay: `${(i * 0.31) % 2.4}s`, animationDuration: `${2.6 + (i % 5) * 0.35}s` } })));
  const lumi = h('div.cru-secreta__lumi', { aria: { hidden: 'true' } }, lumiMapEl(map, { size: null, mood: 'celebrate', animated: true }));
  const caja = h('div.cru-postal', foto, h('div.cru-postal__texto', h('p.cru-postal__lugar', mapInfo(map)?.name ?? 'Crucigrama'), h('p.cru-postal__frase', phrase)));
  const cartel = h('h2.cru-secreta__titulo', title);
  const el = h('div.cru-secreta', { role: 'group', aria: { label: `${title} ${word}. ${phrase}` } }, confeti,
    h('div.cru-secreta__centro', cartel, h('div.cru-secreta__palabra', { style: { '--n': word.length }, aria: { hidden: 'true' } }, rayos, letras), est, h('div.cru-secreta__abajo', lumi, caja), h('div.cru-secreta__acciones', actions)));
  applyMapPalette(el, map);
  return {
    el,
    async play() {
      if (reducedMotion()) return;
      const sube = (n, delay, y = 26) => n && animate(n, [{ transform: `translateY(${y}px) scale(.9)`, opacity: 0 }, { transform: 'translateY(-5px) scale(1.03)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 460, delay, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
      // mientras vuelan las letras, lo demás espera quieto: así van finas también en un ordenador modesto
      el.classList.add('es-vuelo');
      animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
      const vuelo = 760, paso = 110, fin = 260 + letras.length * paso + vuelo;
      letras.forEach((t, i) => {
        const a = t.getBoundingClientRect(), b = from[i];
        const dx = b ? b.left + b.width / 2 - a.left - a.width / 2 : 0, dy = b ? b.top + b.height / 2 - a.top - a.height / 2 : -160, e = b ? b.width / a.width : 0.4;
        animate(t, [{ transform: `translate(${dx}px, ${dy}px) scale(${e})`, opacity: b ? 1 : 0 }, { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 90}px) scale(${(1.25 + e) / 2}) rotate(${i % 2 ? 14 : -14}deg)`, opacity: 1, offset: 0.55 }, { transform: 'translateY(8%) scale(1.12, .9)', offset: 0.86 }, { transform: 'none', opacity: 1 }], { duration: vuelo, delay: 260 + i * paso, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'backwards' });
      });
      animate(rayos, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: fin - 260, fill: 'backwards' });
      sube(cartel, 60, -20); sube(lumi, fin + 120); sube(caja, fin + 200);
      est?.childNodes.forEach((n, i) => animate(n, [{ transform: 'scale(0) rotate(-90deg)', opacity: 0 }, { transform: 'scale(1.35) rotate(8deg)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: fin + i * 160, fill: 'backwards' }));
      sube(el.querySelector('.cru-secreta__acciones'), fin + 520);
      await wait(fin); el.classList.remove('es-vuelo'); await wait(700);
    },
  };
}
