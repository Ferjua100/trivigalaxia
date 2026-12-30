// TriviGalaxia · «El Gran Viaje» · PASAPORTE Y MOMENTOS, comunes a todos los mapas (capas HTML sobre la pantalla).
// El pasaporte de cada jugador, el paso a la pregunta, ganar un emblema, la casilla de Lumi, la victoria, los carteles
// breves y la capa modal que usan todos. Nada de esto sabe qué mapa se está jugando.
import { g, P, C, f, stroke, root, defs, tint, starD } from '../core.js';
import { planetEl } from '../planets.js';
import { avatarEl } from '../avatars.js';
import { lumiEl } from '../mascot.js';           // solo en su casilla; en lo demás, el guía de quien mira (docs/GUIAS.md §2)
import { guideEl } from '../guias/index.js';
import { TAU, RAD, GOLD, GOLD_INK, wait, calm, h } from './base.js';
import { tripPacks, shortName } from './reglas.js';
import { avatarUse, emblemEl, shapeEl, greatStarEl } from './piezas.js';
import { itemEl, itemSlotEl } from '../viaje/objetos.js';

// ═════════════════════════ Pasaporte ═════════════════════════
const btn = (label, onclick, cls = 'btn--primary') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, [h('span', { class: 'btn__face' }, [h('span', { class: 'btn__label', text: label })])]);
/**
 * Pasaporte de un jugador: una libreta con su lomo de color, su foto (el avatar, con la chapa de su forma), curso y puntos,
 * el marcador grande «2/6» y la página de sellos, con un hueco por planeta de la partida.
 * @param {{name:string, avatar:string|object, color:string, shape:string, emblems:string[], grade?:string, points?:number}} player
 *   Si juega con objetos: `hits` (0 a 3), las estrellitas del premio, bajo la cuenta; `item` (id o null) pone su hueco tras los sellos, y una chapa en la foto cuando la página no cabe. `away`: «Descansando».
 * @param {Array} packs  los planetas de la partida
 * @param {{compact?:boolean}} o  compact: una sola fila (para 5 y 6 jugadores o pantallas pequeñas)
 * @returns {HTMLElement & { refresh(), setTurn(on), slotOf(packId), stamp(packId), hitAt(i), star(i), party() }}
 * En pantallas pequeñas el CSS lo encoge solo: libreta mini, ficha de dos líneas (5 y 6 jugadores) o chapa de avatar y cuenta.
 */
