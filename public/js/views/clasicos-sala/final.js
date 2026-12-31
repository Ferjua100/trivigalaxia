// Clásicos · EL FINAL: quién gana, lo que te llevas, tus cálculos y ¡Otra! (contrato: docs/CLASICOS.md §10.5).
//
//   FinalScreen(env, { live }) → { el, update(room | null), onEmote(msg), destroy() }     live: se acaba de ver la última carta (con ceremonia)
//
// Un pedestal para quien gana, o para quienes empatan. Las demás personas van alrededor con sus cartas, sin puesto. De los cálculos solo salen los
// míos: los de los demás no llegan. update(null): la sala se ha cerrado, y los resultados se quedan.
import { h, mount, listText } from '/js/core/dom.js';
import { Button, RewardChips, iconNode, showRewards } from '/js/ui/index.js';
import { icon, guideEl } from '/js/art/index.js';
import { line } from '/js/art/guias/frases/index.js';
import { emoteNews } from '/js/online/emote-news.js';
import { guideNews } from '/js/online/guide-news.js';
import { isBigReward } from '/js/views/inicio/comun.js';
import { cartaEl, reversoEl } from '/js/art/clasicos/cartas.js';
import { podiumEl } from '/js/art/clasicos/portada.js';
import { tables } from '/js/online/tables-client.js';
import { LIMITS, MOMENTS } from '/shared/clasicos/online.js';
import { UNPAID } from '/shared/clasicos/premios.js';
import { Bubble, avatarOf, emoteBar, enterError, faceEl } from '../clasicos/comun.js';

const cardsText = (n) => (n === 0 ? 'Sin cartas' : n === 1 ? '1 carta' : `${n} cartas`);
/** Quien se fue a mitad no tiene cartas, pero no ha ganado: que no lo parezca. */
const goneIn = (final, seat) => final.counts[seat] === 0 && !final.winners.includes(seat);
const momentText = ({ id, n, text }) => { const m = MOMENTS[id]; return (n === 1 && m.one ? m.one : m.text).replace('{n}', n).replace('{text}', text ?? ''); };
/** El dibujo de cada cosa buena. */
const MOMENT_ART = {
  streak: () => icon('fuego', { size: null }), tamed: () => icon('estrella', { size: null }), calls: () => icon('altavoz-voz', { size: null }), caught: () => icon('ojo', { size: null }),
  doubts: () => cartaEl({ color: null, sign: '+4' }), wilds: () => cartaEl({ color: null, sign: 'wild' }), directions: () => cartaEl({ color: 'blue', sign: 'turn' }), played: (back) => reversoEl(back),
};
const momentRow = (m, back) => h('li', h('span', { aria: { hidden: 'true' } }, MOMENT_ART[m.id]?.(back) ?? icon('estrella', { size: null })), h('b', momentText(m)));

/** Monedas y gemas que tenía antes de lo que da subir de nivel o un logro: lo demás ya lo ha visto en «Te llevas». */
function before(me, { gems = 0, levelUps = [] } = {}) {
  const up = (key) => levelUps.reduce((n, x) => n + (x.rewards?.[key] ?? 0), 0);
  return { coins: Math.max(0, (me?.coins ?? 0) - up('coins')), gems: Math.max(0, (me?.gems ?? 0) - gems - up('gems')) };
}
/** «¡Has ganado!», «Ha ganado Leo», «Habéis ganado Leo y tú»… y lo de debajo. */
export function headline(room) {
  const { final, people, you, config } = room, me = you.seat, names = final.winners.filter((s) => s !== me).map((s) => people.find((p) => p.seat === s)?.name ?? 'Alguien'), won = me !== null && final.winners.includes(me), points = config.match !== 'one';
  if (!final.winners.length) return { title: final.reason === 'broken' ? 'La mesa se ha estropeado' : 'Os habéis quedado a medias. No pasa nada', sub: final.reason === 'broken' ? '¡Lo sentimos! Lo que habíais hecho cuenta.' : '', won: false };
  const title = won ? (names.length ? `Habéis ganado ${listText([...names, 'tú'])}` : '¡Has ganado!') : names.length > 1 ? `Han ganado ${listText(names)}` : `Ha ganado ${names[0]}`;
  const left = me === null ? null : final.counts[me];
  const sub = points ? (me === null ? 'A puntos' : `Tienes ${final.scores[me]} puntos`) : won ? (final.reason === 'empty' ? '¡Te has quedado sin cartas!' : 'Con menos cartas que nadie') : me === null ? (final.reason === 'empty' ? '¡Sin cartas!' : 'Con menos cartas que nadie') : left === 1 ? 'Te quedaba 1 carta' : `Te quedaban ${left} cartas`;
  return { title, sub, won };
}
/** «Leo 2 · Nora 1», y si dos van iguales por delante, la del desempate. Vacío hasta la segunda. */
export function tally(room) {
  const list = room.people.filter((p) => p.wins > 0).sort((a, b) => b.wins - a.wins), games = list.reduce((n, p) => n + p.wins, 0);
  if (games < 2) return '';
  if (list.length >= 2 && list[0].wins === list[1].wins && list[0].wins !== list[2]?.wins) {
    const mine = room.you.id === list[0].id || room.you.id === list[1].id, n = list[0].wins;
    return mine && room.people.length === 2 ? `Vais ${n} a ${n}. ¿La del desempate?` : `${list[0].name} y ${list[1].name} van ${n} a ${n}. ¿La del desempate?`;
  }
  return list.slice(0, 4).map((p) => `${p.name} ${p.wins}`).join(' · ');
}

