// TriviGalaxia — CREAR UNA SALA DE «EL GRAN VIAJE» · #/online/viaje   (docs/TABLERO-ONLINE.md §10.2)
//
// Cómo sale el mapa (sorteo, votación o a dedo), cuántos emblemas y qué planetas (se abre con una propuesta al azar y tiene «Al azar»),
// «Con todo» o «Solo el tablero», y en «Más opciones» el reloj y cada cosa por separado. Un botón: «¡Crear sala!».
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, EmptyState } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { control, offReason, onControl } from '/js/core/control.js';
import { RestingState } from '/js/ui/resting.js';
import { loadMaps } from '/js/art/tablero/eleccion.js';
import { boardRooms as br } from '/js/online/board-client.js';
import { BOARD_CONFIG, BOARD_MODE, mergeConfig } from '/shared/tablero/online.js';
import { ADULT, enterError } from './viaje-sala/comun.js';
import { Settings, proposal } from './viaje-sala/ajustes.js';

export default async function view(ctx) {
  await Promise.all(['/css/tablero-eleccion.css', '/css/views/viaje.css'].map((c) => useCss(c)));
  ctx.setTitle(BOARD_MODE.name);
  const body = h('div.via-crear__cuerpo'), foot = h('footer.via-crear__pie');
  const el = h('section.via-crear', h('header.via-crear__cab', h('button.via-volver', { type: 'button', aria: { label: 'Volver' }, dataset: { act: 'volver' }, 'on:click': () => { ctx.sfx.play('back'); ctx.navigate('/online'); } }, icon('atras', { size: 26 })),
    h('div', h('h1', BOARD_MODE.name), h('p', `Dado, planetas y emblemas · de ${BOARD_MODE.minPlayers} a ${BOARD_MODE.maxPlayers} jugadores`))), body, foot);

  function closed(node) { mount(body, node); mount(foot); }
  const back = () => Button({ label: 'Volver', variant: 'ghost', size: 'lg', sound: 'back', onClick: () => ctx.navigate('/online') });
  let busy = false;
  async function load() {
    if (!control.modeOn(BOARD_MODE.id)) { closed(RestingState(ctx, { title: `${BOARD_MODE.name} está descansando`, text: 'Tu profe lo ha apagado por ahora. ¡Hay más juegos!', actions: [back()] })); return; }
    try {
      const [options, maps] = await Promise.all([ctx.api.get('/board/options', { signal: ctx.signal }), loadMaps()]);
      if (options.packs.length < BOARD_CONFIG.emblems[0]) { closed(RestingState(ctx, { title: 'Faltan planetas', text: `Para este viaje hacen falta ${BOARD_CONFIG.emblems[0]} planetas encendidos.`, actions: [back()] })); return; }
      const settings = Settings({ ctx, maps, options, config: proposal(options), onChange: () => paint() });
      const go = Button({ label: '¡Crear sala!', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'crear' }, onClick: create }), why = h('p.via-nota', { role: 'status' });
      const paint = () => { const { problem } = mergeConfig(settings.value, {}); go.setDisabled(!!problem); why.textContent = problem?.message ?? ''; };
      async function create() {
        if (busy) return;
        busy = true; go.setDisabled(true);
        try {
          await br.connect();
          const snap = await br.create(settings.value);
          await ctx.navigate('/online/viaje/:code', { params: { code: snap.room.code } });
        } catch (e) {
          if (e?.code === 'packs_short') load();          // el profe ha apagado un planeta mientras se elegía
          enterError(ctx, e, ctx.navigate);
        } finally { busy = false; if (go.isConnected) paint(); }
      }
      mount(body, settings.el); mount(foot, why, go); paint();
    } catch (e) {
      if (e?.name === 'AbortError') return;
      const off = offReason(e) || e?.code === 'locked' || e?.code === 'mode_off';
      closed(e?.code === 'online_off' ? RestingState(ctx, { title: 'Ahora no puedes jugar online', text: ADULT, actions: [back()] }) : off ? RestingState(ctx, { title: `${BOARD_MODE.name} está descansando`, text: e.message, actions: [back()] })
        : EmptyState({ kind: 'conexion', title: 'No se ha podido abrir', text: 'Comprueba el wifi y prueba otra vez.', action: Button({ label: 'Reintentar', icon: 'recargar', onClick: load }) }));
    }
  }
  let was = control.modeOn(BOARD_MODE.id);
  onControl(ctx, () => { const on = control.modeOn(BOARD_MODE.id); if (on !== was) { was = on; load(); } });
  await load();
  return el;
}