const HITS = 3, hitStar = () => { const s = root('-12 -12 24 24', { size: null, cls: 'tb-hit__s' }); s.append(P(starD(0, 0.6, 10.6, 5.2), 'currentColor', stroke('#3B2500', 2.4))); return s; };
export function passportEl(player, packs, { compact = false } = {}) {
  packs = tripPacks(packs);
  const name = String(player.name ?? '').trim() || '?';
  const meta = h('span', { class: 'tb-pass__meta' }), count = h('b', { class: 'tb-pass__num' });
  const slots = packs.map((pk) => h('span', { class: 'tb-slot', 'data-pack': pk.id }));
  const bag = player.item === undefined ? [] : [h('span', { class: 'tb-pass__item' }), h('span', { class: 'tb-pass__bag', 'aria-hidden': 'true' })];
  // las estrellitas del premio: solo si en la partida hay objetos (player.hits definido)
  const hits = player.hits === undefined ? null : h('span', { class: 'tb-pass__hits', role: 'img' }, Array.from({ length: HITS }, () => h('i', { class: 'tb-hit' }, [hitStar()])));
  const card = h('article', { class: `tb-pass${compact ? ' tb-pass--compact' : ''}${name.length > 8 ? ' es-largo' : ''}`, 'aria-label': `Pasaporte de ${name}` }, [
    h('span', { class: 'tb-pass__av' }, [avatarUse(player.avatar, { title: name }), shapeEl(player, { size: null }), bag[1]].filter(Boolean)),
    h('div', { class: 'tb-pass__id' }, [h('b', { class: 'tb-pass__name', text: name }), meta, h('span', { class: 'tb-pass__flag', text: 'Le toca' })]),
    h('span', { class: 'tb-pass__count' }, [count, h('span', { text: `/${packs.length}` })]), hits,
    h('div', { class: 'tb-pass__page' }, [...slots, bag[0]].filter(Boolean)),
  ].filter(Boolean));
  card.style.setProperty('--pc', player.color);
  const paint = (slot, pk) => { const has = player.emblems.includes(pk.id); if (slot.dataset.has !== String(has)) { slot.dataset.has = has; slot.replaceChildren(emblemEl(pk, { size: null, earned: has })); } };
  card.refresh = () => {
    slots.forEach((s, i) => paint(s, packs[i]));
    count.textContent = player.emblems.length;
    if (bag.length && bag[0].dataset.item !== String(player.item)) { bag[0].dataset.item = player.item; bag[0].replaceChildren(player.item ? itemEl(player.item) : itemSlotEl({ title: 'Sin objeto' })); bag[1].replaceChildren(...(player.item ? [itemEl(player.item, { title: null })] : [])); }
    if (hits) { hits.setAttribute('aria-label', `${player.hits} de ${HITS} estrellitas para un truco del dado`); [...hits.children].forEach((e, i) => e.classList.toggle('is-on', i < player.hits)); }
    card.classList.toggle('is-away', !!player.away);
    meta.textContent = player.away ? 'Descansando' : [compact && player.points != null ? null : player.grade, player.points != null ? `${player.points} puntos` : null].filter(Boolean).join(' · ');
    card.querySelector('.tb-pass__count').setAttribute('aria-label', `${player.emblems.length} de ${packs.length} emblemas`);
    card.classList.toggle('is-full', player.emblems.length >= packs.length);
    return card;
  };
  card.setTurn = (on) => { card.classList.toggle('is-turn', !!on); return card; };
  card.slotOf = (packId) => slots[packs.findIndex((p) => p.id === packId)] ?? null;
  /** Estampa el sello recién ganado (el jugador ya debe tenerlo en `emblems`): en el mismo instante cambia el hueco y salta el contador. */
  card.stamp = (packId) => {
    const s = card.slotOf(packId), cnt = card.querySelector('.tb-pass__count');
    card.refresh();
    for (const e of [s, cnt]) if (e) { e.classList.remove('is-stamped'); void e.offsetWidth; e.classList.add('is-stamped'); }
    return card;
  };
  /** Las estrellitas: dónde está la número `i` (para que la que vuela caiga en ella), cómo se enciende y la fiesta de las tres. */
  card.hitAt = (i) => hits?.children[i] ?? null;
  card.star = (i) => { const e = card.hitAt(i); if (e) { e.classList.remove('is-new'); void e.offsetWidth; e.classList.add('is-new'); } return card; };
  card.party = () => { if (hits) { hits.classList.remove('is-party'); void hits.offsetWidth; hits.classList.add('is-party'); } return card; };
  return card.refresh();
}

