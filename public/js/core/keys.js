// TriviGalaxia — atajos de teclado por pantalla, con limpieza.
//
//   import { keys } from '/js/core/keys.js';
//   const off = keys.bind({ '1': () => responder(0), 'Enter': siguiente, 'Escape': salir, 'mod+k': buscar });
//   off();                                   // quitar esos atajos
// Dentro de una vista usa ctx.keys({...}): se quitan solos al salir de la pantalla.
//
// Nombres de tecla: los de KeyboardEvent.key ('Enter', 'Escape', 'ArrowLeft', ' ' o 'Space', 'a', '1'...),
// sin distinguir mayúsculas. Modificadores: 'shift+', 'alt+', 'mod+' (Ctrl o ⌘).
// Los atajos NO saltan mientras se escribe en un campo de texto (salvo Escape o { allowInInputs: true })
// ni cuando hay un modal abierto y el atajo no se registró desde dentro de ese modal ({ layer }).

const layers = []; // pila de capas; la última gana. Cada capa: { id, maps:Set }
let installed = false;
let layerSeq = 0;

function norm(combo) {
  if (String(combo) === ' ') return ' ';   // la barra espaciadora escrita tal cual: el trim de abajo la dejaba en '' (y de ahí en '+')
  const parts = String(combo).toLowerCase().split('+').map((s) => s.trim());
  let key = parts.pop();
  if (key === '') key = '+';
  if (key === 'space' || key === 'espacio') key = ' ';
  if (key === 'esc') key = 'escape';
  const mods = ['alt', 'mod', 'shift'].filter((m) => parts.includes(m) || (m === 'mod' && (parts.includes('ctrl') || parts.includes('cmd'))));
  return [...mods, key].join('+');
}

function comboOf(e) {
  const mods = [];
  if (e.altKey) mods.push('alt');
  if (e.ctrlKey || e.metaKey) mods.push('mod');
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
  // shift solo cuenta como modificador con teclas no imprimibles (para que '?' o 'A' funcionen tal cual)
  if (e.shiftKey && e.key.length > 1) mods.push('shift');
  return [...mods, key].join('+');
}

function isTyping(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return true;
  if (tag !== 'INPUT') return false;
  return !['checkbox', 'radio', 'range', 'button', 'submit'].includes(target.type);
}

function onKeyDown(e) {
  if (e.defaultPrevented || e.isComposing) return;
  const top = layers[layers.length - 1];
  if (!top) return;
  const combo = comboOf(e);
  const typing = isTyping(e.target);
  const entries = [...top.maps].reverse();
  for (const m of entries) {
    const fn = m.map.get(combo);
    if (!fn) continue;
    if (typing && combo !== 'escape' && !m.opts.allowInInputs) continue;
    if (e.repeat && !m.opts.repeat) { e.preventDefault(); return; }
    if (fn(e) !== false) e.preventDefault();
    return;
  }
}

function ensure() {
  if (installed) return;
  installed = true;
  window.addEventListener('keydown', onKeyDown);
  layers.push({ id: 0, maps: new Set() }); // capa base
}

export const keys = {
  /**
   * Registra atajos en la capa activa. `map` = { 'combo': (evento) => void }.
   * Si el manejador devuelve false no se hace preventDefault.
   * opts: { allowInInputs: false, repeat: false, base: false }. Devuelve la función que los quita.
   * `base`: en la capa de abajo aunque haya una ventana abierta (la pantalla que se abre mientras se cierra la ventana de la anterior).
   */
  bind(map, opts = {}) {
    ensure();
    const entry = { map: new Map(Object.entries(map).map(([k, fn]) => [norm(k), fn])), opts };
    const layer = layers[opts.base ? 0 : layers.length - 1];
    layer.maps.add(entry);
    return () => layer.maps.delete(entry);
  },
  /**
   * Abre una capa nueva (la usan los modales): mientras exista, los atajos de capas
   * inferiores quedan en pausa. Devuelve la función que la cierra.
   */
  pushLayer() {
    ensure();
    const layer = { id: ++layerSeq, maps: new Set() };
    layers.push(layer);
    return () => { const i = layers.indexOf(layer); if (i > 0) layers.splice(i, 1); };
  },
  /** Texto bonito para mostrar un atajo en pantalla: 'mod+k' → 'Ctrl K' */
  label(combo) {
    return norm(combo).split('+').map((p) => ({ mod: /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl', ' ': 'Espacio', escape: 'Esc', enter: 'Intro', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', shift: 'Mayús', alt: 'Alt' }[p] ?? p.toUpperCase())).join(' ');
  },
};
