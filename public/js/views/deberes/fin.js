// TriviGalaxia — LOS DEBERES · fin de una parada (docs/DEBERES.md §15.5): cuántas a la primera, en luces; lo que viene después y, si quiere, las
// que se resistieron con su explicación. Nunca un tanto por ciento ni una comparación.

import { h } from '/js/core/dom.js';
import { Button, FormatAnswer, RewardChips, glyph, isNewFormat, openModal, withThumb } from '/js/ui/index.js';
import { escenaEl, tipoDe } from '/js/art/deberes.js';
import { ReportButton } from '/js/ui/question-report.js';      // de su archivo y no de ui/index.js (docs/CLIENT.md §4.10 quater)
import { answerText } from '/shared/formats.js';
import { Escuchar } from '/js/ui/nota.js';
import { Guia, Luces, VoiceButton } from './comun.js';
import { voice } from './datos.js';
import { Truco, spoken } from './repaso.js';
import { didText, finOf, firstTry, fixEnd, remainText, secretText, showsCount } from './textos.js';

export const resistedTitle = (n) => (n === 1 ? 'La que se te resistió' : 'Las que se te resistieron');
const said = (x, v) => (v === null || v === undefined ? null : x.t === 'truefalse' ? (v ? 'Verdadero' : 'Falso') : x.t === 'write' ? answerText(x, v) : x.options?.[v] ?? null);

/** Las que se resistieron: la pregunta, lo que puso, lo que era y por qué. */
export function Resistidas(ctx, answers = [], words = []) {
  const report = (x) => ReportButton({ ctx, questionId: x.reportId ?? x.id, packId: x.packId, rev: x.reportRev, compact: true });
  const wrong = answers.filter((x) => !x.correct);
  return h('ol.dbr-resist', wrong.map((x) => h('li',
    withThumb(h('p.dbr-resist__q', x.q), x.image, { size: 'md' }),
    isNewFormat(x.t) && x.t !== 'write' ? FormatAnswer(x, { correct: x.correctAnswer, chosen: x.answer, ok: false })
      : h('p.dbr-resist__r', said(x, x.answer) ? h('span', 'Pusiste ', h('b', said(x, x.answer))) : null, h('span.es-bien', glyph('check'), ' Es ', h('b', said(x, x.correctAnswer)))),
    x.steps?.lines?.length ? h('div.dbr-resist__x.con-pasos', Truco(x.steps), Escuchar([x.q, ...x.steps.lines].map(spoken).join('. '))) : x.explanation ? h('div.dbr-resist__x', h('p', x.explanation), Escuchar([x.q, x.explanation].join(' ')), report(x)) : report(x) ? h('div.report-row', report(x)) : null)),
  words.map((w) => h('li', h('p.dbr-resist__q', w.clue), h('p.dbr-resist__r', h('span.es-bien', glyph('check'), ' ', h('b', w.word))), w.fact ? h('div.dbr-resist__x', h('p', w.fact), Escuchar(w.fact)) : null)));
}
export function openResistidas(ctx, answers, words) {
  const m = openModal({ title: resistedTitle(answers.filter((x) => !x.correct).length + (words?.length ?? 0)), size: 'lg', align: 'left', content: Resistidas(ctx, answers, words), actions: [Button({ label: 'Vale', icon: 'check', attrs: { 'data-autofocus': '' }, onClick: () => m.close() })] });
  return m;
}

/** El cielo con una sola isla: el cofre (`open()`: ¿abierto?) o la parada que se acaba de hacer, con su bandera. Se coloca por encima de la hoja. */
export function paintSky(ctx, el, sky, sheet, { open = () => false, chest = true, stop = null } = {}) {
  const paint = () => {
    const r = el.getBoundingClientRect(), top = el.querySelector('header')?.getBoundingClientRect().bottom ?? r.top, low = sheet.getBoundingClientRect().top;
    if (!r.width) return;
    const room = low - top, tall = !chest && stop?.pack?.id === 'magia' ? 236 : 196;      // Hechizo lleva un gorro alto: que no tape el tema de arriba
    const s = Math.min(1.25, room / tall), shows = (chest || stop) && s > 0.42;
    sky.replaceChildren(escenaEl({ w: r.width, h: r.height, paradas: stop && !chest ? [stop] : [], ahora: 9, abierto: open(), sinMar: true, arriba: 0, abajo: 0, limpio: top - r.top, fijo: shows ? { x: r.width / 2, y: low - r.top - 44 * s, s } : { x: -999, y: -999, s: 0.01 } }).el);
  };
  const eye = new ResizeObserver(paint); eye.observe(el); eye.observe(sheet); ctx.onCleanup(() => eye.disconnect());
  return paint;
}

