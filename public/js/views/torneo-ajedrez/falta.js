// Clásicos · AJEDREZ · TORNEO · EL DOCENTE: falta alguien del cuadro (docs/TORNEO-AJEDREZ.md §6.3). Se elige UNA SOLA VEZ, aunque falten dos o más:
// esperar a otro día, o que entre quien va después. NO VIENE NADA MARCADO: con prisa, un «Así está bien» dejaría fuera a quien falta sin haberlo
// pensado; el botón pone «Elige una» hasta que se elige. Cada opción dice los nombres, el día y lo que cuesta. Solo lo ve el docente: en la pizarra,
// nada; con una sola pantalla, un punto en la barra («Hay algo que decidir») que abre esto mismo en una ventana.
import { h, mount } from '/js/core/dom.js';
import { Button, glyph, openModal } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { Cara } from '/js/ui/torneo/piezas.js';
import { COLORES, copaAjedrez, diasDe } from '/js/ui/torneo-ajedrez/piezas.js';
import { Mayus, Nombre, calendario, juntos } from './barra.js';

/** Lo que se pregunta y las dos opciones, con sus frases. `missing`: { what, ids, next, day, minutes: { wait, next } } */
function caso(env) {
  const { tour, host } = env, { what, ids, next, day, minutes } = host.missing, c = calendario(tour, env.now());
  const faltan = ids.map(env.person), entran = next.map(env.person), F = juntos(faltan.map((p) => p.name)), E = juntos(entran.map((p) => p.name)), varios = faltan.length > 1;
  const dia = day ? `el ${diasDe([{ day, rounds: [] }])[0].texto}` : 'otro día', hoy = c.hoy ? Mayus(c.hoy.texto) : 'Hoy';
  const estan = what === 'semis' ? [] : (what === 'final' ? tour.cup?.final.ids ?? [] : (tour.cup?.semis ?? []).filter((g) => g.state === 'saved').flatMap((g) => g.ids)).filter((id) => id !== null && id !== undefined && !ids.includes(id)).map(env.person);
  const esperar = [icon('calendario', { size: null }), `Esperar a ${F}`];
  if (what === 'final') return { que: 'La Gran Final', hoy, estan, faltan, no: 'Hoy no está', pregunta: `${F} no ${varios ? 'están' : 'está'}. ¿Qué hacemos con la final?`, si: `Si ${F} ${varios ? 'llegan' : 'llega'} mientras tanto, ${varios ? 'juegan' : 'juega'} su final.`,
    ops: { wait: [...esperar, `La final, ${dia}: lo primero, con toda la clase mirando. Unos ${minutes.wait} minutos. Hoy, una partida más.`], next: [entran[0] ? Cara(entran[0]) : icon('amigos', { size: null }), `Que ${entran.length > 1 ? 'jueguen' : 'juegue'} ${E}`, `La final, hoy: unos ${minutes.next} minutos. ${F} ${varios ? 'tienen' : 'tiene'} su medalla igual.`] } };
  if (what === 'resume') return { que: 'La semifinal a medias', hoy, estan, faltan, no: 'Hoy no está', pregunta: `${F} no ${varios ? 'están' : 'está'}. ¿Qué hacemos con su semifinal?`, si: `Si ${F} ${varios ? 'llegan' : 'llega'} mientras tanto, la partida sigue donde estaba.`,
    ops: { wait: [...esperar, `La semifinal sigue ${dia}: ese día, unos ${minutes.wait} minutos. Hoy, una partida más.`], next: [entran[0] ? Cara(entran[0]) : icon('amigos', { size: null }), `Que pase ${E}`, `Pasa a la Gran Final, que se juega hoy: unos ${minutes.next} minutos. ${F} ${varios ? 'tienen' : 'tiene'} su medalla de bronce.`] } };
  return { que: 'Semifinales', hoy, estan, faltan, no: 'Ahora no está', pregunta: `${F} no ${varios ? 'están' : 'está'}. ¿Qué hacemos con las semifinales?`, si: `Si ${varios ? 'alguien vuelve' : `${F} vuelve`} antes de empezar, juega. Y si no, su medalla de bronce es suya.`,
    ops: { next: entran.length ? [Cara(entran[0]), `Que ${entran.length > 1 ? 'jueguen' : 'juegue'} ${E}`, `Hoy, como estaba previsto: unos ${minutes.next} minutos más. Las semifinales se rehacen con quienes están.`] : [copaAjedrez(), 'Gran Final directa', `Hoy no hay cuatro personas para las semifinales. Juegan la final las dos que van delante: unos ${minutes.next} minutos.`],
      wait: [...esperar, `Las semifinales, ${dia}, antes de la final: ese día, unos ${minutes.wait} minutos. Hoy, una partida más.`] } };
}

