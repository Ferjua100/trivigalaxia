// Clásicos · AJEDREZ · TORNEO · QUIEN JUEGA · EL CUADRO en su portátil (docs/TORNEO-AJEDREZ.md §6.5 y §13): a pantalla entera al ganar la semifinal y cuando se quiera mirar,
// y al lado de su partida siguiente para quien no entra. No hay pantalla de «te has quedado fuera»: sale lo que ha hecho, con quién le toca y el cuadro, para seguirlo.
//   VerCuadro(env, s) · GanaSemi(env, s) · Siguiente(env, s)
import { h } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { Cuadro, anima, cuadroDe, cuantos, pasa, rey } from '/js/ui/torneo-ajedrez/piezas.js';
import { Cabeza, Cara, Nombre, Puntos, Quedan, Sala, diaFinal, icon, llevas, minutosDe, quedanTxt } from './sala.js';
import { vivas } from './mientras.js';

const ANCHO = () => innerWidth >= 760;
const gente = (env) => env.ct.people ?? [];
/** Qué deshizo el empate por entrar (`cup.why`), dicho a quien empató y no entra (§4.6). */
const POR = { played: 'han contado las rondas jugadas', power: 'han contado los puntos de los rivales', deep: 'han contado los puntos de los rivales', among: 'ha contado la partida entre quienes empataban', ahead: 'ha contado quién ha ido más rato por delante', luck: 'lo hemos echado a suertes' };

function Pantalla(env, s, { cls, cab, pie, mueve = null }) {
  const { tour, you } = s, cuadro = Cuadro({ ...cuadroDe(tour, gente(env), { yo: you.id }), alto: !ANCHO(), cuando: diaFinal(tour) });
  const el = h('section.ta-sala.ta-elcuadro', { class: cls }, cab, h('div.ta-elcuadro__m', cuadro), h('div.ta-elcuadro__b', pie));
  return { el, onShow() { mueve?.(cuadro); } };
}
const mirarBtn = (env, x, label) => Button({ label, icon: 'ojo', variant: 'info', dataset: { act: 'mirar', mesa: x.n }, onClick: () => env.ir({ que: 'mira', n: x.n }) });
const nombres = (env, x) => `${env.quien(x.white).name} y ${env.quien(x.black).name}`;

/** El cuadro, para mirarlo cuando se quiera. */
export function VerCuadro(env, s) {
  const { tour, you } = s, yo = env.quien(you.id), del = vivas(tour, you.id).filter((x) => x.cup), solo = !tour.cup?.semis;
  return Pantalla(env, s, { cab: Cabeza({ cara: Cara(yo, { animated: true }), titulo: 'El cuadro del torneo', sub: tour.cup ? (solo ? 'Quien gane la Gran Final se lleva la Copa.' : 'Quien gane cada semifinal juega la Gran Final.') : 'Las cuatro personas con más puntos entran en el cuadro.',
    extra: Button({ label: 'Volver', icon: 'atras', variant: 'secondary', dataset: { act: 'volver' }, attrs: { 'data-autofocus': '' }, onClick: () => env.ir(env.antes ?? { que: 'auto' }) }) }), pie: del.map((x) => mirarBtn(env, x, `Mirar ${nombres(env, x)}`)) });
}
/** Ha ganado su semifinal. */
export function GanaSemi(env, s) {
  const { tour, you } = s, dia = diaFinal(tour), otra = vivas(tour, you.id).find((x) => x.cup === 'semi');
  return Pantalla(env, s, { cls: 'es-gana', mueve: (c) => pasa(c), cab: h('header.ta-elcuadro__t', h('h1', { tabindex: '-1' }, '¡Pasas a la Gran Final!'), h('p', dia ? ['Es ', h('b', dia), '. Juegas por la Copa.'] : 'Juegas por la Copa.')),
    pie: [otra ? mirarBtn(env, otra, 'Mirar la otra semifinal') : null, env.ultima?.moves ? Button({ label: 'Ver mi partida', icon: 'recargar', variant: 'secondary', dataset: { act: 'ver' }, onClick: () => env.repasa() }) : null, Button({ label: 'Hacer retos', icon: 'cerebro', variant: 'secondary', dataset: { act: 'retos' }, onClick: () => env.ir({ que: 'reto' }) })] });
}
/**
 * `cup`, y no está en el cuadro: lo que lleva y, si ya se sabe, con quién le toca; al lado, las semifinales. A quien empató con alguien que entra se le dice,
 * solo aquí (`you.tied`). Con su bronce ya ganado, el día de la final: «Te queda una partida, y luego, ¡a ver la Gran Final!».
 */
