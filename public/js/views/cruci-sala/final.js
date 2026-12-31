// TriviGalaxia — Sala de crucigramas · el resultado: la palabra secreta, cómo ha quedado cada uno, lo ganado y la revancha.
//   FinalScreen(env, { from, fresh }) → { el, update(snap | null), onEmote(m), destroy() }
//   from: dónde estaban las letras doradas (para que vuelen) · fresh: acaba de terminar aquí (con premios que suben); si no, solo se enseña
import { emoteNews } from '/js/online/emote-news.js';
import { guideNews } from '/js/online/guide-news.js';
import { h, mount, animate, countUp, fmtNumber, fmtTime, reducedMotion } from '/js/core/dom.js';
import { Button, iconNode, showRewards, toast } from '/js/ui/index.js';
import { offReason } from '/js/core/control.js';
import { CrosswordBoard } from '/js/ui/cruci-board.js';
import { secretRevealArt } from '/js/art/crucigramas/tablero.js';
import { helpIconEl } from '/js/art/crucigramas/iconos.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { cruciRooms as cr } from '/js/online/cruci-client.js';
import { roomTray } from '/js/views/sala/comun.js';
import { antes, especiales } from '/js/views/cruci-partida/final.js';
import { colorOf, face, rowsText } from './comun.js';

const list = new Intl.ListFormat('es', { type: 'conjunction' });
const ORDINAL = ['', '1.º', '2.º', '3.º', '4.º', '5.º', '6.º'];

/** El primero en acabar una carrera en la que nadie más ha jugado: no cuenta como victoria. */
const alone = (mine) => mine?.place === 1 && !mine.won && Boolean(mine.finishedAt);

function titleOf(room, mine) {
  const { result, mode } = room;
  if (result.ended === 'abandoned') return 'Tu rival se ha ido';
  if (mode === 'duo') return result.ended === 'finished' ? '¡Lo habéis conseguido!' : '¡Se acabó el tiempo!';
  if (mine?.won) return '¡Has ganado la carrera!';
  if (alone(mine)) return '¡Nadie ha acabado antes que tú!';
  return mine?.finishedAt ? `¡Has quedado en el puesto ${mine.place}!` : '¡Fin de la carrera!';
}

