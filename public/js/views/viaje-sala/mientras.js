// TriviGalaxia · «El Gran Viaje» · MIENTRAS ESPERAS: «¿Qué número saldrá?», para quien no juega ahora.
//   GuessRow(env, v, said)     los seis botones; `said(texto)`: dónde se cuenta lo que ha dicho
//   guessNext(env, v)          lo mismo con la pregunta encima, cuando aún falta para tirar
// Archivo aparte de comun.js: una pestaña que ya estaba en la sala tiene el comun.js de antes, y lo que se le pida de nuevo no lo encuentra.
import { h } from '/js/core/dom.js';

export const OFFLINE = 'Se le ha cortado la conexión. ¡Le esperamos!';

/** Lo que puede hacer quien espera: decir qué número saldrá en la próxima tirada de otra persona (bd_guess). Por gusto, sin premio. null: ya no juega. */
export function GuessRow({ ctx, br }, v, said) {
  if (!v.pawns[v.index] || v.pawns[v.index].gone) return null;
  const row = h('div.via-adivina', { role: 'group', aria: { label: '¿Qué número saldrá?' } }), paint = () => { for (const b of row.children) b.setAttribute('aria-pressed', String(+b.dataset.n === br.you?.guess)); };
  row.append(...[1, 2, 3, 4, 5, 6].map((n) => h('button', { type: 'button', dataset: { n }, aria: { label: `Saldrá un ${n}` }, 'on:click': () => { ctx.sfx.play('pop'); br.guess(n).then(paint, () => {}); br.you.guess = n; paint(); said(`Has dicho un ${n}. ¡A ver!`); } }, String(n))));
  paint();
  return row;
}
/** Lo mismo cuando aún falta para tirar, con su pregunta encima: la próxima tirada que no sea la de quien mira. */
export function guessNext(env, v) {
  const next = [...v.pawns.slice(v.turn + 1), ...v.pawns].find((p) => p !== v.pawns[v.index] && !p.gone && !p.away);
  const ask = h('p', next ? `¿Qué número sacará luego ${next.name}?` : ''), row = next && GuessRow(env, v, (text) => { ask.textContent = text; });
  return row ? [ask, row] : null;
}
