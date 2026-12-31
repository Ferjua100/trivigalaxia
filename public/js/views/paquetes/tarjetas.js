// TriviGalaxia — las tarjetas de «Unir parejas» y de «Ordenar» en el formulario del editor (paquetes/formulario.js).
//
//   const box = PairsBox(ctx, { draft: () => borrador, onChange(), onNext() });   // 3 o 4 parejas: l[i] va con r[i]
//   const box = ItemsBox(ctx, { draft: () => borrador, onChange(), onNext() });   // de 3 a 5 tarjetas, ya en su orden, y los dos rótulos
//   box.paint()                             pinta lo que haya en el borrador
//   box.place(campo, índice, mensaje, opts) coloca un error del servidor ('l', 'r', 'li', 'ri', 'o', 'oi', 'ends') → nodo al que llevar el foco, o null
//   box.clear() · box.focusFirst() · box.takeImage(nodo, archivo)   true si la imagen soltada encima de una tarjeta es para ella
//   `fixed: true` (editar una pregunta del juego, views/avisos-profe/): ni se añaden ni se quitan tarjetas y los dibujos no se cambian por otros; en
//   «Unir», cada tarjeta de la derecha se puede pasar a la pareja de arriba.
//
// Las imágenes van por columnas: o las llevan todas las tarjetas o ninguna.

import { h, fx, listText } from '/js/core/dom.js';
import { Button, IconButton, PictureThumb, Switch } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { icon } from '/js/art/index.js';
import { FORMAT_LIMITS } from '/shared/formats.js';
import { CountedField, cleanText } from './comun.js';
import { pickCardImages } from './selector.js';

const same = (text) => cleanText(text).toLowerCase();

/** Aviso bajo un grupo de campos (no impide guardar: lo dice el servidor). */
export function Note() {
  const el = h('p.pqe-form__note', { role: 'status', hidden: true });
  el.say = (text) => { if (el.textContent !== text) el.textContent = text; el.hidden = !text; };
  return el;
}

/** El número de la pareja o del puesto, con el color que tendrá al jugar. */
const number = (i) => h('span', { class: 'pqe-num', dataset: { pair: i }, aria: { hidden: 'true' } }, String(i + 1));

/**
 * Una columna de tarjetas: sus textos, sus imágenes y el interruptor que las pone o las quita.
 * keys: { texts, images, on } = sus nombres en el borrador · where: 'de la izquierda' | 'de la derecha' | ''
 */
function Column(ctx, o) {
  const { keys, where, max, placeholder } = o;
  const words = { all: `Las tarjetas ${where}`.trim(), one: 'tarjeta' };
  const fields = [], thumbs = [];
  const col = { fields, thumbs };
  const d = () => o.draft();
  col.pick = (i, file = null) => pickCardImages(ctx, {
    images: d()[keys.images], texts: d()[keys.texts], max, index: i, words, file,
    onChange: (k) => { fields[k].value = d()[keys.texts][k]; col.paintImages(); o.onChange(); },
  });
  col.toggle = Switch({ label: o.switchLabel, class: 'pqe-cards__switch', onChange: (on) => {
    d()[keys.on] = on; col.paintImages(); o.onChange();
    const first = d()[keys.images].findIndex((img) => !img);
    if (on && first >= 0) col.pick(first);
  } });
  col.toggle.dataset.pqe = `dibujos-${keys.texts}`;
  /** Tarjeta i: botón de la imagen (oculto si la columna no lleva) y texto. */
  col.card = (i, { lead = null, onEnter }) => {
    const name = `Tarjeta ${i + 1} ${where}`.trim();
    const thumb = o.fixed ? h('span.pqe-opt__img.is-fixed') : h('button.pqe-opt__img', { type: 'button', 'on:click': () => { ctx.sfx.play('click'); col.pick(i); } });
    const field = CountedField({
      ariaLabel: name, max, placeholder: placeholder[i], hint: '', value: d()[keys.texts][i], lead, class: 'pqe-card__field',
      onInput: (v) => { d()[keys.texts][i] = v; o.onChange(); }, onEnter,
    });
    fields[i] = field; thumbs[i] = thumb;
    return h('div.pqe-card', { dataset: { col: keys.texts, i: String(i) } }, thumb, field);
  };
  col.paintImages = () => {
    const on = d()[keys.on];
    col.toggle.setChecked(on);
    d()[keys.images].forEach((img, i) => {
      const btn = thumbs[i];
      btn.hidden = !on;
      btn.parentElement.classList.toggle('has-images', on);
      if (!o.fixed) {
        btn.setAttribute('aria-label', `${img ? 'Cambiar' : 'Poner'} la imagen de la tarjeta ${i + 1} ${where}`.trim());
        btn.title = img ? 'Cambiar la imagen' : 'Poner una imagen';
      }
      btn.classList.toggle('is-empty', !img);
      btn.replaceChildren(img ? PictureThumb(img, { decorative: true }) : icon('imagen', { size: 26 }));
      fields[i].input.placeholder = !on ? placeholder[i] : img?.ref.startsWith('foto:') ? `Foto ${i + 1}` : 'Qué es';
    });
  };
  /** «gallina» dos veces en la misma columna: no se sabría cuál es cuál. */
  col.repeated = () => {
    const seen = new Set();
    const text = d()[keys.texts].find((t) => { const key = same(t); if (!key || !seen.has(key)) { seen.add(key); return false; } return true; });
    return text === undefined ? '' : `«${cleanText(text)}» está dos veces${where ? ` en la columna ${where}` : ''}: cada tarjeta tiene que ser distinta.`;
  };
  col.missing = () => (d()[keys.on] ? d()[keys.images].flatMap((img, i) => (img ? [] : [i + 1])) : []);
  col.missingText = () => { const list = col.missing(); return `${list.length === 1 ? 'Falta la imagen de la tarjeta' : 'Faltan las imágenes de las tarjetas'} ${listText(list.map(String))}${where ? ` ${where}` : ''}.`; };
  return col;
}

