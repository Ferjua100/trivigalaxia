// Clásicos · AJEDREZ · TORNEO · #/ajedrez/torneo/:code/mandos · LOS MANDOS DEL DOCENTE, en su portátil (docs/TORNEO-AJEDREZ.md §6.3 y §6.4).
//
// El docente no juega y casi no hace falta: cada momento tiene su relevo y la ronda siguiente empieza sola. Solo hace falta para empezar el día y para
// elegir si falta alguien del cuadro. A la vista, siempre lo mismo: Pausar / Seguir · Abrir la pizarra · Acabar por hoy · Más.
//   torneo-ajedrez/espera-docente.js   la sala de espera: quién falta y «¡Empezar con 17!»     falta.js    falta alguien del cuadro
//   mesa-docente.js                    todos los tableros, y uno en grande                      acabar.js   «Acabar por hoy»
//   porque.js                          «¿Por qué estas cuatro?»                                 barra.js    los botones, «Más» y lo común
// La sala (el sitio, los tableros, los relojes, los avisos) es la misma de la pizarra: Sala, en torneo-ajedrez/barra.js. Todo lo de `host` se queda aquí.
import { h, mount } from '/js/core/dom.js';
import { Button, glyph } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { COLORES, Cuadro, cuadroDe } from '/js/ui/torneo-ajedrez/piezas.js';
import { Botones, Mayus, Sala, calendario, cuenta, elDia, enJuego, minus, queViene, tramo, vieneHoy } from './torneo-ajedrez/barra.js';
import { EsperaDocente } from './torneo-ajedrez/espera-docente.js';
import { Falta } from './torneo-ajedrez/falta.js';
import { Tarjetas, abrirResultados } from './torneo-ajedrez/mesa-docente.js';
import { abrirPorque } from './torneo-ajedrez/porque.js';

const PAUSA = { host: 'En pausa: los relojes están parados', restart: 'El juego se ha actualizado', net: 'Se ha ido internet: los relojes están parados' };

