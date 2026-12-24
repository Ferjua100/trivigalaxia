// TriviGalaxia — el saludo del DÍA NUEVO para quien abre otro juego sin pasar por el inicio del Trivial (docs/CRUCIGRAMAS.md §6.8).
// La racha y sus premios son de la cuenta, no de un juego: quien solo hace crucigramas también los ve. Lo llama online/global.js.
import { api } from '/js/core/api.js';
import { useCss, wait } from '/js/core/dom.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { store } from '/js/core/store.js';
import { sfx } from '/js/audio/sfx.js';
import { particles } from '/js/fx/particles.js';
import { anyModalOpen, rewardsEmpty, showRewards, toast } from '/js/ui/index.js';
import { inicio } from '/js/views/cruci-partida/comun.js';
import { primeraVez } from '/js/views/cruci-partida/textos.js';
import { applyWallet, snapshot } from './comun.js';
import { markNewDay, peekNewDay } from './dia-pendiente.js';
import { showNewDay } from './nuevo-dia.js';

let busy = false;

/** Recoge el premio del día aquí mismo: mandar a su pantalla sacaba del juego que se acaba de elegir. */
async function claimHere() {
  const before = snapshot(session.me);
  let res;
  try { res = await api.post('/daily/claim'); } catch (e) {
    if (e?.name !== 'AbortError') toast(e?.isNetwork ? 'Sin conexión: recógelo luego en «Premio de hoy».' : e?.message ?? 'Ahora no se puede recoger. Lo tienes en «Premio de hoy».', { type: 'info' });
    session.refresh().catch(() => {});
    return;
  }
  sfx.play('achievement');
  await showRewards(res.rewards, { before, title: 'Recompensa diaria' });
  applyWallet({ session }, res.wallet);
  session.refresh().catch(() => {});                        // y se apaga el aviso de «Premio de hoy»
}


/** Lo enseña una vez al día, si sigue abierta la pantalla `name` y no hay otra ventana encima. */
export async function greetDay(name) {
  const me = session.me;
  const here = () => router.current?.name === name && session.me?.id === me?.id;
  if (busy || !me || me.isTeacher || !here()) return;
  const entry = peekNewDay(store, me);
  if (!entry) return;
  busy = true;
  store.set('greeting', true);                              // los premios del profe esperan su turno (online/gifts.js)
  try {
    await useCss('/css/views/inicio.css');
    const [daily, home] = await Promise.all([entry.celebrated ? null : Promise.race([api.get('/daily').catch(() => null), wait(2500)]), Promise.race([inicio({ api, session }).catch(() => null), wait(2500)])]);
    if (home && primeraVez(home)) return;                   // que nada tape su primer crucigrama: sale al volver, con él terminado
    if (!here() || anyModalOpen()) return;                  // queda pendiente para la próxima
    const prizes = entry.nd.rewards && !rewardsEmpty(entry.nd.rewards) ? entry.nd.rewards : null;
    let choice = null;
    if (!entry.celebrated) {
      const shown = showNewDay({ sfx, particles }, entry.nd, { reward: daily?.loginReward ?? null, best: me.streak?.best });
      markNewDay(me, entry, prizes);
      choice = await shown;
    }
    if (prizes && here()) {
      markNewDay(me, entry);
      await showRewards(prizes, { before: snapshot(session.me), title: 'Premios de tu racha' });
      session.refresh().catch(() => {});
    }
    if (choice === 'claim') await claimHere();
  } finally {
    busy = false;
    store.set('greeting', false);
  }
}