/**
 * @param {{ finish: object, kind: string, label: string, answers?: object[], words?: object[] }} final
 * @param {{ stop?: object, onNext: () => any, onLater: () => any, onChest: () => any }} o
 */
export function Fin(ctx, final, { stop = null, onNext, onLater, onChest }) {
  const { finish, kind, answers = [], words = [] } = final, practice = finish.done && !finish.chest, toChest = finish.done && !practice;
  const { title, guide, mood } = finOf(finish, { kind, words: words.map((w) => w.word) });
  const wrong = answers.filter((x) => !x.correct).length + words.length, remain = practice ? '' : remainText(finish.left);
  const lights = answers.length === finish.total ? answers.map((x) => x.correct) : Array.from({ length: finish.total }, (_, i) => i < finish.right);
  const secret = finish.secret ? secretText(finish.secret) : null, next = finish.next && !finish.done;
  const first = showsCount(finish.right, finish.total) ? firstTry(finish.right, finish.total) : didText(finish.total);
  const read = () => [title, first, secret?.join(''), guide, remain].filter(Boolean).join('. ').replace(/([!.?])\./g, '$1');
  const main = toChest ? Button({ label: '¡Vamos!', icon: 'regalo', size: 'lg', shine: true, block: true, attrs: { 'data-autofocus': '' }, onClick: onChest })
    : next ? Button({ label: 'Siguiente parada', icon: 'jugar', size: 'lg', shine: true, block: true, ariaLabel: `Siguiente parada: ${finish.next.label}`, attrs: { 'data-autofocus': '' }, onClick: onNext })
      : Button({ label: 'Volver a mis deberes', icon: 'back', size: 'lg', block: true, attrs: { 'data-autofocus': '' }, onClick: onLater });
  const sky = h('div.dbr-fin__cielo', { aria: { hidden: 'true' } });
  const sheet = h('div.dbr-fin__hoja',
    finish.xp > 0 || finish.coins > 0 ? RewardChips({ coins: finish.coins || undefined, xp: finish.xp || undefined }) : null,
    h('article.dbr-prime', h('b', first), showsCount(finish.right, finish.total) ? Luces(lights) : null,
      secret ? h('p.dbr-prime__secreta', h('span', secret[0], h('strong', secret[1]), secret[2])) : null,
      h('p.dbr-prime__dice', Guia(mood), h('span', guide, remain ? h('small', remain) : null))),
    h('div.dbr-fin__bot', { class: 'es-uno' }, main),
    h('div.dbr-fin__mas', wrong ? Button({ label: wrong === 1 ? 'Ver la que se me resistió' : 'Ver las que se me resistieron', icon: 'ojo', size: 'sm', variant: 'secondary', onClick: () => { openResistidas(ctx, answers, words); } }) : null,
      next ? Button({ label: 'Seguir otro día', icon: 'mochila', size: 'sm', variant: 'secondary', onClick: onLater }) : null));
  const el = h('section.dbr-fin', sky, h('header', VoiceButton(ctx, finish.id, { read }), h('h1', title), h('p', final.label)), sheet);
  const paint = paintSky(ctx, el, sky, sheet, { chest: false, stop: stop && { ...tipoDe(stop), hecha: true } });
  return { el, keys: { Escape: onLater }, announce: read(), enter() { paint(); voice.say(ctx, finish.id, read()); } };
}

/** El final de un repaso que no trae cofre: cuántas se han arreglado. */
export function FinRepaso(ctx, { fixed, total, id }, { review, onBack }) {
  const text = fixEnd(fixed, total, { review }), sky = h('div.dbr-fin__cielo', { aria: { hidden: 'true' } });
  const sheet = h('div.dbr-fin__hoja', h('article.dbr-prime', Luces(Array.from({ length: total }, (_, i) => i < fixed)), h('p.dbr-prime__dice', Guia(fixed ? 'celebrate' : 'happy'), h('span', text))),
    h('div.dbr-fin__bot', { class: 'es-uno' }, Button({ label: 'Volver a mis deberes', icon: 'back', size: 'lg', shine: true, block: true, attrs: { 'data-autofocus': '' }, onClick: onBack })));
  const el = h('section.dbr-fin', sky, h('header', VoiceButton(ctx, id, { read: () => text }), h('h1', 'Repaso terminado')), sheet), paint = paintSky(ctx, el, sky, sheet, { chest: false, stop: { tipo: 'faro' } });
  return { el, keys: { Escape: onBack }, announce: text, enter() { paint(); voice.say(ctx, id, text); } };
}
