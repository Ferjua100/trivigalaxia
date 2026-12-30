// TriviGalaxia — el DÍA NUEVO al entrar, antes de elegir juego: los días que ha venido (sean o no seguidos) y el premio de hoy,
// que se recoge aquí mismo. Quien cierra sin recogerlo lo sigue teniendo en «Tu premio de hoy».
//
//   await greetNewDay(ctx)        una vez al día por dispositivo (inicio/dia-pendiente.js); a quien da clase no le tapa la pantalla

import { api } from '/js/core/api.js';
import { showRewards, anyModalOpen, rewardsEmpty } from '/js/ui/index.js';
import { snapshot, applyWallet, actionError } from '../inicio/comun.js';
import { peekNewDay, markNewDay } from '../inicio/dia-pendiente.js';
import { showNewDay } from '../inicio/nuevo-dia.js';

export async function greetNewDay(ctx) {
  const { session, store, signal } = ctx, me = session.me;
  const entry = peekNewDay(store, me);
  if (!entry) return;
  const prizes = entry.nd.rewards && !rewardsEmpty(entry.nd.rewards) ? entry.nd.rewards : null;
  if (me.isTeacher && !entry.celebrated && !prizes) { markNewDay(me, entry); return; }
  store.set('greeting', true);                  // los regalos del profe y las novedades esperan su turno
  ctx.onCleanup(() => store.set('greeting', false));
  try {
    const daily = await api.get('/daily', { signal }).catch(() => null);
    if (signal.aborted || anyModalOpen()) return;
    if (!entry.celebrated) {
      const shown = showNewDay(ctx, entry.nd, { reward: daily?.loginReward ?? null });
      markNewDay(me, entry, prizes);            // ya se está viendo: no se repite
      if (await shown === 'claim' && !signal.aborted) {
        const before = snapshot(session.me);
        try {
          const res = await api.post('/daily/claim');
          ctx.sfx.play('achievement');
          await showRewards(res.rewards, { before, title: 'Recompensa diaria', signal });
          applyWallet(ctx, res.wallet);
          await session.refresh();
        } catch (e) { actionError(ctx, e); }
      }
    }
    if (!prizes || signal.aborted || anyModalOpen()) return;
    markNewDay(me, entry);
    await showRewards(prizes, { before: snapshot(session.me), title: 'Por los días que has venido', signal });
  } finally { store.set('greeting', false); }
}