/** Lo de elegir, para la pantalla y para la ventana. `alElegir`: cuando ya está mandado. */
function Elegir(env, { alElegir = () => {} } = {}) {
  const k = caso(env), caja = h('div.ta-falta__o', { role: 'radiogroup', aria: { label: k.pregunta } }), pie = h('div.ta-falta__s');
  let elegido = null;
  const op = (id, [arte, titulo, sub]) => h('button.cla-version', { type: 'button', class: { 'es-on': elegido === id }, role: 'radio', dataset: { act: id }, aria: { checked: String(elegido === id) }, 'on:click': () => { elegido = id; pinta(); caja.querySelector('.es-on')?.focus(); } }, h('span.ta-falta__a', arte), h('span.cla-version__t', h('b', titulo), h('small', sub)), h('i', glyph('check')));
  function pinta() {
    const ops = caso(env).ops;      // las caras se hacen otra vez: un nodo no puede estar en dos sitios
    mount(caja, Object.entries(ops).map(([id, o]) => op(id, o)));
    mount(pie, Button({ label: elegido === null ? 'Elige una' : 'Así está bien', icon: elegido === null ? null : 'check', size: 'lg', disabled: elegido === null, dataset: { act: 'decidir' }, onClick: async () => { if (await env.missing(elegido)) alElegir(); } }));
  }
  pinta();
  const todos = k.estan.length + k.faltan.length;
  const cuerpo = h('div.ta-falta__c', h('div.ta-falta__v', { class: { 'es-4': todos > 2 } }, k.estan.map((p) => h('span', Cara(p), Nombre(p), h('small', 'Está en clase'))), todos > 2 || !k.estan.length ? null : h('span.ta-falta__copa', copaAjedrez()), k.faltan.map((p) => h('span.es-no', Cara(p), Nombre(p), h('small', k.no)))),
    h('h2', { tabindex: '-1', dataset: { primero: '' } }, k.pregunta), caja, h('div.ta-falta__b', h('p', k.si), pie));
  return { k, cuerpo };
}

/** En los mandos, la pantalla entera. */
export function Falta(env) {
  const el = h('section.ta-falta', { style: COLORES });
  const pinta = () => { const { k, cuerpo } = Elegir(env); mount(el, h('header.ta-mandos__cab', h('button.cla-volver.con-texto', { type: 'button', aria: { label: 'Volver: Salir' }, 'on:click': () => env.salir() }, glyph('back'), h('span', 'Salir')), h('div', h('h1', env.tour.title ? `Torneo de ${env.tour.title}` : 'Torneo de ajedrez'), h('p', h('b', k.que), ` · ${k.hoy}`))), cuerpo); env.encoge(el); };
  pinta();
  // lo elegido no se pierde porque llegue un estado igual: solo se rehace si cambia quién falta (la clave de la pantalla lo lleva)
  return { el, update() {} };
}
/** Con una sola pantalla, en una ventana. */
export function abrirFalta(env) {
  if (!env.host?.missing) return null;
  let modal = null;
  const { k, cuerpo } = Elegir(env, { alElegir: () => modal.close() });
  modal = openModal({ title: k.que, size: 'xl', class: 'ta-falta-modal', content: h('div.ta-falta.ta-falta--ventana', { style: COLORES }, cuerpo) });
  env.encoge(document.getElementById('overlay-root') ?? document.body, 15);
  return modal;
}
