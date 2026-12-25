// TriviGalaxia — «Pruébalo aquí» de la Ayuda: una pregunta de unir, otra de ordenar, otra de escribir y otra de tocar un mapa, sin puntos ni reloj.

import { h } from '/js/core/dom.js';
import { FormatBoard, Segmented, Button } from '/js/ui/index.js';
import { isWrittenRight } from '/shared/formats.js';
import { ISLA } from './mapa.js';

const texts = (...list) => list.map((text) => ({ text, image: null }));
const EJEMPLOS = {
  match: { label: 'Unir', q: { t: 'match', q: 'Une cada animal con su cría', left: texts('Gato', 'Vaca', 'Gallina'), right: texts('Pollito', 'Gatito', 'Ternero') }, correct: [1, 2, 0],
    how: 'Toca una tarjeta y después su pareja. Si te equivocas, tócala otra vez y se suelta.' },
  order: { label: 'Ordenar', q: { t: 'order', q: 'Ordena de menor a mayor', items: texts('30', '8', '15'), ends: ['Menor', 'Mayor'] }, correct: [1, 2, 0],
    how: 'Toca las tarjetas en su orden: la primera será la 1. Si tocas una con número, se lo quitas.' },
  write: { label: 'Escribir', q: { t: 'write', q: '¿Cuántas patas tienen dos gatos?', kind: 'number', unit: 'patas', maxLength: 12 }, correct: '8',
    how: 'Escribe el número o la palabra. Las mayúsculas y las tildes dan igual, y si solo te falla una letra, te lo decimos.' },
  tap: { label: 'Tocar', ...ISLA,
    how: 'Toca un sitio del mapa. Si no era ese, toca otro: no se manda nada hasta que pulsas Comprobar.' },
};

export function PruebaFormatos() {
  let t = 'match';
  const how = h('p.ayuda-p');
  const title = h('p.ayuda-prueba__q');
  const board = FormatBoard({ hint: false, autofocus: false, onSelect: (v) => {
    const { q, correct, texts: names } = EJEMPLOS[t];
    board.reveal({ correct, chosen: v, texts: names, ok: t === 'write' ? isWrittenRight({ ...q, a: correct }, v) : undefined, sound: true });
    again.hidden = false; again.focus({ preventScroll: true });
  } });
  const again = Button({ label: 'Probar otra vez', icon: 'recargar', variant: 'secondary', onClick: () => show(t) });
  function show(next, animate = true) {
    t = next; again.hidden = true;
    how.textContent = EJEMPLOS[t].how; title.textContent = EJEMPLOS[t].q.q;
    board.setQuestion(EJEMPLOS[t].q, { animate });
  }
  show(t, false);
  return h('div.ayuda-prueba',
    Segmented({ options: Object.entries(EJEMPLOS).map(([value, e]) => ({ value, label: e.label })), value: t, label: 'Tipo de pregunta', onChange: (v) => show(v) }),
    how, h('div.ayuda-prueba__box', title, board, again));
}