export function FinalScreen(env, { live = false } = {}) {
  const { ctx } = env, first = tables.room, { final, people, you, config } = first, me = people.find((p) => p.id === you.id) ?? null, mine = final.you;
  const { title, sub, won } = headline(first), points = config.match !== 'one', calc = mine?.calc?.total ? mine.calc : null, news = new AbortController();
  let room = first, over = false, dead = false, sending = false;
  const person = (seat) => people.find((p) => p.seat === seat);

  /* ---------- repasar ---------- */
  let resisted = calc?.resisted ?? [];
  async function review() {
    const { openReview } = await import('./repasar.js');
    const { gone } = await openReview(resisted);
    if (dead || !gone?.length) return;
    resisted = resisted.filter((x) => !gone.includes(x.key));
    paintReview();
  }
  const hard = () => (resisted.length === 1 ? 'Repasar la difícil' : `Repasar las ${resisted.length} difíciles`);
  const quickLine = h('button.cla-resisten', { type: 'button', dataset: { act: 'repasar-arriba' }, 'on:click': () => { ctx.sfx.play('click'); review(); } }), reviewBox = h('div.cla-repasar');
  function paintReview() {
    quickLine.hidden = reviewBox.hidden = !resisted.length;
    if (!resisted.length) return;
    mount(quickLine, icon('cerebro', { size: null }), h('span', resisted.length === 1 ? 'Una se te ha resistido' : `${resisted.length} se te han resistido`), h('b', 'Repasar'));
    mount(reviewBox, Button({ label: hard(), icon: 'cerebro', variant: 'info', block: true, dataset: { act: 'repasar' }, onClick: () => { review(); } }));
  }
  paintReview();

  /* ---------- quién gana y los demás ---------- */
  const order = [...people].sort((a, b) => (points ? final.scores[b.seat] - final.scores[a.seat] : goneIn(final, a.seat) - goneIn(final, b.seat) || final.counts[a.seat] - final.counts[b.seat]) || a.seat - b.seat);
  const rows = new Map(order.map((p) => [p.id, h('li', { class: { 'es-yo': p.id === you.id, 'es-ganar': final.winners.includes(p.seat) }, dataset: { id: p.id } }, faceEl(p), h('b', p.name), h('span', points ? `${final.scores[p.seat]} puntos` : goneIn(final, p.seat) ? 'Se ha ido' : cardsText(final.counts[p.seat])))]));
  const board = points && final.rounds.length ? h('div.cla-puntos', { tabindex: '0', role: 'region', aria: { label: 'Los puntos, ronda a ronda' } }, h('table', h('thead', h('tr', h('th', { scope: 'col' }, 'Ronda'), order.map((p) => h('th', { scope: 'col' }, p.name)))),
    h('tbody', final.rounds.map((r, i) => h('tr', h('th', { scope: 'row' }, String(i + 1)), order.map((p) => h('td', { class: { 'es-ganar': r.winners.includes(p.seat) } }, r.points[p.seat] ? `+${r.points[p.seat]}` : '0'))))),
    h('tfoot', h('tr', h('th', { scope: 'row' }, 'Total'), order.map((p) => h('td', String(final.scores[p.seat]))))))) : null;
  const tallyEl = h('p.cla-cuenta', { hidden: true });
  const podium = final.winners.length ? h('div.cla-podio', { aria: { hidden: 'true' } }, podiumEl(final.winners.map(person).filter(Boolean).map(avatarOf))) : h('div.cla-podio.es-nadie', { aria: { hidden: 'true' } }, guideEl({ size: null, mood: 'happy', animated: true }));

  /* ---------- lo que te llevas y lo que dice la guía ---------- */
  const said = h('div.cla-premio__dice'), rewards = mine?.rewards, any = rewards && (rewards.coins || rewards.gems || rewards.xp), why = mine?.paid?.why ? UNPAID[mine.paid.why] : '';
  const words = !mine ? '¡Qué partida! ¿Te sientas en la siguiente?' : won ? line('win', '¡Qué final! ¡Así se juega!') : line('end', '¡Vaya partida! ¿Otra?');
  mount(said, Bubble(words));
  const prize = h('section.cla-panel.cla-premio', { aria: { label: 'Lo que te llevas' } }, h('span.cla-premio__guia', { aria: { hidden: 'true' } }, guideEl({ size: null, mood: won ? 'celebrate' : 'happy', animated: true })),
    h('div', said, any ? h('div.cla-premio__f', h('span', 'Te llevas'), RewardChips(rewards)) : null, why ? h('p.cla-fino', why) : null));

  /* ---------- mis cálculos, o lo mejor de la partida ---------- */
  const back = me?.back ?? 'galaxia', moments = final.moments ?? [];
  const sums = calc ? h('section.cla-panel.cla-cuentas', h('div.cla-h', h('h2', 'Tus cálculos'), h('b.cla-nota', `${calc.right} de ${calc.total}`)),
    h('ul.cla-buenos', moments.slice(0, 2).map((m) => momentRow(m, back))), reviewBox,
    h('details.cla-todas', { open: calc.list.length <= 8 }, h('summary', h('span', 'Todas'), iconNode('down')), h('ul', calc.list.map(({ text, result, ok, value }) => h('li', { class: ok ? 'es-bien' : 'es-otra' }, iconNode(ok ? 'check' : 'info'), h('span', `${text} = `, h('b', String(result))), ok ? null : h('small', value === null || value === undefined ? 'sin contestar' : `pusiste ${value}`))))))
    : null;
  const best = !calc && moments.length ? h('section.cla-panel.cla-momentos', h('h2', 'Lo mejor de la partida'), h('ul', moments.map((m) => momentRow(m, back)))) : null;

  /* ---------- ¡Otra! ---------- */
  const status = h('p.cla-final__estado', { role: 'status' }), emotes = emoteBar(ctx, { variant: 'compact', anchor: (id) => rows.get(id)?.querySelector('.cla-cara'), avoid: '.cla-lista b, .cla-final h1, .cla-podio, .cla-premio__dice' });
  for (const [id, row] of rows) row.prepend(emotes.tap(id));
  const again = Button({ label: '¡Otra!', icon: 'recargar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'otra' }, attrs: { 'data-autofocus': '' }, onClick: () => { want(!wants()); } });
  const leave = Button({ label: 'Salir', variant: 'secondary', size: 'lg', sound: 'back', dataset: { act: 'salir' }, onClick: () => env.exit() });
  /** Los que están y quieren otra, jugaran o miraran. Quien ha llegado con la partida empezada ya cuenta: su botón sale marcado. */
  const wants = () => [...room.people, ...room.watching].some((p) => p.id === room.you.id && p.again);
  async function want(yes) {
    if (sending || over) return;
    sending = true;
    try { await tables.again(yes); } catch (e) { enterError(ctx, e, env.go); } finally { sending = false; if (!dead) paint(); }
  }
  function paint() {
    const here = room.people.filter((p) => p.connected && p.id !== room.you.id), yes = [...here, ...room.watching.filter((p) => p.id !== room.you.id)].filter((p) => p.again), left = room.clock?.kind === 'again' ? Math.ceil(tables.left(room.clock.endsAt) / 1000) : null, on = wants();
    again.hidden = over; emotes.el.hidden = over || room.you.seat === null;
    if (again.dataset.on !== String(on)) { again.dataset.on = String(on); again.setLabel(on ? '¡Vale!' : '¡Otra!'); again.setAttribute('aria-pressed', String(on)); again.setAttribute('aria-label', on ? 'Otra: has dicho que sí. Toca para cambiarlo' : '¡Otra!'); }
    const others = yes.length ? `${listText(yes.map((p) => p.name))} ${yes.length === 1 ? 'quiere' : 'quieren'} otra` : '';
    const text = over ? 'Esta sala ya se ha cerrado.' : left !== null ? `${on || !others ? '' : `${others}. `}Empieza en ${Math.max(0, left)}…`
      : !here.length && !room.watching.length ? 'Ya no queda nadie más en la sala.' : on ? 'Esperando a los demás…' : others;
    if (status.textContent !== text) status.textContent = text;
    // con el segundero a la vista, el lector de pantalla lo oye una vez y no diez
    status.setAttribute('aria-live', left !== null && left < room.clock.ms / 1000 - 1 ? 'off' : 'polite');
    for (const [id, row] of rows) { const p = room.people.find((x) => x.id === id); row.classList.toggle('es-fuera', !p?.connected); row.classList.toggle('es-otra', !!p?.again); }
    const count = over ? '' : tally(room);
    tallyEl.hidden = !count; if (tallyEl.textContent !== count) tallyEl.textContent = count;
  }
  const ticking = setInterval(() => { if (room.clock?.kind === 'again') paint(); }, 250);

  const el = h('div.cla-final', { class: { 'es-ganar': won } }, h('span.cla-final__rayos', { aria: { hidden: 'true' } }), h('div.cla-final__in',
    h('div.cla-final__podio', h('h1', { tabindex: '-1' }, title), sub ? h('p.cla-final__sub', sub) : null, quickLine, podium, h('ul.cla-lista', { class: { 'es-ancha': points || order.some((p) => p.name.length > 7) }, aria: { label: points ? 'Los puntos de cada cual' : 'Las cartas que le quedaban a cada cual' } }, [...rows.values()]), board, tallyEl),
    h('div.cla-final__lado', mine ? prize : h('section.cla-panel.cla-premio', h('span.cla-premio__guia', { aria: { hidden: 'true' } }, guideEl({ size: null, mood: 'happy', animated: true })), h('div', said)), sums, best)),
  h('footer.cla-pie', emotes.el, status, leave, again));
  paint();

  /* ---------- ceremonia ---------- */
  // lo que tenía antes de «¡Y además…!»: lo de acabar ya se ha visto arriba, y sin esto el contador saldría de cero
  const walletBefore = Promise.resolve(ctx.session.refresh()).catch(() => null).then(() => before(ctx.session.me, rewards ?? {}));
  if (live) { ctx.sfx.play(won ? 'win' : 'reveal'); if (won) ctx.timeout(() => { if (!dead) ctx.fx?.confetti?.(); }, 250); }
  ctx.timeout(async () => {
    if (dead || !rewards || !live) return;
    if (isBigReward(rewards)) await showRewards({ ...rewards, coins: 0, xp: 0 }, { signal: news.signal, title: '¡Y además…!', before: await walletBefore });
    if (!dead && !news.signal.aborted) { await guideNews(rewards, { signal: news.signal }); emoteNews(rewards, { signal: news.signal }); }
  }, 2600);
  // una vez, tras cinco seguidas: no impide nada
  const played = (env.streak = live ? (env.streak ?? 0) + 1 : env.streak ?? 1);
  if (played === LIMITS.breakAfter) ctx.timeout(() => { if (!dead) mount(said, Bubble('¡Qué rato más bueno! ¿Un descansito?')); }, 3200);

  return {
    el,
    update(next) { if (next) room = next; else over = true; paint(); },
    onEmote: (m) => emotes.show(m),
    destroy() { dead = true; clearInterval(ticking); news.abort(); emotes.destroy(); },
  };
}
