// TriviGalaxia · «El Gran Viaje» · FINAL: quien ha ganado (uno, varios o nadie), una mención para cada persona, tus premios y «¡Otra!».
//   FinalScreen(env) → { el, update(snap | null), onEmote(m), destroy() }      null: la sala ya se ha cerrado; se siguen viendo los resultados
// Tu guía lo comenta junto a los premios; el de cada persona va junto a su cara, en la lista (docs/GUIAS.md §2.2).
// La escena es victoryCeremony() (art/tablero/momentos.js). No hay puestos.
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, RewardChips } from '/js/ui/index.js';
import { guideEl } from '/js/art/index.js';
import { GuideBeside, GuideSays } from '/js/ui/guides.js';
import { emoteNews } from '/js/online/emote-news.js';
import { guideNews } from '/js/online/guide-news.js';
import { releaseSheet, victoryCeremony } from '/js/art/tablero.js';
import { MENTIONS, UNPAID } from '/shared/tablero/online.js';
import { whyOver } from './aviso.js';
import { EmoteBar, enterError, listOf, styled } from './comun.js';

const textOf = (id) => (MENTIONS.find((m) => m.id === id) ?? MENTIONS.at(-1)).text;
/** Lo que se dice arriba. Exportada para probarla. */
export function headline({ reason, winners }, players, meId) {
  const names = winners.map((id) => players.find((p) => p.id === id)?.name).filter(Boolean), me = winners.includes(meId);
  if (reason === 'solo') return 'Se han ido los demás. ¡Buen viaje!';
  if (!names.length) return '¡Fin del viaje!';
  if (names.length > 1) return reason === 'estrella' ? `¡${listOf(names)} habéis llegado a la vez!`.replace('habéis', me ? 'habéis' : 'han') : `¡${listOf(names)} empatan y ganan!`;
  return reason === 'estrella' ? (me ? '¡Has conquistado la Gran Estrella!' : `¡${names[0]} ha conquistado la Gran Estrella!`) : me ? '¡Has ganado el viaje!' : `¡${names[0]} gana el viaje!`;
}

export function FinalScreen(env) {
  const { ctx, br, exit } = env, { room, game, you } = br.snapshot, { final } = game;
  const news = new AbortController();
  let over = false, busy = false, layer = null, dead = false, snap = br.snapshot;
  const people = game.players.map((p, i) => styled({ ...room.players.find((x) => x.id === p.id), ...p }, i)).filter((p) => !p.gone);
  const byId = (id) => people.find((p) => p.id === id), winners = final.winners.map(byId).filter(Boolean), iWon = final.winners.includes(you.id);
  const mentions = new Map(people.map((p) => [p, `${final.winners.includes(p.id) ? '¡Gana! · ' : ''}${textOf(final.mentions[p.id])}`]));

  /* ---------- premios ---------- */
  const { rewards, paid } = you, prizes = h('div.via-premios');
  const note = final.reason === 'solo' ? 'No ha ganado nadie, pero lo que has acertado es tuyo.' : UNPAID[paid?.why] ?? '';          // por qué no se ha cobrado algo lo dice el servidor
  mount(prizes, rewards && (rewards.coins || rewards.gems || rewards.xp) ? h('div.via-premios__fila', h('span', 'Te llevas'), RewardChips(rewards)) : null, note ? h('p.via-premios__nota', note) : null);

  /* ---------- guías: el tuyo lo comenta; el de cada persona, junto a su cara ---------- */
  const mine = h('div.via-final__guia', guideEl({ size: null, mood: iWon ? 'celebrate' : 'happy', animated: true, title: true }), iWon ? GuideSays('win', { lumi: '¡Viva! ¡Qué viaje tan redondo!' }) : GuideSays('end', { lumi: '¡Qué bien lo hemos pasado!' }));
  const beside = (p) => GuideBeside(p.guide, { class: 'via-final__suyo', mood: final.winners.includes(p.id) ? 'cheer' : 'happy' });

  /* ---------- botones ---------- */
  const status = h('p.via-final__estado', { role: 'status' }), rowOf = (id) => layer?.querySelectorAll('.tb-vic__row')[people.findIndex((p) => p.id === id)], emotes = EmoteBar(env, { anchor: (id) => rowOf(id)?.querySelector('.tb-vic__rav'), avoid: '.tb-vic__who, .tb-vic__title' });
  const again = Button({ label: '¡Otra!', icon: 'recargar', size: 'lg', dataset: { act: 'otra' }, onClick: async () => { if (busy) return; busy = true; try { await br.again(); } catch (e) { enterError(ctx, e, env.go); } finally { busy = false; } } });
  const leave = Button({ label: 'Salir', variant: 'secondary', size: 'lg', sound: 'back', dataset: { act: 'salir' }, onClick: () => exit() });
  function paint() {
    const others = snap.room.players.filter((p) => p.id !== you.id && p.connected), host = snap.room.players.find((p) => p.id === snap.room.hostId);
    again.hidden = over || !snap.you.isHost;
    status.textContent = over ? 'Esta sala ya se ha cerrado.' : !others.length ? 'Ya no queda nadie más en la sala.' : snap.you.isHost ? '' : `Si ${host?.name ?? 'quien manda'} quiere, ¡otra!`;
    status.hidden = !status.textContent; emotes.el.hidden = over;
  }
  paint();

  const el = h('div.via-final');
  Promise.all(['/css/tablero.css', '/css/views/sala.css', '/css/emotes-sala.css'].map((c) => useCss(c))).then(() => {
    if (dead) return;
    layer = victoryCeremony(el, { winners, players: people, packs: game.packs.map((id) => room.packs.find((p) => p.id === id)).filter(Boolean), title: headline(final, people, you.id), sub: whyOver(final), mentions, beside, extra: h('div.via-final__extra', mine, prizes), buttons: [emotes.el, status, again, leave] });
    layer.classList.add('via-vic');
    for (const p of people) rowOf(p.id)?.append(emotes.tap(p.id));
  });
  ctx.session.refresh?.();
  // si con la partida llega un guía o un emote nuevo, se celebra cuando ya se ha visto quién ha ganado; si despegan otra vez, se quita y sale más tarde
  if (rewards?.guides?.length || rewards?.emotes?.length) ctx.timeout(async () => { await guideNews(rewards, { signal: news.signal }); emoteNews(rewards, { signal: news.signal }); }, 2600);
  return {
    el,
    update(next) { if (next) { if (next.room.phase !== 'finished') return; snap = next; } else over = true; paint(); },
    onEmote: (m) => emotes.show(m),
    destroy() { dead = true; news.abort(); emotes.destroy(); layer?.close(); releaseSheet(); },
  };
}
