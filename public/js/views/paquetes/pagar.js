// TriviGalaxia — la respuesta de «Pagar con monedas» en el formulario del editor (paquetes/formulario.js): el precio, qué se pide y con qué monedas y billetes.
//
//   const box = PayBox(ctx, { draft: () => borrador, onChange(), onNext() });      // métodos, como los de paquetes/escribir.js
//
// `fixed: true` (editar una pregunta del juego): solo el precio; lo que se pide y las monedas que se dan no se cambian.
// Mientras no se toque, el monedero se pone solo y cambia con el precio. Al momento se dice si con él se puede pagar, y cómo.

import { h, fx } from '/js/core/dom.js';
import { Segmented, Switch } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { pieceArt, pieceSize } from '/js/ui/coins.js';
import { pieceRow } from '/js/ui/pay.js';
import { HANDS_LIMITS, MONEY, bestPayment, countPieces, goodPayment, moneyText, parsePurse, pieceName, piecesText } from '/shared/hands.js';
import { handsAdvice } from '/shared/teacher-formats.js';
import { CountedField, cleanText } from './comun.js';
import { stop, tidyDraft } from './propuestas.js';
import { Note } from './tarjetas.js';

/** Monederos preparados: valen para casi todos los precios de su tamaño. */
const PURSES = [
  { id: 'monedas', label: 'Monedas', purse: [[200, 3], [100, 3], [50, 2], [20, 3], [10, 3], [5, 2]] },
  { id: 'centimos', label: 'Céntimos', purse: [[50, 2], [20, 3], [10, 4], [5, 3], [2, 3], [1, 3]] },
  { id: 'todo', label: 'Billetes y monedas', purse: [[2000, 1], [1000, 2], [500, 2], [200, 3], [100, 3], [50, 2], [20, 3], [10, 3]] },
  { id: 'billetes', label: 'Billetes', purse: [[10000, 1], [5000, 2], [2000, 3], [1000, 3], [500, 3]] },
];
const same = (a, b) => a.length === b.length && a.every(([piece, n], i) => piece === b[i][0] && n === b[i][1]);
const UNIT = 46;
const NOT_WITH_THESE = 'Con las monedas y los billetes que se dan no se puede pagar eso. Pon otra cantidad.';

