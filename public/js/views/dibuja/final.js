// Clásicos · DIBUJA Y ADIVINA · EL FINAL Y LA GALERÍA (docs/DIBUJA.md §3.6, §6.1 y §14.3). La monta views/clasicos-sala.js.
//
//   DrawFinal(env, { live }) → { el, update(room | null), onEmote(msg), destroy() }     env: { ctx, code, go, exit }. live: se acaba de ver el último dibujo
//   headline(room) · bestOf(room) · noteOf(dibujo, { voice })      quién ha ganado y lo nuestro · «Lo mejor de la partida» · el pie de cada cuadro. Sin pantalla, para probarlas
//
// Se dice quién ha llegado y lo que ha hecho bien cada cual; nunca quién ha quedado detrás, ni de quién es un dibujo (a ti, «El tuyo»). Las láminas se piden de una en
// una: la que ha parado el profe no llega, y la que ha borrado llega en blanco y no se cuelga. update(null): la sala se ha cerrado, y los resultados se quedan.
import { h, mount, listText } from '/js/core/dom.js';
import { Button, RewardChips, iconNode, openModal, showRewards, toast } from '/js/ui/index.js';
import { closeAllModals } from '/js/ui/modal.js';
import { guideNews } from '/js/online/guide-news.js';
import { ws } from '/js/core/ws.js';
import { isBigReward } from '/js/views/inicio/comun.js';
import { floatEmote } from '/js/views/sala/comun.js';
import { EMOTES } from '/shared/constants.js';
import { tables } from '/js/online/tables-client.js';
import { CALM_EMOTES } from '/shared/clasicos/online.js';
import { UNPAID } from '/shared/clasicos/premios.js';
import { BEST, ENDS, MOMENTS, TEAMS } from '/shared/clasicos/dibuja/opciones.js';
import { drawingFrom, isBlank, sheetId } from '/shared/clasicos/dibuja/tinta.js';
import { enterError } from '../clasicos/comun.js';
import { abiertoEl, colgadoEl, finalEl } from './fuera.js';
import { mountLamina } from './lamina.js';
import { botonEl } from './piezas.js';
import { tapadaEl } from './profe.js';
import { createRed } from './red.js';

const NUMBERS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'], TIMES = ['', 'A la primera', 'A la segunda', 'A la tercera', 'A la cuarta', 'A la quinta', 'A la sexta', 'A la séptima', 'A la octava', 'A la novena', 'A la décima'];
const QUICK = 10;                 // segundos: acertar antes se dice en el pie
const REMATCH = '¡Vaya dibujos! ¿La revancha?';
const teamName = (i) => TEAMS[i]?.name ?? '';
const fill = (text, o) => text.replace(/\{(\w+)\}/g, (_, key) => o[key] ?? '');
/** Hasta el primer «!» o punto, lo que se lee en grande; lo demás, debajo. */
function twoLines(text) { const at = text.search(/[!.]/), title = at < 0 ? text : text.slice(0, at + 1); return [title.replace(/\.$/, ''), at < 0 ? '' : text.slice(at + 1).trim()]; }

