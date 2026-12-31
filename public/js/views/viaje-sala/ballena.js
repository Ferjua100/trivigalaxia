// TriviGalaxia · «El Gran Viaje» · LA BALLENA: quien ha acertado elige en qué estación se baja; quien ya tiene todos los emblemas, mira (docs/TABLERO-ONLINE.md §3.2, REGLAS «Ballena»).
//   WhalePanel(env, v) → { el, update(game, you), clear(), destroy() }     ocupa el sitio de la tarjeta de turno
// Pregunta y segunda pregunta son de pregunta.js; el viaje, de art/tablero/sorpresas/ballena.js.
import { h, mount } from '/js/core/dom.js';
import { shortName } from '/js/art/tablero.js';
import { whalePic } from './dibujos.js';
import { Clock, enterError } from './comun.js';
import { guessNext } from './mientras.js';

export function WhalePanel(env, v) {
  const { ctx, br } = env, title = h('p.tb-turn__who', h('b', 'La ballena')), msg = h('p.tb-turn__msg'), acts = h('div.tb-turn__acts');
  const clock = Clock({ label: 'Tiempo para elegir', soon: () => { if (br.you?.whale?.step === 'elige') ctx.sfx.play('notify'); } }), el = h('section.tb-turn.via-turno.via-ballena', { aria: { label: 'La ballena' }, hidden: true, style: { '--pc': '#7BE7F7' } }, h('div.tb-turn__row', h('span.via-ballena__ico', { aria: { hidden: 'true' } }, whalePic()), title), msg, acts, clock.el);
  let key = '', sent = false, unlock = 0;
  const lit = () => { v.board?.clearLit(); v.setGoals([]); };
  async function pick(cell) {
    if (sent) return;
    sent = true; el.classList.add('es-enviado');
    try { ctx.sfx.play('clickBig'); await br.act('station', { cell }); } catch (e) { enterError(ctx, e, env.go); } finally { sent = false; el.classList.remove('es-enviado'); }
  }
  return {
    el,
    update(game, you) {
      const { step, stops, choice } = you.whale ?? {}, k = `${game.seq}:${step}:${choice}`;
      el.hidden = false;
      // en la segunda, ese reloj es de quien contesta: el minuto para elegir empieza después
      clock.set(step === 'elige' && game.phase === 'ballena-segunda' && !br.room?.config.hurry ? null : game);
      if (k === key) return;
      key = k; lit();
      const cells = v.spec().cells, nameAt = (id) => shortName(cells[id].pack);
      if (step === 'elige' && stops?.length) {
        msg.textContent = '¡Has acertado! ¿Dónde te bajas?';
        const options = stops.map((id) => ({ id, path: [id], emblem: cells[id].pack.id }));
        const box = h(`div.tb-dests.tb-dests--${Math.min(6, stops.length + 1)}.is-locked`, stops.map((id, i) => h('button.tb-dest.tb-dest--station.is-emblem', { type: 'button', dataset: { casilla: id }, aria: { label: `Opción ${'ABCDEF'[i]}: estación ${nameAt(id)}. Podrás ganar su emblema` }, 'on:click': () => pick(id), 'on:pointerenter': () => v.board.setHot(id), 'on:pointerleave': () => v.board.setHot(null), 'on:focus': () => v.board.setHot(id) },
          stops.length > 1 ? h('span.tb-dest__key', { aria: { hidden: 'true' } }, 'ABCDEF'[i]) : null, h('span.tb-dest__ico', { aria: { hidden: 'true' } }, v.iconOf(cells[id])), h('span.tb-dest__txt', h('small.tb-dest__flag', '¡Emblema!'), h('b', nameAt(id))))),
        h('button.tb-dest', { type: 'button', dataset: { act: 'me-quedo' }, 'on:click': () => pick(null) }, h('span.tb-dest__txt', h('small', 'Sin viajar'), h('b', 'Me quedo'))));
        clearTimeout(unlock); unlock = setTimeout(() => box.classList.remove('is-locked'), 550);
        mount(acts, box);
        v.frame(options);
        const view = v.cam.view();
        v.board.setLit(v.pawns[v.index].cell, options, (id) => pick(id), { view, flag: 13.2 / (view.unit || 1) });
        v.setGoals(options);
        if (v.keys) box.querySelector('button').focus({ preventScroll: true });
        v.say('Has acertado. Elige en qué estación te bajas.');
        return;
      }
      mount(acts, step === 'mira' ? guessNext(env, v) : null); v.frame();
      msg.textContent = step === 'mira' ? '¡Ya tienes todos los emblemas! Ahora viajan los demás.' : choice != null ? `Te bajarás en la estación ${nameAt(choice)}. Esperamos a los demás…` : 'Te quedas donde estás. Esperamos a los demás…';
    },
    clear() { if (el.hidden) return; el.hidden = true; key = ''; clock.set(null); lit(); mount(acts); },
    destroy() { clearTimeout(unlock); clock.destroy(); },
  };
}
