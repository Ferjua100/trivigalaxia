// TriviGalaxia — lista de clasificación con podio.
//
//   import { Leaderboard, Podium } from '/js/ui/index.js';
//   Leaderboard({
//     entries: [{ rank: 1, name: 'Luna', score: 1840, avatar: avatarEl('lumi'), sub: 'Capitán galáctico', isMe: false, delta: +2 }, ...],
//     podium: true,                 // los 3 primeros en un podio animado; el resto en lista
//     me: { rank: 57, name: 'Tú', score: 320, avatar },   // tu fila, si no estás entre las mostradas (se añade al final tras «···»)
//     scoreIcon: 'trophy' | 'star' | 'coin' | nodo,  scoreLabel: 'puntos',  empty: nodo (si no hay entradas)
//   })
//   Podium({ entries: top3, animate: true })   // también suelto, p. ej. en el final de una sala
//   Opcional por entrada: `href` ('#/perfil/Luna') → el nombre es un enlace que ocupa toda la fila / columna del podio.
//   Opcional por entrada: `level` (nivel de la cuenta) → su insignia de rango (RankBadge), prendida en la esquina del avatar;
//   en el podio, con el número del nivel (`rankNumber: false` → sin él: la pizarra del modo clase). Sin `level`
//   (invitados) no hay insignia.

import { h, fmtNumber } from '../core/dom.js';
import { glyph, iconNode } from './glyphs.js';
import { EmptyState } from './progress.js';
import { RankBadge, rankLabel } from './rank.js';
import { sfx } from '../audio/sfx.js';

// nombre del jugador: texto o, si la entrada trae `href`, enlace «estirado» a toda la fila (clase .lboard__link)
const nameNode = (e) => (e.href ? h('a.lboard__link', { href: e.href, 'on:click': () => sfx.play('click') }, e.name ?? '') : h('span', e.name ?? ''));

function avatarOrPh(e) {
  if (e.avatar instanceof Node) return e.avatar;
  return h('span.ph.ph--avatar', { aria: { hidden: 'true' } }, (e.name ?? '?').slice(0, 1).toUpperCase());
}

function row(e, o) {
  const medal = e.rank >= 1 && e.rank <= 3;
  return h('li', { class: ['lboard__row', { 'is-me': e.isMe, 'has-link': !!e.href }], dataset: { rank: String(e.rank ?? '') }, aria: { current: e.isMe ? 'true' : undefined } },
    h('span', { class: ['lboard__rank', { 'lboard__rank--medal': medal }], aria: { label: `Puesto ${e.rank}` } }, e.rank != null ? String(e.rank) : '–'),
    h('span.lboard__avatar', avatarOrPh(e), RankBadge(e.level, { pin: true })),
    h('span.lboard__who',
      h('span.lboard__name', nameNode(e), e.isMe && o.meTag !== false ? h('span.chip', 'Tú') : null),
      e.sub ? h('span.lboard__sub', e.sub) : null),
    h('span.lboard__score', o.scoreIcon ? iconNode(o.scoreIcon) : null, h('span', fmtNumber(e.score ?? 0)),
      e.delta ? h('span', { class: ['lboard__delta', e.delta > 0 ? 'is-up' : 'is-down'], aria: { label: e.delta > 0 ? `sube ${e.delta}` : `baja ${-e.delta}` } }, e.delta > 0 ? `▲${e.delta}` : `▼${-e.delta}`) : null));
}

/**
 * Podio de los 3 primeros. o: { entries: [{ rank, name, score, avatar, isMe, level }], animate=true, scoreIcon, rankNumber=true }
 */
export function Podium(o = {}) {
  const top = [...(o.entries ?? [])].sort((a, b) => a.rank - b.rank).slice(0, 3);
  return h('div', { class: ['podium', { 'is-animated': o.animate !== false }, o.class], role: 'list', aria: { label: 'Podio' } },
    top.map((e) => h('div', { class: ['podium__col', { 'is-me': e.isMe, 'has-link': !!e.href }], role: 'listitem', dataset: { rank: String(e.rank) }, aria: { label: `Puesto ${e.rank}: ${[e.name, rankLabel(e.level)].filter(Boolean).join(', ')}, ${fmtNumber(e.score ?? 0)}` } },
      h('div.podium__who',
        h('div.podium__avatar', e.rank === 1 ? glyph('crown', { class: 'podium__crown' }) : null, avatarOrPh(e), RankBadge(e.level, { pin: true, number: o.rankNumber !== false })),
        h('div.podium__name', e.href ? nameNode(e) : (e.name ?? '')),
        h('div.podium__score', fmtNumber(e.score ?? 0))),
      h('div.podium__block', { aria: { hidden: 'true' } }, String(e.rank)))));
}

/**
 * Clasificación completa. Devuelve un <div> con (podio) + <ol>.
 * Métodos: setEntries(entries, me) (repinta; resalta con un destello las filas cuyo puesto cambió)
 */
export function Leaderboard(o = {}) {
  const el = h('div.col', { class: o.class, style: { gap: 'var(--sp-5)', width: '100%' } });
  let prevRanks = new Map();
  el.setEntries = (entries = [], me = o.me) => {
    const sorted = [...entries].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
    if (!sorted.length) { el.replaceChildren(o.empty ?? EmptyState({ kind: 'ranking', title: 'Aún no hay nadie aquí', text: '¡Juega una partida y sé el primero!' })); return el; }
    const usePodium = o.podium && sorted.length >= 3;
    const rest = usePodium ? sorted.slice(3) : sorted;
    const list = h('ol.lboard', { aria: { label: o.label ?? 'Clasificación' } }, rest.map((e) => {
      const r = row(e, o);
      const before = prevRanks.get(e.id ?? e.name);
      if (before != null && before !== e.rank) r.classList.add('is-moved');
      return r;
    }));
    if (me && !sorted.some((e) => e.isMe)) list.append(h('li.lboard__gap', { aria: { hidden: 'true' } }, '···'), row({ ...me, isMe: true }, o));
    prevRanks = new Map(sorted.map((e) => [e.id ?? e.name, e.rank]));
    el.replaceChildren(...(usePodium ? [Podium({ entries: sorted.slice(0, 3), animate: o.animate })] : []), list);
    return el;
  };
  el.setEntries(o.entries ?? [], o.me);
  return el;
}
