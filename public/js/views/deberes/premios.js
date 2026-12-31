// TriviGalaxia — LOS DEBERES · lo que además se gana (subir en el Camino, un logro, un título…). Unos deberes son varias paradas y cada una puede traer
// algo: enseñarlo al acabar cada una tapaba lo que de verdad importa. Aquí se guarda y sale TODO JUNTO, una sola vez, con un solo botón: después del
// cofre o al irse. Mientras tanto ya es suyo: el servidor lo dio al terminar la parada.
//
//   const premios = Premios(ctx, final);      apunta lo de esta parada (una vez, aunque se recargue)
//   await showExtra(ctx, id);                 lo enseña y lo olvida
//   await rest(ctx);                          el aviso de descanso, si toca

import { h } from '/js/core/dom.js';
import { Button, RewardChips, openModal } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { findItem } from '/shared/catalog.js';
import { guideNews } from '/js/online/guide-news.js';
import { emoteNews } from '/js/online/emote-news.js';
import { applyWallet } from '../inicio/comun.js';
import { breakDue, showBreak, trackPlay } from '../inicio/descanso.js';
import { changeFinish, voice } from './datos.js';
import { extraLines, hasExtra, joinExtra } from './textos.js';

const KEY = 'tg:deberes:ademas:v1';
const uidOf = (ctx) => ctx.session.me?.id ?? null;
function read(ctx) { try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return x?.uid === uidOf(ctx) ? x.extra : null; } catch { return null; } }
function write(ctx, extra) { try { if (extra) localStorage.setItem(KEY, JSON.stringify({ uid: uidOf(ctx), extra })); else localStorage.removeItem(KEY); } catch { /* modo privado: no se enseña, pero lo tiene */ } }

/** Lo apunta para el final. */
export function holdExtra(ctx, rewards) {
  if (!rewards) return;
  const before = read(ctx), emotes = [...(before?.emotes ?? []), ...(rewards.emotes ?? [])];
  write(ctx, { ...joinExtra(before, rewards), ...(emotes.length && { emotes }) });
}
/** Lo que hay DENTRO del cofre: sale al abrirlo. Lo que da de más (un logro, subir en el Camino) espera a lo demás. */
export const inChest = (rewards) => ({ ...rewards, xp: 0, levelUps: [], achievements: [], missions: [] });

let going = null;
/** Todo junto, una sola vez. Resuelve al cerrarlo; nunca falla. */
export function showExtra(ctx, id) {
  const extra = read(ctx);
  if (going || !extra) return going ?? Promise.resolve();
  write(ctx, null);
  return (going = show(ctx, id, extra).catch(() => {}).finally(() => { going = null; }));
}
async function show(ctx, id, extra) {
  if (ctx.signal.aborted) return;
  if (hasExtra(extra)) {
    let names = {};
    if (extra.packs.length) names = Object.fromEntries(((await ctx.api.get('/packs', { signal: ctx.signal }).catch(() => null))?.packs ?? []).map((pack) => [pack.id, pack.name]));
    if (ctx.signal.aborted) return;
    const lines = extraLines(extra, { nameOf: (it) => findItem(it.kind, it.id)?.name ?? '', packName: (one) => names[one] ?? '' });
    const chips = { coins: extra.coins, gems: extra.gems, powerups: extra.powerups, helps: extra.helps, chests: extra.chests };
    const some = extra.coins || extra.gems || extra.chests.length || Object.keys(extra.powerups).length || Object.keys(extra.helps).length;
    const m = openModal({ title: '¡Y además!', size: 'sm', class: 'dbr-ademas', content: [
      lines.length ? h('ul.dbr-ademas__lista', lines.map((line) => h('li', icon(line.icon, { size: 34 }), h('span', line.text)))) : null, some ? RewardChips(chips) : null].filter(Boolean),
    actions: [Button({ label: '¡Genial!', icon: 'check', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => m.close() })] });
    ctx.sfx.play('achievement');
    voice.say(ctx, id, `¡Y además! ${lines.map((line) => line.text).join('. ')}`);
    const cut = () => m.close();
    ctx.signal.addEventListener('abort', cut, { once: true });
    await m.closed;
    ctx.signal.removeEventListener('abort', cut);
    ctx.tts.cancel();
  }
  if (extra.guides.length && !ctx.signal.aborted) await guideNews({ guides: extra.guides });
  if (extra.emotes?.length && !ctx.signal.aborted) await emoteNews({ emotes: extra.emotes }, { signal: ctx.signal });
}

/** El final de una parada: pone al día sus monedas y apunta lo demás. */
export function Premios(ctx, final) {
  if (final.wallet) applyWallet(ctx, final.wallet);
  if (final.wallet || final.rewards) ctx.session.refresh().catch(() => null);        // el menú y los avisos, al día
  if (final.rewards) { holdExtra(ctx, final.rewards); final.rewards = null; changeFinish({ rewards: null }); }
  return { show: () => showExtra(ctx, final.finish.id) };
}

export async function rest(ctx) {
  const me = ctx.session.me;
  if (me?.id != null) trackPlay(me.id);
  if (!ctx.signal.aborted && breakDue(me)) await showBreak(ctx).catch(() => {});
}
