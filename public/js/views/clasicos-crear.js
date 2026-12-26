// Clásicos · CREAR PARTIDA · #/clasicos/cartas/crear (contrato: docs/CLASICOS.md §3.8 y §10.3)
//
// Las opciones están en clasicos-sala/opciones.js, que también las enseña en «Cambiar». Se recuerda lo último que se eligió en este aparato.
import { h, mount } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { RestingState } from '/js/ui/resting.js';
import { rotuloEl } from '/js/art/clasicos/rotulo.js';
import { CLASSICS_MODE, ERRORS, gameBySlug } from '/shared/clasicos/online.js';
import { Back, claCss, enterError, openRoom, saveConfig, savedConfig } from './clasicos/comun.js';
import { Options, peopleText } from './clasicos/opciones.js';

export default async function view(ctx) {
  if (!gameBySlug(ctx.params.juego)) { ctx.navigate('/clasicos', { replace: true }); return h('div'); }
  await claCss();
  ctx.setTitle('Crear partida');
  const back = () => { ctx.sfx.play('back'); ctx.navigate('/clasicos'); };
  const body = h('div.cla-crear__cuerpo'), foot = h('footer.cla-pie');
  const el = h('section.view--full.cla-crear', h('header.cla-cab', Back({ onClick: back }), h('h1', rotuloEl('cartas1', { title: 'Crear partida de La Última Carta' }))), body, foot);
  let busy = false;
  const people = h('p'), go = Button({ label: '¡Crear sala!', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'crear' }, onClick: create });
  const options = Options({ config: savedConfig(), onChange: () => { saveConfig(options.value); paint(); } });
  const paint = () => mount(people, icon('amigos', { size: 22 }), peopleText(options.value));
  async function create() {
    if (busy) return;
    busy = true; go.setLoading(true);
    try { saveConfig(options.value); await openRoom(ctx, options.value); } catch (e) { enterError(ctx, e); } finally { busy = false; if (go.isConnected) go.setLoading(false); }
  }
  function render() {
    const off = !control.modeOn(CLASSICS_MODE), online = ctx.session.me?.permissions?.online;
    const leave = () => [Button({ label: 'Volver', variant: 'ghost', size: 'lg', sound: 'back', onClick: () => ctx.navigate('/clasicos') })];
    foot.hidden = off || online === 'off';
    if (off) mount(body, RestingState(ctx, { title: 'Los clásicos están descansando', text: 'Tu profe los ha apagado por ahora. ¡Hay más juegos!', actions: [Button({ label: 'Ver a qué jugar', icon: 'jugar', href: '#/juegos' })] }));
    else if (online === 'off') mount(body, RestingState(ctx, { title: 'Ahora no puedes jugar en línea', text: ERRORS.online_off, actions: leave() }));
    else { mount(body, options.el); mount(foot, people, go); paint(); }
  }
  render();
  let was = control.modeOn(CLASSICS_MODE);
  onControl(ctx, () => { const on = control.modeOn(CLASSICS_MODE); if (on !== was) { was = on; render(); } });
  ctx.keys({ Escape: back });
  return el;
}
