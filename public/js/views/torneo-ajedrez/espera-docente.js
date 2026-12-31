// Clásicos · AJEDREZ · TORNEO · EL DOCENTE: la sala de espera, que es lo primero de cada día (docs/TORNEO-AJEDREZ.md §6 `lobby`, §6.3 y §13).
// Quién ha entrado, QUIÉN FALTA, CON SU NOMBRE, qué toca hoy con lo que dura (y lo que quedó a medias dentro) y un botón: «¡Empezar con 17!».
// Se avisa antes de empezar, cuando aún se puede ir a buscar a alguien: va señalada la persona que juega la final o que puede llegar a semifinales (`host.key`).
import { h, mount } from '/js/core/dom.js';
import { Button, glyph } from '/js/ui/index.js';
import { Cara } from '/js/ui/torneo/piezas.js';
import { COLORES } from '/js/ui/torneo-ajedrez/piezas.js';
import { CHESS_TOURNAMENT } from '/shared/clasicos/ajedrez/torneo-online.js';
import { GAME_NAME } from '/shared/constants.js';
import { Nombre, calendario, juntos, queViene, tocaHoy } from './barra.js';

export function EsperaDocente(env) {
  const el = h('section.ta-mandos.ta-llegan', { style: COLORES });
  function pinta() {
    const { tour, host } = env, c = calendario(tour, env.now()), estan = host.all.filter((p) => p.here).map((p) => env.person(p.id)), faltan = host.all.filter((p) => !p.here).map((p) => env.person(p.id)), clave = new Set(host.key ?? []);
    const final = tour.stage === 'final', minimo = tour.round ? CHESS_TOURNAMENT.minLater : CHESS_TOURNAMENT.min, puede = estan.length >= minimo, hoy = host.today ?? null, claves = faltan.filter((p) => clave.has(p.id));
    const toca = tocaHoy(tour, c) || (tour.round ? queViene(tour) : 'empieza el torneo');
    const foco = document.activeElement?.dataset?.act;
    mount(el, h('header.ta-mandos__cab', h('button.cla-volver.con-texto', { type: 'button', aria: { label: 'Volver: Salir' }, 'on:click': () => env.salir() }, glyph('back'), h('span', 'Salir')),
      h('div', h('h1', tour.title ? `Torneo de ${tour.title}` : 'Torneo de ajedrez'), h('p', h('b', `Hoy: ${toca}`), ` · ${c.hoy ? `${c.hoy.texto}, ` : ''}${hoy ? `unos ${hoy.minutes} minutos` : `${tour.minutes} minutos por persona`}`)),
      h('div.ta-mandos__b', Button({ label: 'Abrir la pizarra', icon: 'clase', variant: 'info', dataset: { act: 'pizarra' }, onClick: () => env.abrirPizarra() }), Button({ label: 'Una sola pantalla', icon: 'pantalla-completa', variant: 'secondary', dataset: { act: 'una-pantalla' }, onClick: () => env.aPizarra() }))),
    h('div.ta-llegan__m', h('section.cla-panel', h('h2', h('b', String(estan.length)), estan.length === 1 ? ' ya está' : ' ya están'), estan.length ? h('ul.ta-llegan__l', { class: { 'tam-muchos': estan.length > 18 } }, estan.map((p) => h('li', Cara(p), Nombre(p)))) : h('p.tam-nadie', `Todavía no ha entrado nadie. Diles que abran ${GAME_NAME} y toquen «Entrar».`)),
      h('aside', h('section.cla-panel', h('h2', h('b', String(faltan.length)), faltan.length === 1 ? ' no ha entrado' : ' no han entrado'),
        faltan.length ? h('ul.ta-llegan__f', { class: { 'tam-muchos': faltan.length > 8 } }, faltan.map((p) => h('li', { class: { 'es-clave': clave.has(p.id) } }, Cara(p), Nombre(p), clave.has(p.id) ? h('small', final ? 'Juega la final' : tour.cup ? 'Juega una semifinal' : 'Puede llegar a semifinales') : null))) : null,
        h('p', !faltan.length ? '¡Estáis todos!' : claves.length ? `Espera un poco a ${juntos(claves.map((p) => p.name))}. Si no ${claves.length > 1 ? 'vienen' : 'viene'}, ${tour.cup ? 'al empezar te preguntamos qué hacer' : 'no pasa nada: sigue en juego'}.` : 'No hace falta esperar: si llegan en los 3 primeros minutos, juegan ya.')),
      hoy?.resume ? h('section.cla-panel', h('h2', 'Primero'), h('div.ta-llegan__a', h('p', 'Se acaban las partidas que quedaron a medias: ', h('b', `${hoy.resume} minutos más.`))), h('div.ta-llegan__t', h('span', '¿Vais justos?'), h('small', 'Al empezar puedes dejarlas en tablas'))) : null)),
    h('footer.ta-llegan__pie', puede ? null : h('p', `Hacen falta ${minimo} personas para empezar.`), Button({ label: `¡Empezar con ${estan.length}!`, icon: 'jugar', size: 'xl', shine: puede, disabled: !puede, dataset: { act: 'empezar', primero: '' }, onClick: () => env.start() })));
    env.encoge(el);
    if (foco) el.querySelector(`[data-act="${foco}"]`)?.focus({ preventScroll: true });
    // con teclado: en cuanto se puede empezar, el foco está en «¡Empezar…!» (si no lo tiene ya otra cosa de esta pantalla)
    else if (puede && !document.querySelector('.modal') && (!document.activeElement || document.activeElement === document.body || document.activeElement.tagName === 'MAIN' || !el.contains(document.activeElement))) el.querySelector('[data-act="empezar"]')?.focus({ preventScroll: true });
  }
  pinta();
  return { el, update: pinta, lee: () => `${env.host.all.filter((p) => p.here).length} ya están.` };
}