export function PayBox(ctx, o) {
  const d = o.draft;
  const mode = Segmented({
    label: 'Qué hay que hacer', value: 'exact', fill: true, class: 'pqp-mode', options: [{ value: 'exact', label: 'Pagar justo' }, { value: 'change', label: 'Dar el cambio' }, { value: 'fewest', label: 'Menos monedas' }],
    onChange: (v) => { d().modo = v; box.paint(); changed(); },
  });
  mode.querySelectorAll('[role="radio"]')[2].title = 'Pagar con las menos monedas posibles';
  const euro = () => h('span.pqp-euro', { aria: { hidden: 'true' } }, '€');
  const price = CountedField({ label: 'Precio', hint: '', placeholder: '3,40', class: 'pqp-price', affix: euro(), onInput: (v) => { d().precio = v; changed(); }, onEnter: () => (d().modo === 'change' ? paid.focus() : o.onNext()) });
  const paid = CountedField({ label: 'Pagan con', hint: '', placeholder: '5', class: 'pqp-price', affix: euro(), onInput: (v) => { d().paga = v; changed(); }, onEnter: () => o.onNext() });
  price.input.inputMode = paid.input.inputMode = 'decimal';

  /* ---------- ¿se puede? ---------- */
  const mark = h('span.pqp-way__mark', { aria: { hidden: 'true' } }), text = h('span'), way = h('span.pqp-way__art', { aria: { hidden: 'true' } });
  const live = h('div.pqp-way', { role: 'status' }, mark, h('div', text, way));

  /* ---------- el monedero ---------- */
  let auto = [];                                         // el que se pone solo, para enseñarlo y para partir de él al tocarlo
  const now = () => (d().propia ? d().bolsa : auto), total = () => now().reduce((sum, [, n]) => sum + n, 0);
  const presets = h('div.pqp-presets', { role: 'group', aria: { label: 'Monederos preparados' } });
  const preset = (id, label, press) => h('button.pqi__cat', { type: 'button', dataset: { id }, 'on:click': () => { ctx.sfx.play('select'); press(); paintPurse(); changed(); } }, label);
  presets.append(preset('auto', 'Automático', () => { d().propia = false; d().bolsa = []; }), ...PURSES.map((one) => preset(one.id, one.label, () => { d().propia = true; d().bolsa = structuredClone(one.purse); })),
    preset('vaciar', 'Vaciar', () => { d().propia = true; d().bolsa = []; }));
  const count = h('span.pqe-form__legend-tip');
  const tiles = new Map(MONEY.map((piece) => {
    const { w, h: tall } = pieceSize(piece, UNIT), n = h('b.pqp-tile__n', { aria: { hidden: 'true' } });
    const plus = h('button.pqp-tile__add', { type: 'button', title: 'Poner otra', 'on:click': () => bump(piece, 1) }, h('span.piece', { style: { width: `${w}px`, height: `${tall}px` } }, pieceArt(piece)), n);
    const minus = h('button.pqp-tile__less', { type: 'button', title: 'Quitar', aria: { label: `Quitar: ${pieceName(piece)}` }, 'on:click': () => bump(piece, -1) }, glyph('minus'));
    return [piece, { el: h('div.pqp-tile', plus, minus), plus, minus, n }];
  }));
  function bump(piece, by) {
    const next = new Map(now()), n = (next.get(piece) ?? 0) + by;
    const full = by > 0 && (total() >= HANDS_LIMITS.pieces ? `En el monedero caben ${HANDS_LIMITS.pieces} piezas.` : !next.has(piece) && next.size >= HANDS_LIMITS.kinds ? `Caben ${HANDS_LIMITS.kinds} clases de moneda o billete: quita alguna.` : '');
    if (full || n < 0) { ctx.sfx.play('error'); fx.wiggle(tiles.get(piece).el); if (full) note.say(full); return; }
    if (n) next.set(piece, n); else next.delete(piece);
    ctx.sfx.play(by > 0 ? 'pop' : 'key'); fx.bump(tiles.get(piece).plus.firstChild);
    d().propia = true; d().bolsa = [...next].sort((a, b) => b[0] - a[0]);
    if (!n && document.activeElement === tiles.get(piece).minus) tiles.get(piece).plus.focus();
    paintPurse(); changed();
  }
  const purseBox = h('div.pqp-purse', { role: 'group', aria: { label: 'Monedas y billetes' } }, h('div.pqp-tiles', [...tiles].filter(([piece]) => piece < 500).map(([, tile]) => tile.el)), h('div.pqp-tiles.pqp-tiles--notes', [...tiles].filter(([piece]) => piece >= 500).map(([, tile]) => tile.el)));
  function paintPurse() {
    const have = new Map(now()), pressed = !d().propia ? 'auto' : PURSES.find((one) => same(one.purse, d().bolsa))?.id ?? (d().bolsa.length ? '' : 'vaciar');
    for (const chip of presets.children) chip.setAttribute('aria-pressed', String(chip.dataset.id === pressed));
    for (const [piece, { el, plus, minus, n }] of tiles) {
      const many = have.get(piece) ?? 0;
      el.classList.toggle('is-in', many > 0); minus.hidden = !many; n.textContent = many ? `× ${many}` : '';
      plus.setAttribute('aria-label', `${pieceName(piece)}: hay ${many}. Poner otra`);
    }
    const pieces = total();
    count.textContent = pieces ? `${pieces} ${pieces === 1 ? 'pieza' : 'piezas'}, ${moneyText(now().reduce((sum, [piece, n]) => sum + piece * n, 0))}` : d().propia ? 'Toca las que quieras poner' : 'Se pone solo al escribir el precio';
  }

  /* ---------- más opciones ---------- */
  const pieces = CountedField({ label: 'Con cuántas piezas exactas', optional: true, hint: '', placeholder: '5', class: 'pqp-pieces', onInput: (v) => { d().piezas = v; changed(); }, onEnter: () => o.onNext() });
  pieces.input.inputMode = 'numeric';
  const equal = Switch({ label: 'Todas iguales', class: 'pqe-form__switch', onChange: (on) => { d().iguales = on; changed(); } });
  const more = h('details.pqm-list.pqp-more', h('summary', h('span', 'Más opciones')), h('div.pqp-more__row', pieces, equal));

  /* ---------- avisos ---------- */
  const note = Note();
  function paintResult() {
    const { value, errors } = tidyDraft(d()), ready = cleanText(d().precio) && (d().modo !== 'change' || cleanText(d().paga));
    if (!d().propia) auto = value ? parsePurse(value.purse) : [];
    paintPurse();
    live.hidden = !ready; live.classList.toggle('is-bad', !value);
    note.say('');
    if (!ready) return;
    mark.replaceChildren(glyph(value ? 'check' : 'warn'));
    if (!value) { text.textContent = o.fixed && errors[0].field === 'purse' ? NOT_WITH_THESE : errors[0].message.replace(', o déjalo vacío y lo ponemos', ', o pon «Automático»'); way.replaceChildren(); return; }
    if (d().propia && !d().bolsa.length) { mark.replaceChildren(glyph('warn')); live.classList.add('is-bad'); text.textContent = 'El monedero está vacío. Toca las monedas y billetes que quieras poner, o pon «Automático».'; way.replaceChildren(); return; }
    const best = d().modo === 'fewest' ? bestPayment(value.a, parsePurse(value.purse)) : goodPayment(value);
    text.textContent = stop(`${d().modo === 'change' ? `El cambio son ${moneyText(value.a)}. ` : ''}${d().modo === 'fewest' ? 'Se paga así' : 'Se puede, por ejemplo así'}: ${piecesText(best)}`);
    way.replaceChildren(pieceRow(countPieces(best), { unit: 34 }));
    note.say(handsAdvice({ ...value, t: 'pay', q: d().q, d: d().d }).find((advice) => !/enunciado/.test(advice) || cleanText(d().q)) ?? '');
  }
  const changed = () => { err.hidden = true; box.classList.remove('is-error'); o.onChange(); paintResult(); };

  const err = h('p.pqe-form__err', { role: 'alert', hidden: true });
  const purseLabel = h('div.pqp-purse__head', h('span.pqe-form__label', 'Con estas monedas y billetes', count), presets);
  const box = h('fieldset.pqe-form__opts.pqp', h('legend.pqe-form__legend', o.fixed ? 'Hay que pagar…' : 'Hay que…'), o.fixed ? null : mode, h('div.pqp-prices', price, paid), live, ...(o.fixed ? [] : [purseLabel, purseBox, more]), note, err);

  box.paint = () => {
    const { modo } = d();
    mode.setValue(modo); price.value = d().precio; paid.value = d().paga; pieces.value = d().piezas; equal.setChecked(d().iguales);
    paid.hidden = modo !== 'change'; more.hidden = modo === 'fewest';
    if (d().piezas || d().iguales) more.open = true;
    paintResult();
  };
  box.clear = () => { err.hidden = true; box.classList.remove('is-error'); for (const f of [price, paid, pieces]) f.clearState(); };
  box.place = (field, i, message, opts = {}) => {
    if (o.fixed) { live.hidden = true; price.setError(field === 'purse' ? NOT_WITH_THESE : message, opts); return price; }
    if (field === 'pieces') more.open = true;
    const target = { a: price, cost: price, paid, pieces }[field];
    if (target) { live.hidden = true; target.setError(message, opts); return target; }      // con decirlo una vez basta
    if (field === 'purse' && live.classList.contains('is-bad')) return presets.firstChild;
    if (!['purse', 'same', 'fewest'].includes(field)) return null;
    err.textContent = message; err.hidden = false;
    return field === 'purse' ? presets.firstChild : field === 'same' ? equal : mode.querySelector('[tabindex="0"]');
  };
  box.focusFirst = () => price.focus();
  return box;
}
