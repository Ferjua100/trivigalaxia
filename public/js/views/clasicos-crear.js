// Clásicos · CREAR PARTIDA · #/clasicos/cartas/crear (contrato: docs/CLASICOS.md §3.8 y §10.3)
//
// La de La Última Carta. La del ajedrez (#/clasicos/ajedrez/crear) es ajedrez/crear.js y la de Dibuja y adivina (#/clasicos/dibuja/crear), dibuja/crear.js: se abren desde aquí.
// Las opciones están en clasicos-sala/opciones.js, que también las enseña en «Cambiar». Se recuerda lo último que se eligió en este aparato.
import { h, mount } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { RestingState } from '/js/ui/resting.js';
import { rotuloEl } from '/js/art/clasicos/rotulo.js';
import { CLASSICS_MODE, CLASSIC_GAMES, ERRORS, gameBySlug } from '/shared/clasicos/online.js';
import { Back, GAME, claCss, enterError, openRoom, saveConfig, savedConfig } from './clasicos/comun.js';
import { volver } from './clasicos/volver.js';
import { Options, peopleText } from './clasicos/opciones.js';

export default async function view(ctx) {
  const game = gameBySlug(ctx.params.juego)?.id;
  if (!game) { ctx.navigate('/clasicos', { replace: true }); return h('div'); }
  if (game === 'chess') return (await import('./ajedrez/crear.js')).default(ctx);
  if (game === 'draw') return (await import('./dibuja/crear.js')).default(ctx);
  const isOn = () => control.modeOn(CLASSICS_MODE) && control.modeOn(CLASSIC_GAMES[GAME].mode);
  await claCss();
  ctx.setTitle('Crear partida');
  const back = () => { ctx.sfx.play('back'); volver(ctx, '/clasicos'); };
  const body = h('div.cla-crear__cuerpo'), foot = h('footer.cla-pie');
  const el = h('section.view--full.cla-crear', h('header.cla-cab', Back({ label: 'Volver a los juegos clásicos', text: 'Juegos clásicos', onClick: back }), h('h1', rotuloEl('cartas1', { title: 'Crear partida de La Última Carta' }))), body, foot);
  let busy = false;
  const people = h('p'), go = Button({ label: '¡Crear sala!', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'crear' }, onClick: () => create(go) });
  const ask = Button({ label: 'Invitar a un amigo', icon: 'amigos', size: 'lg', variant: 'info', sound: 'clickBig', dataset: { act: 'crear-invitar' }, onClick: () => create(ask, true) });
  const options = Options({ config: savedConfig(), onChange: () => { saveConfig(options.value); paint(); } });
  const paint = () => mount(people, icon('amigos', { size: 22 }), peopleText(options.value));
  /** `inviting`: la misma sala, con la ventana de invitar ya abierta. */
  async function create(btn, inviting = false) {
    if (busy) return;
    busy = true; btn.setLoading(true);
    try { saveConfig(options.value); await openRoom(ctx, options.value, { ask: inviting }); } catch (e) { enterError(ctx, e); } finally { busy = false; if (btn.isConnected) btn.setLoading(false); }
  }
  function render() {
    const off = !isOn(), online = ctx.session.me?.permissions?.online;
    const leave = () => [Button({ label: 'Volver', variant: 'ghost', size: 'lg', sound: 'back', onClick: () => { volver(ctx, '/clasicos'); } })];
    foot.hidden = off || online === 'off';
    if (off) mount(body, RestingState(ctx, control.modeOn(CLASSICS_MODE) ? { title: 'La Última Carta está descansando', text: 'Tu profe la ha apagado por ahora. ¡Hay más juegos!', actions: [Button({ label: 'Ver a qué jugar', icon: 'jugar', href: '#/clasicos' })] }
      : { title: 'Los clásicos están descansando', text: 'Tu profe los ha apagado por ahora. ¡Hay más juegos!', actions: [Button({ label: 'Ver a qué jugar', icon: 'jugar', href: '#/juegos' })] }));
    else if (online === 'off') mount(body, RestingState(ctx, { title: 'Ahora no puedes jugar en línea', text: ERRORS.online_off, actions: leave() }));
    else { mount(body, options.el); mount(foot, people, h('div.cla-pie__b', go, ask)); paint(); }
  }
  render();
  let was = isOn();
  onControl(ctx, () => { const on = isOn(); if (on !== was) { was = on; render(); } });
  ctx.keys({ Escape: back });
  return el;
}