export function FinalScreen({ ctx, exit, rival }, { from = [], fresh = false } = {}) {
  let snap = cr.snapshot, over = false, board = null, busy = false;       // over: la sala ya se ha cerrado; se siguen viendo los resultados
  const { room, you } = snap, { result } = room;
  const mine = result.ranking.find((r) => r.playerId === you.id), duo = room.mode === 'duo';
  const player = (id) => room.players.find((p) => p.id === id);
  const root = h('div.cruc-juego.cruc-sala-final');

  /* ---------- cómo ha quedado cada uno ---------- */
  const faces = new Map();
  const place = (r) => {
    const p = player(r.playerId);
    if (!p) return null;
    const cara = h('span.cruc-puesto__cara', face(p)); faces.set(p.id, cara);
    const quit = r.left && !r.finishedAt;         // quien se fue con el suyo terminado conserva su puesto
    const detail = quit ? 'Se ha ido' : duo ? rowsText(r.own) : r.finishedAt ? `Acabado en ${fmtTime(Math.max(1, Math.round((r.finishedAt - room.startsAt) / 1000)))}` : `${r.rows} de ${room.rows} filas`;
    return h('li.cruc-puesto', { class: { 'es-mio': p.id === you.id, 'es-ganador': r.won, 'es-fuera': quit }, style: { '--quien': colorOf(p) }, dataset: { id: p.id } },
      duo ? null : h('b.cruc-puesto__n', ORDINAL[r.place]), cara, h('span.cruc-puesto__texto', h('b', p.id === you.id ? 'Tú' : p.name), h('small', detail)), r.won && !duo ? h('span.cruc-puesto__copa', { aria: { hidden: 'true' } }, iconNode('trofeo')) : null, h('span.cruc-puesto__otra', { hidden: true }, '¡Otra!'));
  };
  const ranking = h('ul.cruc-puestos', { class: duo ? 'es-duo' : null, aria: { label: duo ? 'Lo que ha sacado cada uno' : 'Clasificación' } }, result.ranking.map(place));

  /* ---------- premios ---------- */
  const prize = (art, cls, n, name, before = '+') => {
    const value = h('b.cruc-premio__n', `${before}${fmtNumber(n)}`);
    return Object.assign(h('div.cruc-premio', { class: cls }, h('span.cruc-premio__icono', art), value, h('small', name)), { rise: () => countUp(value, 0, n, 800, { format: (x) => `${before}${fmtNumber(Math.round(x))}` }) });
  };
  const won = you.rewards, prizes = [
    won?.coins ? prize(iconNode('coin'), 'es-monedas', won.coins, won.coins === 1 ? 'moneda' : 'monedas') : null,
    won?.xp ? prize(iconNode('bolt'), 'es-xp', won.xp, 'experiencia') : null,
    ...(you.helpsWon ?? []).flatMap(({ lot }) => Object.entries(lot).map(([k, n]) => prize(helpIconEl(k, { size: null }), 'es-ayuda', n, 'para tu bolsa', '×'))),
  ].filter(Boolean);

  /* ---------- botones ---------- */
  const status = h('p.cruc-final__nota', { role: 'status' });
  const again = Button({ label: '¡Otra!', icon: 'recargar', size: 'lg', dataset: { act: 'otra' }, onClick: another });
  const leave = Button({ label: 'Salir', variant: 'ghost', size: 'md', sound: 'back', dataset: { act: 'salir' }, onClick: () => exit() });
  const search = Button({ label: 'Buscar otro rival', size: 'md', variant: 'info', dataset: { act: 'buscar' }, onClick: () => rival() });
  search.hidden = !room.quick;
  async function another() {
    if (busy) return;
    busy = true;
    try {
      if (cr.you.isHost) await cr.playAgain();
      else await cr.setReady(!cr.room.players.find((p) => p.id === cr.you.id)?.ready);
    } catch (e) { toast(e.message, { type: offReason(e) ? 'info' : 'error', id: 'cruci-sala' }); } finally { busy = false; }
  }
  function paintStatus() {
    const { room: now, you: me } = snap, here = now.players.filter((p) => !p.left), rest = here.filter((p) => p.id !== me.id), ready = rest.filter((p) => p.ready), iAm = !!here.find((p) => p.id === me.id)?.ready;
    for (const li of ranking.children) li.querySelector('.cruc-puesto__otra').hidden = over || !here.find((p) => p.id === li.dataset.id)?.ready;
    const alone = !rest.length;
    again.hidden = over || (now.quick && alone);
    if (over) status.textContent = 'Esta sala ya se ha cerrado.';
    else if (alone) status.textContent = now.quick ? 'Tu rival ya se ha ido.' : 'Se han ido los demás. Puedes esperar a que vuelvan con el código.';
    else if (now.quick) { again.setLabel(iAm ? 'Esperando…' : ready.length ? '¡Acepto la revancha!' : '¡Revancha!'); status.textContent = iAm ? `A ver si ${rest[0].name} quiere…` : ready.length ? `¡${rest[0].name} quiere la revancha!` : ''; } else if (me.isHost) status.textContent = ready.length ? `${list.format(ready.map((p) => p.name))} ${ready.length === 1 ? 'quiere' : 'quieren'} otra` : '';
    else { again.setLabel(iAm ? '¡Me apunto!' : '¡Quiero otra!'); status.textContent = iAm ? `Empieza cuando quiera ${now.players.find((p) => p.id === now.hostId)?.name ?? 'quien manda'}` : ''; }
    status.hidden = !status.textContent;
  }

  /* ---------- la capa de la palabra ---------- */
  const emotes = roomTray(cr, { anchor: (id) => faces.get(id), avoid: '.cruc-puesto, .cru-secreta__palabra' }), tray = emotes.el;
  for (const li of ranking.children) li.append(emotes.tap(li.dataset.id));
  const panel = h('div.cruc-final', ranking, prizes.length ? h('div.cruc-premios', prizes) : null,
    result.ended === 'abandoned' ? h('p.cruc-final__nota', 'Esta carrera no cuenta, pero la experiencia de tus filas es tuya.') : !duo && alone(mine) ? h('p.cruc-final__nota', 'Para ganar la carrera, alguien más tiene que sacar al menos dos filas.') : null, status);
  const extras = h('div.cruc-final__extras', tray, Button({ label: 'Ver el tablero', size: 'sm', variant: 'ghost', icon: 'zoom', dataset: { act: 'tablero' }, onClick: () => showBoard() }));
  const art = secretRevealArt({ word: result.secret ?? '', phrase: result.phrase ?? '', map: room.map, title: titleOf(room, mine), from, actions: [leave, search, again] });
  art.el.classList.add('cruc-con-final');
  art.el.querySelector('.cru-secreta__abajo').after(panel);
  panel.after(extras);

  /** El tablero entero, con las palabras que faltaran y sus curiosidades. */
  function showBoard() {
    const close = Button({ label: 'Volver al resultado', icon: 'back', dataset: { act: 'resultado' }, onClick: () => { board.el.remove(); board.destroy(); board = null; art.el.inert = false; art.el.hidden = false; } });
    board = CrosswordBoard(ctx, { view: you.board, map: room.map, zone: 2, readOnly: true, helps: h('div.cruc-verfinal', close), players: duo ? Object.fromEntries(room.players.map((p) => [p.id, { name: p.name, color: colorOf(p) }])) : null });
    board.reveal(result.words, result.secret);
    art.el.hidden = true; art.el.inert = true;
    root.append(board.el);
    board.note('Toca una palabra para leer su pista', { ms: 5000 });
  }

  mount(root, art.el);
  paintStatus();
  /** La celebración: con la pantalla ya puesta, que las letras tienen que saber hasta dónde vuelan. */
  function start() {
    if (!fresh) return;
    ctx.session.refresh();
    if (!from.length || result.ended !== 'finished') ctx.sfx.play(mine?.won ? 'win' : 'reveal'); else { cruSfx.play('secreta', { n: result.secret.length }); if (mine?.won) ctx.timeout(() => ctx.sfx.play('win'), 1500); }
    const wait = reducedMotion() ? 0 : 1100 + (result.secret?.length ?? 6) * 110;
    [...panel.children, extras].forEach((n, i) => { if (!reducedMotion()) animate(n, [{ transform: 'translateY(18px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, delay: Math.min(wait, 700) + i * 120, easing: 'back', fill: 'backwards' }); });
    prizes.forEach((p, i) => ctx.timeout(() => { if (!root.isConnected) return; p.rise(); if (p.classList.contains('es-ayuda')) cruSfx.play('ganada'); else if (p.classList.contains('es-monedas')) ctx.sfx.play('coin'); }, wait + i * 220));
    const extra = especiales(won ?? {});
    // subir de nivel, un logro… se enseña con la secuencia de siempre, cuando ya se ha visto quién ha ganado
    art.play().then(() => { if (extra || won?.guides?.length || won?.emotes?.length) ctx.timeout(async () => { if (root.isConnected && cr.room?.phase === 'finished') { stop = new AbortController(); const mio = stop.signal; if (extra) await showRewards(extra, { signal: stop.signal, title: '¡Y además…!', before: antes({ wallet: you.wallet ?? ctx.session.me }, extra) }); if (!mio.aborted && root.isConnected) { await guideNews(won, { signal: mio }); emoteNews(won, { signal: mio }); } } }, 1600); });
  }
  let stop = null;

  return {
    el: root, start,
    update(next) { if (next) snap = next; else over = true; paintStatus(); },
    onEmote: (m) => emotes.show(m),
    destroy() { stop?.abort(); board?.destroy(); emotes.destroy(); },
  };
}