/** Quién ha ganado y lo nuestro. En dorado (`mine`) solo si es mi equipo, o soy yo. → lo que necesita finalEl */
export function headline(room) {
  const { final, state, people, you, config } = room, { reason, winners } = final, at = (seat) => people.find((p) => p.seat === seat), me = you.seat, looks = me === null, teams = state.teams ?? [];
  const face = (seats) => seats.map(at).filter(Boolean).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, frame: p.frame, team: TEAMS[teams.findIndex((t) => t.seats.includes(p.seat))]?.id ?? null }));
  const ours = teams.findIndex((t) => t.seats.includes(me)), won = teams.map((t, i) => i).filter((i) => teams[i].seats.some((s) => winners.includes(s))), mine = !looks && winners.includes(me), again = '¡Qué partida! ¿Te sientas en la siguiente?';
  if (['alone', 'broken', 'teacher'].includes(reason) || !ENDS[reason]) { const [title, line] = twoLines(ENDS[reason] ?? ENDS.alone); return { title, line: line || (state.log?.length ? 'Los dibujos siguen aquí.' : ''), mine: true, people: [] }; }
  if (reason === 'duo') {
    const n = state.hits[0] + state.hits[1];
    if (!n) return { title: '¡Vaya dibujos!', line: looks ? again : '¿La revancha?', mine: true, people: face([0, 1]) };
    return { title: looks ? `Han sacado ${n}.` : fill(ENDS.duo, { n }), line: looks ? again : n < 2 ? REMATCH : '¡Qué bien os entendéis!', count: n, mine: true, people: face([0, 1]) };
  }
  if (config.mode === 'all') {
    const who = face(winners), n = state.you?.points ?? 0;
    return { title: !who.length ? 'Se acabó la partida' : who.length > 1 ? `¡${listText(who.map((p) => p.name))} tienen más puntos!` : fill(ENDS.points, { name: who[0].name }), who, mine: mine || !who.length, people: [],
      line: looks ? again : n < 2 ? REMATCH : `Tú, ${n} puntos. ¡Bien jugado!` };
  }
  const [title, more] = reason === 'tie' ? twoLines(ENDS.tie) : [fill(ENDS[reason], { team: teamName(state.end?.team ?? won[0]) }), ''], base = { title, team: won.map((i) => TEAMS[i].id), mine: mine || reason === 'together', people: face(teams[looks ? won[0] : ours]?.seats ?? []) };
  if (looks) return { ...base, line: again };
  if (mine) return { ...base, line: more || '¡Bien jugado, equipo!' };
  // lo nuestro, y que sea verdad: en «¡Todos a la vez!» no siempre se sabe qué equipo lo ha sacado, y entonces no se dice ningún número
  const right = (state.log ?? []).filter((x) => x.ok), sure = right.every((x) => !x.all || x.team !== undefined), n = right.filter((x) => (x.team === undefined ? teams[ours].seats.includes(x.drawers[0]) : x.team === ours)).length;
  return { ...base, line: sure && n > 1 ? `Habéis acertado ${n}. ¿La revancha?` : REMATCH };
}

/** Cuatro como mucho. Si ninguna es mía, la última deja sitio a la primera de las mías: nadie se queda sin la suya. → [{ who | icon, title, text }] */
export function bestOf(room) {
  const { final, state, people, you } = room, at = (seat) => { const p = people.find((x) => x.seat === seat), team = (state.teams ?? []).findIndex((t) => t.seats.includes(seat)); return p && { name: p.name, avatar: p.avatar, frame: p.frame, team: TEAMS[team]?.id ?? null }; };
  const words = (n, one) => (n === 1 ? one : NUMBERS[n] ?? String(n)), list = (final.best ?? []).filter((b) => BEST[b.id]).map((b) => {
    const [title, text] = twoLines(BEST[b.id]), o = { name: at(b.seat)?.name ?? 'Alguien', word: b.word?.toUpperCase(), n: words(b.n, 'un'), said: b.said && listText(b.said) }, say = (t) => fill(b.n === 1 ? t.replace('segundos', 'segundo').replace('dibujos', 'dibujo').replace('palabras', 'palabra') : t, o);
    return { ...(at(b.seat) ? { who: at(b.seat) } : { icon: 'cerebro' }), title: say(title), text: say(text), seat: b.seat };
  });
  const own = you.seat === null || list.some((b) => b.seat === you.seat) ? null : (final.moments ?? []).find((m) => MOMENTS[m.id]?.own && m.seat === you.seat);
  if (own) { const m = MOMENTS[own.id]; list.splice(3, list.length, { who: at(you.seat), title: own.n === 1 && m.one ? m.one : fill(m.text, { n: words(own.n, 'una') }), seat: you.seat }); }
  return list;
}

/** Lo que se lee debajo de cada cuadro. En voz alta el juego no ha oído cuántas dijeron. */
export function noteOf({ ok, all, secs, tries }, { voice = false } = {}) {
  if (!ok) return '¡Qué difícil!';
  if (all) return '¡Todos a la vez!';
  if (secs !== null && secs <= QUICK) return `En ${Math.max(1, secs)} ${secs <= 1 ? 'segundo' : 'segundos'}`;
  return voice || !tries ? '' : TIMES[tries] ?? `Con ${tries} intentos`;
}

