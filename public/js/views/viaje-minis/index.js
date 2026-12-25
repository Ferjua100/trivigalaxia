// TriviGalaxia · «El Gran Viaje» · MINIJUEGOS EN PANTALLA: lo único que usa la partida (docs/TABLERO-ONLINE.md §8.3). Encargo D.
//
//   const mini = await mountMini(host, env);      al entrar en una fase `mini-…`; ocupa todo `host`
//   mini.update(game, you);                       con cada `bd_room` y cada `bd_mini` (también al cambiar de `mini-explica` a `mini-juega`…)
//   mini.pause(on);                               la partida se ha parado (tras una actualización) o sigue
//   mini.destroy();                               al salir de las fases `mini-…`: quita nodos, temporizadores y oyentes
//
//   env: { ctx, br, players: game.players, you, calm: boolean, spec }     br.act('play', { n, play }) · br.act('card', { id })
//
// El marco (marco.js) es común: explicación, reloj, solución y elegir objeto. Cada minijuego pone solo lo de en medio: su módulo se trae
// la primera vez que sale (o antes, durante la explicación).
import { useCss, wait } from '/js/core/dom.js';
import { MiniFrame } from './marco.js';

export const LOADERS = Object.freeze({
  cielo: () => import('./cielo.js'), motor: () => import('./motor.js'), fila: () => import('./fila.js'),
  luces: () => import('./luces.js'), estrellas: () => import('./estrellas.js'), caza: () => import('./caza.js'),
});
const RETRY = { network: 700, rate_limited: 1200 };
/** La partida a la que pertenece una vista: si cambia, es otro minijuego y todo empieza de cero. */
const keyOf = (game) => `${game.id}/${game.trip?.round ?? 0}/${game.mini?.id}`;

export async function mountMini(host, env) {
  await Promise.all(['viaje-minis', 'viaje-minis-juegos', 'viaje-minis-teatro', 'viaje-minis-tallas'].map((n) => useCss(`/css/views/${n}.css`)));
  let dead = false, key = null, last = null, piece = null, mod = null, sent = 0, queue = Promise.resolve(), part = null, paused = false;

  /**
   * Manda una jugada. Salen de una en una y numeradas; si se cae la red, se repite con el MISMO número (así nunca cuenta dos veces). Se
   * cumple con la respuesta, con null si el minijuego ya ha pasado, y se rechaza si el servidor no la quiere.
   */
  function send(play) {
    const mine = key, job = queue.then(async () => {
      const n = Math.max(sent, last?.you?.mini?.n ?? 0) + 1;
      for (;;) {
        if (dead || mine !== key || last?.game?.mini?.stage !== 'juega') return null;
        try { const msg = await env.br.act('play', { n, play }); if (mine === key) sent = Math.max(sent, n); return msg ?? null; }
        catch (e) { const ms = e?.isNetwork ? RETRY.network : RETRY[e?.code]; if (!ms) throw e; await wait(ms); }
      }
    });
    queue = job.catch(() => {});
    return job;
  }
  const frame = MiniFrame(host, { ...env, send, load: (id) => LOADERS[id]?.() });
  const drop = () => { try { piece?.destroy(); } catch (e) { console.warn('minijuego: al cerrar', e); } piece = null; part = null; frame.stage.replaceChildren(); };

  async function play() {
    const { game, you } = last, mini = game.mini, own = you.mini?.own;
    if (!own || mini.resting?.includes(you.id)) { drop(); frame.watch(mini); return; }
    if (!mod) {
      const mine = key;
      try { mod = await LOADERS[mini.id](); } catch (e) { console.warn('minijuego: no se ha podido traer', e); await wait(900); if (!dead && mine === key) paint(); return; }
      if (dead || mine !== key || last.game.mini.stage !== 'juega') return;
      return play();
    }
    if (!piece) { frame.stage.replaceChildren(); piece = mod.mount(frame.stage, { ...env, send, layer: frame.el, left: frame.left }); if (paused) piece.pause(true); }
    part = mini.part;
    piece.update(mini, own);
  }
  function paint() {
    const { game, you } = last, mini = game.mini, stage = mini.stage;
    frame.update(game, you);
    if (stage === 'explica') { drop(); mod = null; const mine = key; LOADERS[mini.id]?.().then((m) => { if (!dead && mine === key) { mod = m; frame.demo(m); } }, () => {}); }
    else if (stage === 'juega') play();
    else if (piece) drop();
  }
  const halt = (on) => { if (on === paused) return; paused = on; frame.pause(on); piece?.pause(on); };
  const api = {
    update(game, you) {
      if (dead || !game?.mini) return;
      const k = keyOf(game);
      if (k !== key) { key = k; sent = 0; mod = null; drop(); }
      if (game.mini.stage === 'explica') sent = 0;
      const stopped = game.endsAt === null;             // parada tras una actualización, o sin nadie conectado
      last = { game, you };
      if (!stopped) halt(false);
      paint();
      if (stopped) halt(true);
    },
    pause(on) { halt(!!on); },
    destroy() { if (dead) return; dead = true; drop(); frame.destroy(); },
    get part() { return part; },
  };
  if (env.br?.game?.mini) api.update(env.br.game, env.br.you ?? env.you);
  return api;
}