/** Todo lo que no es la sala de espera ni elegir si falta alguien: los tableros, o qué viene. */
function Mandos(env) {
  const titulo = h('h1'), momento = h('p'), botones = Botones(env), medio = h('div.tam-medio'), pie = h('footer.ta-mandos__pie'), tarjetas = Tarjetas(env), reloj = h('b', '');
  const el = h('section.ta-mandos', { style: COLORES }, h('header.ta-mandos__cab', h('button.cla-volver.con-texto', { type: 'button', aria: { label: 'Volver: Salir' }, 'on:click': () => env.salir() }, glyph('back'), h('span', 'Salir')), h('div', titulo, momento), botones.el), medio, pie);
  let forma = '';

  /** Entre rondas, al acabar el día, con el cuadro recién hecho o en la ceremonia: qué pasa ahora y el botón de lo que viene. */
  function Ahora() {
    const { tour } = env, c = calendario(tour, env.now()), viene = queViene(tour), hoy = vieneHoy(tour, c);
    const boton = (label, que = 'next') => Button({ label, icon: 'jugar', size: 'xl', shine: true, dataset: { act: 'siguiente', primero: '' }, onClick: () => env.do(que) });
    if (tour.phase === 'ceremony') return [h('span.tam-ahora__a', icon('corona', { size: null })), h('h2', tour.champion ? `La Copa es para ${env.person(tour.champion).name}` : 'Torneo terminado'), h('p', 'La ceremonia está en la pizarra. El premio de cada persona, en su portátil. La Copa y las medallas quedan en su vitrina.'), Button({ label: 'Ir a Mis clases', icon: 'clase', size: 'lg', dataset: { act: 'salir' }, onClick: () => env.salir() })];
    if (tour.phase === 'dayend') return [h('span.tam-ahora__a', icon('calendario', { size: null })), h('h2', 'Por hoy, ya está'), h('p', c.luego ? `${c.luego.que}: ${elDia(c.luego, c)}. ` : '', 'Se guarda y se cierra solo en ', reloj, ' s.'), h('div.tam-ahora__b', Button({ label: `Una más hoy: ${viene}`, icon: 'jugar', variant: 'secondary', size: 'lg', dataset: { act: 'siguiente' }, onClick: () => env.do('next') }))];
    if (tour.phase === 'cup') return [h('span.tam-ahora__a', icon('corona', { size: null })), h('h2', tour.stage === 'final' || !tour.cup?.semis ? 'El cuadro: la Gran Final' : 'El cuadro: las semifinales'), h('p', hoy ? ['En la pizarra, las caras. Enseguida, con quién toca: ', reloj, ' s.'] : `Se juega ${c.luego ? elDia(c.luego, c) : 'otro día'}.`)];
    if (tour.phase === 'pairs') return null;
    return [h('span.tam-ahora__a', icon('jugar', { size: null })), h('h2', tour.stage === 'rounds' ? `Ronda ${tour.round} acabada` : 'Semifinales acabadas'), hoy ? h('p', `${Mayus(viene)} empieza sola en `, reloj, ' s. No tienes que hacer nada.') : h('p', `Hoy no toca más: ${viene}, ${c.luego ? elDia(c.luego, c) : 'otro día'}.`), hoy ? h('div.tam-ahora__b', boton(`Empezar ${viene}`)) : null];
  }
  function pinta() {
    const { tour, host } = env, hayMesas = tour.tables.length > 0, vivas = enJuego(tour).length, quedan = env.left(), conCuadro = Boolean(tour.cup), ahora = hayMesas ? null : Ahora();
    // hasta que empieza la ronda siguiente se puede cambiar un resultado (§6.4): aquí, que ya no hay tableros a la vista
    if (ahora && host?.last?.length) ahora.push(h('div.tam-ahora__r', Button({ label: 'Resultados de la ronda', icon: 'recargar', variant: 'ghost', size: 'sm', dataset: { act: 'resultados' }, onClick: () => abrirResultados(env) })));
    titulo.textContent = tour.title ? `Torneo de ${tour.title}` : 'Torneo de ajedrez';
    mount(momento, h('b', tramo(tour)), tour.paused ? ` · ${PAUSA[tour.paused.by] ?? 'En pausa'}${tour.paused.by === 'restart' ? `: han vuelto ${tour.here} de ${tour.total}` : ''}` : tour.phase === 'pairs' ? ' · Ya saben con quién les toca' : tour.phase === 'resume' ? ' · Primero, las partidas a medias' : hayMesas ? ` · ${vivas === 1 ? 'Queda 1 partida' : `Quedan ${vivas} partidas`}${quedan !== null ? `, ${Math.max(1, Math.ceil(quedan / 60_000))} min como mucho` : ''}` : '');
    botones.update();
    const ahoraForma = `${hayMesas}:${conCuadro}:${tour.phase}`;
    el.classList.toggle('es-semis', conCuadro);
    const aside = conCuadro ? h('aside.cla-panel.ta-mandos__cuadro', h('h2', 'El cuadro'), Cuadro({ ...cuadroDe(tour, env.people), alto: Boolean(tour.cup.semis), mini: !tour.cup.semis, animado: false, cuando: (() => { const c = calendario(tour, env.now()); return c.final ? Mayus(elDia(c.final, c)) : ''; })() }), tour.cup.semis ? h('p', 'Si una semifinal acaba en tablas, juegan otra cortita.') : h('p', 'Si la final acaba en tablas, juegan otra cortita.'),
      host.cut ? Button({ label: tour.cup.semis ? '¿Por qué estas cuatro?' : '¿Por qué estas dos?', icon: 'ayuda', variant: 'secondary', size: 'sm', dataset: { act: 'porque' }, onClick: () => abrirPorque(env) }) : null) : null;
    if (hayMesas) tarjetas.update();
    const cuerpo = hayMesas ? tarjetas.el : h('section.cla-panel.tam-ahora', ahora);
    const foco = medio.contains(document.activeElement) ? document.activeElement.dataset?.act : null;
    if (forma !== ahoraForma || !hayMesas || conCuadro) mount(medio, conCuadro ? h('div.ta-mandos__dos', aside, cuerpo) : cuerpo);
    forma = ahoraForma;
    if (foco) medio.querySelector(`[data-act="${foco}"]`)?.focus({ preventScroll: true });
    mount(pie, icon('info', { size: 24 }), tour.phase === 'resume' ? [h('p', h('b', 'Primero, lo que quedó a medias.'), ' Las demás personas, retos o a mirar. Luego empieza la ronda nueva.'), enJuego(tour).length && !tour.cup ? h('span.ta-llegan__t', '¿Vais justos? ', Button({ label: 'Que sean tablas y seguimos', icon: 'escudo', variant: 'secondary', size: 'sm', dataset: { act: 'tablas-y-seguimos' }, onClick: () => env.do('next', { tables: 'draw' }) })) : null]
      : h('p', h('b', 'No tienes que hacer nada'), hayMesas ? `: ${tour.stage === 'final' ? 'al acabar, la ceremonia empieza sola' : `${minus(queViene(tour))} empieza sola`}. Si hace falta, toca una partida para parar su reloj o poner el resultado.` : ': todo sigue solo. Solo te preguntaremos si falta alguien de las semifinales o de la final.'));
    tick();
    env.encoge(el);
  }
  function tick() { const ms = env.left(); reloj.textContent = ms === null ? '…' : cuenta(ms); if (env.tour.tables.length) tarjetas.tick(); }
  pinta();
  return { el, update: pinta, boards(changed) { tarjetas.boards(changed); env.encoge(tarjetas.el); }, tick, lee: () => `${tramo(env.tour)}.` };
}

const queToca = (tour, host) => (tour.phase === 'lobby' ? ['espera', EsperaDocente] : host?.missing ? [`falta:${host.missing.what}:${host.missing.ids.join()}`, Falta] : ['mandos', Mandos]);

export default function view(ctx, o = {}) { return Sala(ctx, { mandos: true, css: '/css/views/torneo-ajedrez-mandos.css', pantalla: queToca, ...o }); }