export function DrawFinal(env, { live = false } = {}) {
  const { ctx } = env, first = tables.room, { final, you, config } = first, voice = config.answer === 'voice', prize = final.you?.rewards, news = new AbortController();
  let room = first, over = false, dead = false, sending = false, open = null;

  /* ---------- lo que te llevas ---------- */
  const any = prize && (prize.coins || prize.gems || prize.xp), why = UNPAID[final.you?.paid?.why] ?? '';
  const gain = any ? h('div.dib-gana__premio', h('b.sr-only', 'Te llevas'), RewardChips(prize, { size: 'sm' })) : null;

  /* ---------- dar ánimos: solo los amables ---------- */
  const cheer = botonEl('Dar ánimos', h('span.emoji', '😄'), { cls: 'es-gesto', onClick: () => { shut(tray.hidden); } });
  const tray = h('div.dib-animos', { role: 'group', aria: { label: 'Dar ánimos' }, hidden: true }, CALM_EMOTES.map((e) => h('button', { type: 'button', aria: { label: `Enviar ${e}` }, 'on:click': () => { shut(false); cheer.focus({ preventScroll: true }); tables.emote('emote', e).catch((err) => enterError(ctx, err, env.go)); } }, h('span.emoji', { aria: { hidden: 'true' } }, e))));
  function shut(show) { tray.hidden = !show; cheer.setAttribute('aria-expanded', String(show)); if (show) tray.querySelector('button').focus({ preventScroll: true }); }
  const outside = (e) => { if (!tray.hidden && !e.target.closest?.('.dib-final__cab')) shut(false); };
  document.addEventListener('pointerdown', outside, true);
  tray.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(false); cheer.focus({ preventScroll: true }); } });

  /* ---------- ¡Otra! ---------- */
  const status = h('p.dib-final__estado', { role: 'status' }), hollow = h('span.es-hueco');
  const again = Button({ label: '¡Otra!', icon: 'recargar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'otra' }, onClick: () => { want(!wants()); } });
  const leave = Button({ label: 'Salir', size: 'lg', variant: 'secondary', sound: 'back', dataset: { act: 'salir' }, onClick: () => env.exit() });
  const mine = () => [...room.people, ...room.watching].find((p) => p.id === room.you.id)?.again ?? null, wants = () => mine() === true;
  async function want(yes) {
    if (sending || over) return;
    sending = true;
    try { await tables.again(yes); } catch (e) { enterError(ctx, e, env.go); } finally { sending = false; if (!dead) paint(); }
  }
  /** Con dos que quieran, juega toda la mesa: hasta que contesta, su pantalla dice que se va a por otra, y cuánto falta. */
  function paint() {
    const others = [...room.people, ...room.watching].filter((p) => p.id !== room.you.id && p.connected !== false), yes = others.filter((p) => p.again).map((p) => p.name), left = room.clock?.kind === 'again' ? Math.max(0, Math.ceil(tables.left(room.clock.endsAt) / 1000)) : null, on = wants(), no = mine() === false && you.seat !== null;
    again.hidden = over; cheer.hidden = over || room.you.seat === null; if (cheer.hidden) tray.hidden = true;
    if (again.dataset.on !== String(on)) { again.dataset.on = String(on); again.setLabel(on ? '¡Vale!' : '¡Otra!'); again.setAttribute('aria-pressed', String(on)); again.setAttribute('aria-label', on ? 'Otra: has dicho que sí. Toca para cambiarlo' : '¡Otra!'); }
    const text = over ? 'Esta sala ya se ha cerrado.' : left !== null ? (no ? `Juegan otra sin ti. Empieza en ${left}` : on ? `Empieza en ${left}` : `Vamos a por otra: ${left}`) : !others.length ? 'Ya no queda nadie más en la sala.' : on ? 'Esperando a alguien más…' : yes.length ? `${listText(yes)} ${yes.length === 1 ? 'quiere' : 'quieren'} otra` : '';
    if (status.textContent !== text) status.textContent = text;
    status.hidden = !text;
    status.setAttribute('aria-live', left !== null && left < room.clock.ms / 1000 - 1 ? 'off' : 'polite');      // no se cantan los segundos
  }
  const ticking = setInterval(() => { if (room.clock?.kind === 'again') paint(); }, 250);

  /* ---------- la galería ---------- */
  const head = headline(first), el = finalEl({ ...head, best: bestOf(first), gain, why, cab: [botonEl('Salir de la partida', iconNode('back'), { onClick: () => { ctx.sfx.play('back'); env.exit(); } }), hollow, cheer, tray], actions: [again, leave] });
  el.classList.toggle('sin-lo-mejor', !el.querySelector('.dib-mejor li') && !gain);
  // cuánto falta: arriba, donde no mueve nada; con el final en una columna, pegado a los botones, que son lo que se queda a la vista
  const wide = matchMedia('(min-width: 64rem)'), seat = () => { if (wide.matches) hollow.append(status); else el.querySelector('.dib-final__pie').prepend(status); };
  wide.addEventListener?.('change', seat); seat();
  const wall = el.querySelector('.dib-galeria__l'), hanging = h('p.dib-galeria__nada', { role: 'status' }), told = new Set(), red = createRed(ws);
  /** En grande, y se vuelve a hacer. Lo que ya he avisado sale tapado, aquí y colgado. */
  function show(d, i, figure) {
    if (open) return;
    ctx.sfx.play('click');
    const { el: box, host } = abiertoEl({ word: d.word, note: d.note, mine: d.mine, onTell: tell }), m = openModal({ title: 'La galería', size: 'lg', class: 'dib-abierta', content: box });
    let sheet = null, cover = null;
    const play = () => { sheet ??= mountLamina(host, { log: d.log, label: d.word }); sheet.replay(); };
    function hide() {
      sheet?.finish(); cover = tapadaEl({ onShow: () => { cover.remove(); cover = null; figure.classList.remove('es-tapado'); play(); } });
      host.append(cover); figure.classList.add('es-tapado'); box.querySelector('.dib-abierto__p button')?.remove();
    }
    async function tell() {
      try {
        const r = await tables.tell(d.sheet);
        if (r?.ok === false) { toast('Ya has avisado varias veces. Díselo a tu profe.', { type: 'info', id: 'dibuja-aviso' }); return; }
        told.add(d.sheet); if (m.isOpen) { hide(); cover?.querySelector('button')?.focus({ preventScroll: true }); } else figure.classList.add('es-tapado');
      } catch (e) { enterError(ctx, e, env.go); }
    }
    open = m;
    if (told.has(d.sheet) && figure.classList.contains('es-tapado')) hide(); else requestAnimationFrame(() => { if (m.isOpen) play(); });
    if (told.has(d.sheet)) box.querySelector('.dib-abierto__p button')?.remove();
    m.closed.then(() => { open = null; sheet?.destroy(); figure.focus?.({ preventScroll: true }); });
  }
  async function hang() {
    const all = (first.state.log ?? []).flatMap((x) => x.drawers.map((who) => ({ sheet: sheetId(x.n, who), word: x.w, note: noteOf(x, { voice }), mine: who === you.seat })));
    let n = 0;
    hanging.textContent = all.length ? 'Colgando los dibujos…' : 'Esta vez no ha dado tiempo a dibujar.';
    wall.append(hanging);
    for (const one of all) {
      const log = await red.fetch(one.sheet).catch(() => null);
      if (dead) return;
      if (!log || isBlank(drawingFrom(log).ops)) continue;
      hanging.before(colgadoEl({ ...one, log }, n++, { onReplay: show }));
    }
    if (n) hanging.remove(); else hanging.textContent = 'Esta vez no hay dibujos que enseñar.';
  }
  hang().catch((e) => console.error('[Dibuja] galería', e));
  paint();

  /* ---------- ceremonia ---------- */
  // lo que tenía antes de «¡Y además…!»: lo de acabar ya se ha visto arriba, y sin esto el contador saldría de cero
  const before = Promise.resolve(ctx.session.refresh()).catch(() => null).then(() => { const { gems = 0, levelUps = [] } = prize ?? {}, up = (key) => levelUps.reduce((n, x) => n + (x.rewards?.[key] ?? 0), 0), { coins: c = 0, gems: g = 0 } = ctx.session.me ?? {}; return { coins: Math.max(0, c - up('coins')), gems: Math.max(0, g - gems - up('gems')) }; });
  if (live && head.mine && final.winners.length && you.seat !== null) ctx.timeout(() => { if (!dead) ctx.fx?.confetti?.(); }, 250);
  ctx.timeout(async () => {
    if (dead || !prize || !live) return;
    if (isBigReward(prize)) await showRewards({ ...prize, coins: 0, xp: 0 }, { signal: news.signal, title: '¡Y además…!', before: await before });
    if (!dead && !news.signal.aborted) guideNews(prize, { signal: news.signal });
  }, 2600);

  return {
    el,
    update(next) { if (next) room = next; else over = true; paint(); },
    onEmote({ from, kind, id }) {
      const p = room.people.find((x) => x.id === from);
      floatEmote(from === you.id ? cheer : null, { kind, i: EMOTES.indexOf(id) }, p?.name);
      if (from !== you.id) ctx.sfx.play('emote');
    },
    destroy() { dead = true; clearInterval(ticking); wide.removeEventListener?.('change', seat); document.removeEventListener('pointerdown', outside, true); news.abort(); red.destroy(); closeAllModals(); },
  };
}
