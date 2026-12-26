// TriviGalaxia — LOS DEBERES · lo que además se gana al terminar una parada (subir en el Camino, un logro, una misión…), enseñado una vez y con sus
// pasos de siempre. Las monedas y los puntos ya se ven en el final, y el cofre tiene su pantalla: aquí no se repiten.
//
//   const premios = Premios(ctx, final);   await premios.show();     // una sola vez, aunque se llame dos o se recargue
//   await rest(ctx);                                                 // el aviso de descanso, si toca

import { showRewards } from '/js/ui/index.js';
import { ASSIGNMENTS } from '/shared/assignments.js';
import { applyWallet, isBigReward } from '../inicio/comun.js';
import { breakDue, showBreak, trackPlay } from '../inicio/descanso.js';
import { changeFinish } from './datos.js';

const plain = (rewards) => ({ ...rewards, coins: 0, xp: 0, chests: (rewards.chests ?? []).filter((type) => type !== ASSIGNMENTS.chest) });

export function Premios(ctx, final) {
  const me = ctx.store.get('me') ?? {}, before = { coins: me.coins ?? 0, gems: me.gems ?? 0, xp: me.xp ?? 0 };
  if (final.wallet) applyWallet(ctx, final.wallet);
  if (final.wallet || final.rewards) ctx.session.refresh().catch(() => null);        // el menú y los avisos, al día
  let going = null;
  return {
    show() {
      const extra = final.rewards ? plain(final.rewards) : null;
      if (going || !isBigReward(extra)) return going ?? Promise.resolve();
      changeFinish({ rewards: null }); final.rewards = null;
      return (going = (async () => {
        let names = {};
        if (extra.packs?.length || extra.levelUps?.length) names = Object.fromEntries(((await ctx.api.get('/packs', { signal: ctx.signal }).catch(() => null))?.packs ?? []).map((pack) => [pack.id, pack.name]));
        if (!ctx.signal.aborted) await showRewards(extra, { before, signal: ctx.signal, title: '¡Mira qué más!', packName: (id) => names[id] ?? 'Planeta nuevo' });
      })().catch(() => {}));
    },
  };
}

export async function rest(ctx) {
  const me = ctx.session.me;
  if (me?.id != null) trackPlay(me.id);
  if (!ctx.signal.aborted && breakDue(me)) await showBreak(ctx).catch(() => {});
}