/** Lo común de las dos cajas: filas que se pintan enteras, añadir, quitar, avisos y errores. */
function CardsBox(ctx, o, { legend, tip, class: cls, cols, min, max, addLabel, row, extra = [], lists, fieldCols, notes = () => '' }) {
  const rows = h('div.pqe-cards__rows');
  const note = Note();
  const err = h('p.pqe-form__err', { role: 'alert', hidden: true });
  const add = Button({ label: addLabel, icon: 'anadir', variant: 'ghost', size: 'sm', class: 'pqe-cards__add', attrs: { 'data-pqe': 'anadir-tarjeta' }, onClick: () => {
    for (const [texts, images] of lists) { o.draft()[texts].push(''); o.draft()[images].push(null); }
    box.paint(); o.onChange(); cols[0].fields.at(-1).focus();
  } });
  const box = h('fieldset', { class: ['pqe-form__opts pqe-cards', cls] }, h('legend.pqe-form__legend', legend, h('span.pqe-form__legend-tip', tip)),
    o.fixed ? null : h('div.pqe-cards__switches', cols.map((col) => col.toggle)), rows, o.fixed ? null : add, ...extra, note, err);
  const size = () => o.draft()[lists[0][0]].length;
  const changed = () => { err.hidden = true; paintNote(); o.onChange(); };
  const noPictures = () => (cols.some((col) => col.missing().length === size()) ? 'Aún no has elegido ninguna imagen. Si guardas así, las tarjetas irán solo con el texto.' : '');
  const paintNote = () => note.say(cols.map((col) => col.repeated()).find(Boolean) || notes() || noPictures());
  box.changed = changed;
  box.remove = (i) => {
    for (const list of lists.flat()) o.draft()[list].splice(i, 1);
    box.paint(); changed(); cols[0].fields[Math.min(i, size() - 1)].focus();
  };
  box.move = (i, to, moved = lists) => {
    for (const list of moved.flat()) { const a = o.draft()[list]; [a[i], a[to]] = [a[to], a[i]]; }
    box.paint(); changed(); fx.bump(rows.children[to]);
  };
  box.removeButton = (i, name) => (!o.fixed && size() > min ? IconButton({ icon: 'close', label: `Quitar ${name} ${i + 1}`, size: 'sm', variant: 'ghost', class: 'pqe-cards__remove', onClick: () => box.remove(i) }) : null);
  box.paint = () => {
    for (const col of cols) { col.fields.length = 0; col.thumbs.length = 0; }
    rows.replaceChildren(...Array.from({ length: size() }, (_, i) => row(i, size())));
    add.hidden = size() >= max;
    cols.forEach((col) => col.paintImages());
    paintNote();
  };
  const say = (text) => { if (err.hidden) { err.textContent = text; err.hidden = false; } else if (!err.textContent.includes(text)) err.textContent += ` ${text}`; };
  box.clear = () => { err.hidden = true; for (const f of cols.flatMap((col) => col.fields)) f.clearState(); };
  box.place = (field, i, message, { quiet } = {}) => {
    const [name, col] = Object.entries(fieldCols).find(([key]) => key === field || `${key}i` === field) ?? [];
    if (!name) return null;
    if (field === name && col.fields[i]) { col.fields[i].setError(message, { quiet }); return col.fields[i]; }
    if (field === name) { say(message); return col.fields[0]; }
    const missing = col.missing();                                   // las que faltan se dicen de una vez
    say(missing.length ? col.missingText() : message);
    return col.thumbs[missing.length ? missing[0] - 1 : i ?? 0];
  };
  box.focusFirst = () => cols[0].fields[0].focus();
  box.takeImage = (node, file) => {
    const card = node.closest?.('.pqe-card');
    const col = card && cols.find((c, k) => lists[k][0] === card.dataset.col);
    if (!col || !col.toggle.checked) return false;
    col.pick(Number(card.dataset.i), file);
    return true;
  };
  return box;
}