/** Una estrellita que vuela desde un punto de la ventana hasta `target`. Con «menos movimiento» (o sin sitio al que ir) no vuela nada. */
export async function flyStar(host, from, target, ms = 460) {
  const b = target?.getBoundingClientRect();
  if (calm() || !b?.width) return;
  const e = h('span', { class: 'tb-fly-emblem tb-fly-star', 'aria-hidden': 'true' }, [hitStar()]);
  Object.assign(e.style, { left: `${from.x}px`, top: `${from.y}px` });
  host.append(e);
  const x = b.left + b.width / 2 - from.x, y = b.top + b.height / 2 - from.y;
  await e.animate([{ transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%, -140%) scale(1.25) rotate(-20deg)', opacity: 1, offset: 0.35 }, { transform: `translate(calc(${x}px - 50%), calc(${y}px - 50%)) scale(.4) rotate(200deg)`, opacity: 1 }], { duration: ms, easing: 'cubic-bezier(.4,.1,.5,1)' }).finished.catch(() => {});
  e.remove();
}

// ═════════════════════════ Ceremonias y momentos (capas HTML sobre la pantalla) ═════════════════════════
/**
 * Convierte `over` (ya montada dentro de `host`) en una capa modal de verdad: aria-modal, el resto de `host` queda inerte
 * (ni el ratón ni el tabulador ni el lector de pantalla llegan al mapa de debajo) y el foco entra en la capa.
 * Devuelve la función que lo deshace y devuelve el foco a donde estaba. Las ceremonias de este módulo ya la usan.
 * @param {HTMLElement} host   @param {HTMLElement} over   @param {{focus?:Element|null}} o  focus: a dónde va el foco
 */
export function modalLayer(host, over, { focus = null } = {}) {
  const back = document.activeElement, held = [...host.children].filter((c) => c !== over && !c.inert);
  over.setAttribute('aria-modal', 'true');
  for (const c of held) c.inert = true;
  const to = focus ?? over.querySelector('button:not([disabled]), [tabindex="-1"], [tabindex="0"]');
  if (to) { if (!to.matches('button, a, input, [tabindex]')) to.setAttribute('tabindex', '-1'); to.focus({ preventScroll: true }); }
  let done = false;
  return () => { if (done) return; done = true; for (const c of held) c.inert = false; if (back?.isConnected && back !== document.body) back.focus?.({ preventScroll: true }); };
}
function raysEl(color, cls = '') {
  const s = root('-100 -100 200 200', { cls: `tb-rays ${cls}`.trim() }), d = defs();
  let dd = '';
  for (let i = 0; i < 14; i++) { const a = i * 360 / 14, w = 6.4; dd += `M0 0L${f(Math.cos((a - w) * RAD) * 100)} ${f(Math.sin((a - w) * RAD) * 100)}L${f(Math.cos((a + w) * RAD) * 100)} ${f(Math.sin((a + w) * RAD) * 100)}Z`; }
  s.appendChild(d.el);
  s.appendChild(g({ class: 'tb-spin tb-spin--mid' }, [P(dd, d.rad([[0, tint(color, 0.55), 0.85], [0.5, color, 0.42], [1, color, 0]], 0, 0, 100, true))]));
  return s;
}
function confetti(n, colors, cls = 'tb-conf') {
  const out = [];
  for (let i = 0; i < n; i++) {
    const e = h('i', { class: `${cls} ${cls}--${i % 3}` }), a = i / n * TAU + Math.random() * 0.3, dist = 26 + Math.random() * 30;
    e.style.setProperty('--dx', `${f(Math.cos(a) * dist)}vmin`); e.style.setProperty('--dy', `${f(Math.sin(a) * dist * 0.8 - 6)}vmin`);
    e.style.setProperty('--x', `${f(Math.random() * 100)}%`); e.style.setProperty('--rot', `${Math.round(Math.random() * 720 - 360)}deg`);
    e.style.setProperty('--col', colors[i % colors.length]); e.style.setProperty('--del', `${(i % 9) * 0.07 + Math.random() * 0.1}s`); e.style.setProperty('--dur', `${f(2.6 + Math.random() * 2.2)}s`);
    out.push(e);
  }
  return out;
}
/**
 * Ganar un emblema: rayos del color del planeta, el sello dorado con el planeta y su cara, el nombre gigante y debajo la
 * tira «Pasaporte de …» con el hueco que se ilumina. Al pulsar «¡Genial!» el sello vuela hasta `target` (su hueco del
 * pasaporte de la pantalla) y la promesa se cumple: ahí el llamante lo estampa con passport.stamp().
 * @param {HTMLElement} host  dónde se monta la capa (ocupa todo su hueco)
 * @param {{pack, player, packs, target?:Element|null, auto?:number, hold?:boolean, say?:string}} o   say: lo que dice el guía
 *   player.emblems todavía SIN el nuevo · auto: ms para cerrarse sola (0 = espera al botón) · hold: no se cierra (capturas)
 */
export async function emblemCeremony(host, { pack, player, packs, target = null, auto = 0, hold = false, say = '¡Bravo! ¡Uno más para tu pasaporte!' }) {
  packs = tripPacks(packs); pack = packs.find((x) => x.id === pack.id) ?? tripPacks([pack])[0];
  const [c0] = pack.colors, n = new Set([...player.emblems, pack.id]).size, pname = String(player.name ?? '').trim() || '?';
  const big = emblemEl(pack, { size: null, ribbons: true });
  const strip = h('div', { class: 'tb-cer__strip' }, [
    h('span', { class: 'tb-cer__av' }, [avatarUse(player.avatar)]),
    h('div', { class: 'tb-cer__who' }, [h('b', { text: `Pasaporte de ${pname}` }), h('span', { text: `${n} de ${packs.length} emblemas` })]),
    h('div', { class: 'tb-cer__slots' }, packs.map((pk) => h('span', { class: `tb-slot${pk.id === pack.id ? ' is-new' : ''}` }, [emblemEl(pk, { size: null, earned: pk.id === pack.id || player.emblems.includes(pk.id) })]))),
  ]);
  let done; const closed = new Promise((res) => { done = res; });
  const ok = btn('¡Genial!', () => done());
  ok.classList.add('tb-cer__ok', 'btn--lg');
  const guide = guideEl({ size: null, mood: 'cheer', animated: true });
  const over = h('div', { class: 'tb-cer', role: 'dialog', 'aria-label': `Emblema de ${shortName(pack)} conseguido` }, [
    h('div', { class: 'tb-cer__veil' }),
    h('div', { class: 'tb-cer__box' }, [
      h('p', { class: 'tb-cer__kick', text: '¡Emblema conseguido!' }),
      h('div', { class: 'tb-cer__medal' }, [raysEl(c0), h('div', { class: 'tb-cer__emblem' }, [big]), ...confetti(26, ['#FFE066', '#FFFFFF', c0, tint(c0, 0.5), '#FF7AD9', '#35E6D2'])]),
      h('h2', { class: 'tb-cer__name', text: shortName(pack) }),
      strip, ok,
    ]),
    h('div', { class: 'tb-cer__lumi' }, [h('p', { class: 'tb-cer__say', text: say }), guide]),
  ]);
  over.style.setProperty('--pc', player.color); over.style.setProperty('--c0', c0); over.style.setProperty('--c0-hi', tint(c0, 0.55));
  host.appendChild(over);
  if (hold) return new Promise(() => {});
  const release = modalLayer(host, over, { focus: ok });
  if (auto) setTimeout(done, auto);
  await closed;
  // el sello vuela hasta su hueco del pasaporte
  if (target?.isConnected && !calm()) {
    const a = big.getBoundingClientRect(), b = target.getBoundingClientRect(), sz = a.width * 0.9;
    const fly = h('div', { class: 'tb-fly-emblem' }, [emblemEl(pack, { size: null })]);
    Object.assign(fly.style, { width: `${sz}px`, height: `${sz}px`, left: `${a.left + a.width / 2 - sz / 2}px`, top: `${a.top + a.height * 0.42 - sz / 2}px` });
    document.body.appendChild(fly);
    over.classList.add('is-out');
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height * 0.42), sc = b.width / sz;
    await fly.animate([{ transform: 'translate(0, 0) scale(1) rotate(0deg)' }, { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 70}px) scale(${(1 + sc) / 2 + 0.1}) rotate(-14deg)`, offset: 0.5 }, { transform: `translate(${dx}px, ${dy}px) scale(${sc}) rotate(0deg)` }], { duration: 820, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }).finished.catch(() => {});
    fly.remove();
  } else { over.classList.add('is-out'); await wait(calm() ? 0 : 300); }
  over.remove(); release();
}

/**
 * Fin de la partida: la Gran Estrella a lo grande, quien gana (uno o varios, con la misma corona) delante, y todos los viajeros con sus
 * emblemas y su mención. Nadie lleva puesto. Devuelve la capa (con .close()).
 * @param {HTMLElement} host
 * @param {{winner?:object, winners?:Array, players:Array, packs:Array, title?:string, mentions?:Map<object,string>, beside?:Function, extra?:Node|null, buttons?:Node[], onAgain?:Function, onExit?:Function}} o
 *   winners: vacía si no gana nadie · title: sustituye a «¡X ha conquistado la Gran Estrella!» · mentions: jugador → frase (con ellas salen
 *   todos; sin ellas, los que no han ganado) · beside(jugador): lo que va junto a su cara en la lista (su guía) · extra: lo que va antes de los botones (premios) · buttons: en vez de los dos de siempre
 */
export function victoryCeremony(host, { winner, winners = winner ? [winner] : [], players, packs, title = null, sub = null, mentions = null, beside = null, extra = null, buttons = null, onAgain, onExit }) {
  packs = tripPacks(packs);
  const many = winners.length > 1, names = new Intl.ListFormat('es').format(winners.map((p) => p.name)), rows = mentions ? players : players.filter((p) => !winners.includes(p));
  const won = winners.length ? packs.filter((pk) => winners.every((w) => w.emblems.includes(pk.id))) : [];
  const crownEl = () => {
    const crown = root('-40 -30 80 52', { cls: 'tb-vic__crown' }), cd = defs();
    crown.appendChild(cd.el);
    crown.appendChild(g(null, [P('M-34 18L-38 -18L-17 -2L0 -26L17 -2L38 -18L34 18Z', cd.lin([[0, GOLD[0]], [0.5, GOLD[1]], [1, GOLD[2]]]), stroke(GOLD_INK, 3.4)), P('M-30 10H30', null, stroke('#FFFBE0', 3, { opacity: 0.8 })), C(0, 4, 4.6, '#FF5B8A', stroke(GOLD_INK, 1.6)), C(-18, 6, 3.4, '#35C8F5', stroke(GOLD_INK, 1.4)), C(18, 6, 3.4, '#3DDC84', stroke(GOLD_INK, 1.4)), C(0, -26, 4, '#FFFBE0', stroke(GOLD_INK, 1.6)), C(-38, -18, 3.4, '#FFFBE0', stroke(GOLD_INK, 1.4)), C(38, -18, 3.4, '#FFFBE0', stroke(GOLD_INK, 1.4))]));
    return crown;
  };
  const heroEl = (p) => { const e = h('div', { class: 'tb-vic__winner' }, [crownEl(), h('span', { class: 'tb-vic__av' }, [avatarEl(p.avatar, { size: null, animated: !many, title: p.name }), shapeEl(p, { size: null })])]); e.style.setProperty('--pc', p.color); return e; };
  const said = title ?? (winners.length ? `¡${names} ${many ? 'han' : 'ha'} conquistado la Gran Estrella!` : '¡Fin del viaje!');
  const over = h('div', { class: `tb-vic${many ? ` tb-vic--varios tb-vic--${winners.length}` : ''}${mentions ? ' tb-vic--menciones' : ''}`, role: 'dialog', 'aria-label': said }, [
    h('div', { class: 'tb-vic__veil' }),
    h('div', { class: 'tb-vic__sky' }, confetti(46, ['#FFE066', '#FFFFFF', '#FF7AD9', '#35E6D2', '#B58CFF', winners[0]?.color ?? '#7BE7F7'], 'tb-rain')),
    h('div', { class: 'tb-vic__box' }, [
      h('p', { class: 'tb-vic__kick', text: '¡Fin del Gran Viaje!' }),
      h('div', { class: 'tb-vic__hero' }, [
        raysEl('#FFD23F', 'tb-vic__rays'),
        h('div', { class: 'tb-vic__star' }, [greatStarEl({ size: null, animated: true })]),
        many ? h('div', { class: 'tb-vic__winners' }, winners.map(heroEl)) : winners.length ? heroEl(winners[0]) : null,
      ]),
      h('h2', { class: 'tb-vic__title' }, title || !winners.length ? [said] : ['¡', h('b', { text: names }), ` ${many ? 'han' : 'ha'} conquistado la Gran Estrella!`]),
      sub ? h('p', { class: 'tb-vic__sub', text: sub }) : null,
      won.length ? h('div', { class: 'tb-vic__emblems', role: 'img', 'aria-label': `Sus emblemas: ${won.map(shortName).join(', ')}` }, won.map((pk, i) => { const e = h('span', { class: 'tb-vic__emblem' }, [emblemEl(pk, { size: null, ribbons: true })]); e.style.setProperty('--i', i); return e; })) : null,
      rows.length ? h('ul', { class: 'tb-vic__rest', 'aria-label': mentions ? 'Quienes han viajado' : 'Los demás viajeros' }, rows.map((p) => {
        const n = h('span', { class: 'tb-vic__n', text: `${p.emblems.length}/${packs.length}` }), li = h('li', { class: 'tb-vic__row' }, [h('span', { class: 'tb-vic__rav' }, [avatarUse(p.avatar)]), beside?.(p) ?? null, h('span', { class: 'tb-vic__who' }, [h('b', { text: p.name }), mentions?.get(p) ? h('small', { text: mentions.get(p) }) : null]), n]);
        n.setAttribute('role', 'img'); n.setAttribute('aria-label', `${p.emblems.length} de ${packs.length} emblemas`);
        li.style.setProperty('--pc', p.color);
        return li;
      })) : null,
      extra ? h('div', { class: 'tb-vic__extra' }, [extra]) : null,
      h('div', { class: 'tb-vic__btns' }, buttons ?? [onAgain ? btn('Jugar otra vez', () => onAgain(), 'btn--primary btn--lg') : null, onExit ? btn('Salir', () => onExit(), 'btn--secondary btn--lg') : null]),
    ]),
  ]);
  over.style.setProperty('--pc', winners[0]?.color ?? '#7BE7F7');
  host.appendChild(over);
  const release = modalLayer(host, over, { focus: over.querySelector('.tb-vic__btns > .btn:not([hidden])') ?? over.querySelector('.tb-vic__title') });
  over.close = () => { over.remove(); release(); };
  return over;
}

/**
 * Paso a la pregunta: el planeta de la casilla crece desde su sitio en el mapa hasta el centro, con un rótulo, y se
 * recoge. Se cumple cuando toca enseñar la pregunta (el tablero se queda montado y en pausa debajo).
 * @param {HTMLElement} host
 * @param {{pack, from?:{x:number,y:number}, kick?:string, title?:string, sub?:string, ms?:number}} o   from: board.pointOf(casilla)
 */
export async function questionIntro(host, { pack, from = null, kick = 'Casilla de planeta', title, sub = '', ms = 1500 }) {
  if (calm()) return;
  pack = tripPacks([pack])[0];
  const hr = host.getBoundingClientRect();
  const over = h('div', { class: 'tb-ask', role: 'status' }, [
    h('div', { class: 'tb-ask__veil' }),
    h('div', { class: 'tb-ask__box' }, [
      h('div', { class: 'tb-ask__planet' }, [raysEl(pack.colors[0], 'tb-ask__rays'), planetEl(pack, { size: null, face: true, animated: true })]),
      h('p', { class: 'tb-ask__kick', text: kick }),
      h('h2', { class: 'tb-ask__title' }, title ? [title] : ['Pregunta de ', h('b', { text: shortName(pack) })]),
      sub ? h('p', { class: 'tb-ask__sub', text: sub }) : null,
    ]),
  ]);
  over.style.setProperty('--c0', pack.colors[0]); over.style.setProperty('--c0-hi', tint(pack.colors[0], 0.55));
  over.style.setProperty('--ox', `${f((from?.x ?? hr.left + hr.width / 2) - hr.left - hr.width / 2)}px`); over.style.setProperty('--oy', `${f((from?.y ?? hr.top + hr.height / 2) - hr.top - hr.height * 0.4)}px`);
  host.appendChild(over);
  await wait(ms);
  over.classList.add('is-out');
  await wait(260);
  over.remove();
}

/**
 * Casilla de Lumi: la mascota pregunta de qué planeta quieres la pregunta. Se cumple con el planeta elegido.
 * @param {HTMLElement} host
 * @param {{packs:Array, player?:object}} o
 */
export function planetChooser(host, { packs, player = null }) {
  packs = tripPacks(packs);
  return new Promise((res) => {
    let release = () => {};
    const lumi = lumiEl({ size: null, mood: 'point', animated: true });
    const over = h('div', { class: 'tb-pick', role: 'dialog', 'aria-label': 'Casilla de Lumi: elige planeta' }, [
      h('div', { class: 'tb-pick__veil' }),
      h('div', { class: 'tb-pick__box' }, [
        h('div', { class: 'tb-pick__head' }, [h('div', { class: 'tb-pick__lumi' }, [lumi]), h('div', null, [h('p', { class: 'tb-pick__kick', text: '¡Casilla de Lumi!' }), h('h2', { class: 'tb-pick__title', text: player?.name ? `${player.name}, ¿de qué planeta quieres la pregunta?` : '¿De qué planeta quieres la pregunta?' })])]),
        h('div', { class: `tb-pick__grid tb-pick__grid--${packs.length}` }, packs.map((pk, i) => {
          const b = h('button', { type: 'button', class: 'tb-pick__opt', onclick: () => { over.remove(); release(); res(pk); } }, [h('span', { class: 'tb-pick__planet' }, [planetEl(pk, { size: null, face: true, animated: false })]), h('b', { text: shortName(pk) }), h('span', { text: pk.subject ?? '' })]);
          b.style.setProperty('--c0', pk.colors[0]); b.style.setProperty('--c1', pk.colors[1]); b.style.setProperty('--i', i);
          return b;
        })),
      ]),
    ]);
    host.appendChild(over);
    release = modalLayer(host, over);
  });
}

/** Cartel breve sobre el tablero («¡Tiras otra vez!», «¡Atajo!»…). Se quita solo. top: arriba, para no tapar el centro del mapa. */
export async function boardBanner(host, { text: str, icon = null, color = '#FFD166', ms = 1300, top = false }) {
  const b = h('div', { class: `tb-banner${top ? ' tb-banner--top' : ''}`, role: 'status' }, [icon ? h('span', { class: 'tb-banner__ico' }, [icon]) : null, h('b', { text: str })]);
  b.style.setProperty('--c0', color);
  host.appendChild(b);
  await wait(calm() ? ms * 0.7 : ms);
  b.classList.add('is-out');
  await wait(calm() ? 0 : 220);
  b.remove();
}
