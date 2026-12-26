// Clásicos · AJEDREZ · el tablero con el teclado: es UNA parada del tabulador y dentro se va con las flechas, según se ve (docs/AJEDREZ.md §15).
//
//   boardKeys(cells, { order, onPick, onDrop }) → { focus(square, { quiet }), at(), refresh(), destroy() }
//     cells     el contenedor de las 64 casillas (cada una, un botón con data-c="e4")
//     order()   las 64 casillas como se ven, de arriba a la izquierda a abajo a la derecha
//     onPick(square)   Intro o espacio: coger, soltar o mover · onDrop() → true si había algo que soltar (Escape)
//     focus     mueve el foco a una casilla; con `quiet` solo la deja lista para cuando se entre con el tabulador
//     refresh   tras rehacer las casillas (al girar el tablero)
//   dialogKeys(box, { onCancel })   el foco dentro de una ventanita: Tab da la vuelta, las flechas pasan de botón y Escape cancela. Devuelve cómo quitarlo
import { focusables, on } from '/js/core/dom.js';

const STEP = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function boardKeys(cells, { order, onPick, onDrop }) {
  let here = order()[56];
  const cell = (square) => cells.querySelector(`[data-c="${square}"]`);
  function put(square) {
    cells.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
    here = square;
    cell(square)?.setAttribute('tabindex', '0');
  }
  const offs = [
    on(cells, 'focusin', (e) => { const c = e.target.dataset?.c; if (c && c !== here) put(c); }),
    on(cells, 'keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || !e.target.dataset?.c) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) onPick(e.target.dataset.c); return; }
      if (e.key === 'Escape') { if (onDrop()) { e.preventDefault(); e.stopPropagation(); } return; }
      const list = order(), n = list.indexOf(here);
      let x = n % 8, y = n >> 3;
      if (STEP[e.key]) { x += STEP[e.key][0]; y += STEP[e.key][1]; } else if (e.key === 'Home') x = 0; else if (e.key === 'End') x = 7; else return;
      e.preventDefault(); e.stopPropagation();
      if (x < 0 || x > 7 || y < 0 || y > 7) return;
      put(list[y * 8 + x]); cell(here)?.focus({ preventScroll: true });
    }),
  ];
  return {
    focus(square, { quiet = false } = {}) { put(square); if (!quiet) cell(square)?.focus({ preventScroll: true }); },
    at: () => here,
    refresh() { put(here); },
    destroy() { offs.forEach((off) => off()); },
  };
}

export function dialogKeys(box, { onCancel }) {
  return on(box, 'keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel?.(); return; }
    const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key] ?? (e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0);
    if (!d || (e.key !== 'Tab' && e.target.matches?.('input'))) return;
    const list = focusables(box); if (!list.length) return;
    e.preventDefault(); e.stopPropagation();
    list[(list.indexOf(document.activeElement) + d + list.length) % list.length].focus();
  });
}