export function PairsBox(ctx, o) {
  const max = FORMAT_LIMITS.card;
  const onChange = () => box.changed();
  const left = Column(ctx, { ...o, onChange, max, where: 'de la izquierda', switchLabel: 'Imágenes a la izquierda', keys: { texts: 'l', images: 'li', on: 'conLi' }, placeholder: ['Gallina', 'Vaca', 'Abeja', 'Oveja'] });
  const right = Column(ctx, { ...o, onChange, max, where: 'de la derecha', switchLabel: 'Imágenes a la derecha', keys: { texts: 'r', images: 'ri', on: 'conRi' }, placeholder: ['Huevos', 'Leche', 'Miel', 'Lana'] });
  /** Con las parejas fijas, para arreglar qué va con qué: la de la derecha, con su dibujo, se cambia por la de arriba. */
  const swap = (i) => IconButton({ icon: 'up', label: `Pasar la tarjeta ${i + 1} de la derecha a la pareja ${i}`, size: 'sm', variant: 'ghost', class: 'pqe-cards__up', disabled: i === 0, onClick: () => { box.move(i, i - 1, [['r', 'ri']]); const next = box.querySelectorAll('.pqe-cards__up')[i - 1]; (next.disabled ? right.fields[0] : next).focus(); } });
  const box = CardsBox(ctx, o, {
    legend: 'Parejas', tip: 'Cada una con la suya. Al jugar salen desordenadas', class: 'pqe-pairs', cols: [left, right], addLabel: 'Añadir otra pareja',
    lists: [['l', 'li'], ['r', 'ri']], fieldCols: { l: left, r: right }, ...FORMAT_LIMITS.pairs,
    row: (i, n) => h('div.pqe-pair', { role: 'group', aria: { label: `Pareja ${i + 1}` } }, number(i),
      left.card(i, { onEnter: () => right.fields[i].focus() }), h('span.pqe-pair__link', { aria: { hidden: 'true' } }, glyph('next')),
      right.card(i, { onEnter: () => (i < n - 1 ? left.fields[i + 1].focus() : o.onNext()) }), o.fixed ? swap(i) : box.removeButton(i, 'la pareja')),
  });
  return box;
}

export function ItemsBox(ctx, o) {
  const onChange = () => box.changed();
  const col = Column(ctx, { ...o, onChange, max: FORMAT_LIMITS.item, where: '', switchLabel: 'Con imágenes', keys: { texts: 'it', images: 'ii', on: 'conIi' }, placeholder: ['Va la primera', 'Va la segunda', 'Va la tercera', 'Va la cuarta', 'Va la quinta'] });
  const ends = [['Al principio', 'el más pequeño'], ['Al final', 'el más grande']].map(([label, placeholder], k) => CountedField({
    label, optional: true, max: FORMAT_LIMITS.end, placeholder, hint: '', class: 'pqe-ends__field',
    onInput: (v) => { o.draft().ends[k] = v; onChange(); }, onEnter: () => (k ? o.onNext() : ends[1].focus()),
  }));
  const written = () => o.draft().ends.map((text) => !!cleanText(text));
  const box = CardsBox(ctx, o, {
    legend: 'Tarjetas', tip: 'Escríbelas ya en su orden. Al jugar salen desordenadas', class: 'pqe-items', cols: [col], addLabel: 'Añadir otra tarjeta',
    lists: [['it', 'ii']], fieldCols: { o: col }, ...FORMAT_LIMITS.items, extra: [h('div.pqe-ends', ends)],
    notes: () => (written()[0] !== written()[1] ? 'Pon los dos rótulos, el del principio y el del final, o ninguno.' : ''),
    row: (i, n) => h('div.pqe-item', { role: 'group', aria: { label: `Puesto ${i + 1}` } }, number(i),
      col.card(i, { onEnter: () => (i < n - 1 ? col.fields[i + 1].focus() : ends[0].focus()) }),
      IconButton({ icon: 'up', label: `Subir la tarjeta ${i + 1}`, size: 'sm', variant: 'ghost', class: 'pqe-cards__up', disabled: i === 0, onClick: () => { box.move(i, i - 1); (box.querySelectorAll('.pqe-cards__up')[i - 1].disabled ? col.fields[0] : box.querySelectorAll('.pqe-cards__up')[i - 1]).focus(); } }),
      box.removeButton(i, 'la tarjeta')),
  });
  const { paint, place, clear } = box;
  box.paint = () => { ends.forEach((f, k) => { f.value = o.draft().ends[k]; }); paint(); };
  box.clear = () => { clear(); ends.forEach((f) => f.clearState()); };
  box.place = (field, i, message, opts = {}) => {
    if (field !== 'ends') return place(field, i, message, opts);
    const at = i ?? Math.max(0, written().indexOf(false));
    ends[at].setError(message, opts);
    return ends[at];
  };
  return box;
}