export function Siguiente(env, s) {
  const { tour, you } = s, yo = env.quien(you.id), final = tour.stage === 'final' || !tour.cup?.semis, rival = you.rival ? env.quien(you.rival) : null, min = minutosDe(tour, you), sitios = tour.cup?.semis ? 'cuatro' : 'dos';
  const puntos = you.log.reduce((n, x) => n + (x.round <= (tour.rounds ?? 99) ? x.got : 0), 0) / 2;
  let titulo, sub;
  if (you.cup === 'bronze') { titulo = '¡Medalla de bronce!'; sub = you.left?.[1] > 0 ? 'Te queda una partida, y luego, ¡a ver la Gran Final!' : 'Y ahora, ¡a ver la Gran Final!'; }
  else if (you.tied) { titulo = `¡Has hecho ${cuantos(puntos)}!`; sub = `Los mismos que alguien ${final && !tour.cup?.semis ? 'de la Gran Final' : 'de semifinales'}. Solo había ${sitios} sitios, y ${POR[tour.cup?.why] ?? POR.power}.`; }
  else { titulo = final && tour.cup?.semis ? '¡Ya hay finalistas!' : llevas({ ...you, half: you.half ?? puntos * 2 }).replace(/^Ya llevas (.*)\.$/, '¡Llevas $1!').replace(/^Llevas (.*)\.$/, '¡Llevas $1!') || '¡A por la siguiente!'; sub = you.left?.[1] > 0 ? 'Y ahora, otra partida.' : 'Y ahora, ¡a mirar!'; }
  const lado = (p, c, mio) => h('div.ta-duelo__l', { class: `es-${c}` }, h('span.ta-duelo__c', Cara(p, { animated: true }), rey(c)), mio ? h('i', 'Tú') : null, Nombre(p), h('small', c === 'w' ? (mio ? 'Blancas: empiezas tú' : 'Blancas: empieza') : mio ? 'Negras: juegas después' : 'Negras'));
  const duelo = rival && you.colour
    ? h('section.cla-panel.ta-duelo', h('h2', `¡Te toca con ${rival.name}!`), h('div.ta-duelo__m', lado(yo, you.colour, true), lado(rival, you.colour === 'w' ? 'b' : 'w')), h('p', icon('reloj', { size: 26 }), h('span', h('b', `${min} minutos por persona.`), ' Si tu reloj llega a 0, gana la otra persona.')))
    : h('section.cla-panel.ta-duelo.es-pronto', h('h2', you.left?.[1] > 0 ? 'Enseguida sabrás con quién te toca' : final ? 'Podrás ver la Gran Final desde tu sitio' : 'Podrás ver las semifinales desde tu sitio'), h('div.ta-duelo__yo', Cara(yo, { animated: true })), h('p', quedanTxt(you.left) || 'Mira y piensa. ¡Sin soplar!'));
  const cuadro = Cuadro({ ...cuadroDe(tour, gente(env), { yo: you.id }), cuando: diaFinal(tour), alto: true });
  const el = Sala(null, Cabeza({ cara: Cara(yo, { animated: true }), titulo, sub, extra: [you.cup === 'bronze' ? Puntos(you) : null, Quedan(env, s, rival ? 'Se abre sola en' : 'Seguimos en')] }),
    h('div.ta-sala__dos.es-sigue', duelo, h('section.cla-panel.ta-asoma', h('h2', final ? 'La Gran Final' : 'Las semifinales'), cuadro, h('p', 'Al acabar, puedes mirarlas.'.replace('mirarlas', final ? 'mirarla' : 'mirarlas')))));
  // sin pizarra (con amigos) las caras llegan aquí: el servidor manda el cuadro desde el principio (§6)
  return { el, onShow() { if (tour.phase === 'cup' && env.sinPizarra && !env.visto(`cuadro:${tour.stage}`)) { if (tour.cup?.semis && tour.stage === 'semis') anima(cuadro, { inicio: 300, paso: 700 }); else pasa(cuadro); } } };
}
