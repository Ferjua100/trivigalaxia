// Clásicos · AJEDREZ · TORNEO · QUIEN JUEGA · EL FINAL (docs/TORNEO-AJEDREZ.md §4.7, §6.5 y §12): la Copa, una, para quien gana; medalla de plata para la otra
// finalista y de bronce para quien jugó una semifinal o se la ganó; y para todo el mundo, lo que ha hecho, sin ceros, y su premio. Las medallas no se llaman
// ganar. El bronce sale primero en grande, en el momento (5 s o hasta que toque), igual de grande que la plata.
//   Final(env, s) (`ceremony`) · BronceYa(env, s) · FinalGanada(env, s): ha acabado la Gran Final y otras mesas siguen
import { h } from '/js/core/dom.js';
import { Button, RewardChips } from '/js/ui/index.js';
import { Guia, confeti } from '/js/ui/torneo/piezas.js';
import { medalla, nombreMedalla } from '/js/ui/torneo-ajedrez/piezas.js';
import { follow } from '../ajedrez/voz.js';
import { COLORES, Cara, copaAjedrez, icon, rayos } from './sala.js';

const pantalla = (cls, seed, n, arte, ...x) => h('section.ta-fin', { class: cls, style: COLORES }, confeti({ n, width: 1366, height: 657, seed }), arte, h('div.ta-fin__x', x));
const premio = (prize) => (prize && (prize.coins || prize.xp) ? RewardChips({ coins: prize.coins, xp: prize.xp }) : null);
const laCopaEs = (env, tour) => (tour.champion ? h('p.ta-fin__quien', h('span', copaAjedrez()), h('span', 'La Copa es para ', h('b', env.quien(tour.champion).name))) : null);
const btn = (label, ico, o, onClick) => Button({ label, icon: ico, size: 'lg', ...o, onClick });
const vitrina = (env) => btn('Ver mi vitrina', 'corona', { shine: true, dataset: { act: 'vitrina' } }, () => env.salir('/perfil'));
const salir = (env) => btn('Salir', 'casa', { variant: 'secondary', dataset: { act: 'salir' } }, () => env.salir());

/** Sus tres mejores números entre partidas, ganadas, jaques mate, piezas comidas y jugadas, sin ceros (§6.5). */
export function numeros(you) {
  const suyas = you.log.filter((x) => x.rival !== null), con = suyas.filter((x) => x.moves).map((x) => ({ x, hist: follow(x.moves).hist })), mias = con.map(({ x, hist }) => hist.filter((m) => m.color === x.colour));
  const mates = con.filter(({ x, hist }) => x.got === 2 && /#$/.test(hist.at(-1)?.san ?? '')).length, comidas = mias.flat().filter((m) => m.move.take).length, jugadas = mias.flat().length;
  return [[suyas.length, suyas.length === 1 ? 'partida' : 'partidas'], [you.wins, you.wins === 1 ? 'ganada' : 'ganadas'], [mates, mates === 1 ? 'jaque mate' : 'jaques mate'], [comidas, comidas === 1 ? 'pieza comida' : 'piezas comidas'], [jugadas, jugadas === 1 ? 'jugada' : 'jugadas']].filter(([n]) => n > 0).slice(0, 3);
}
function ConMedalla(env, s, n, p, { ya = false, pie }) {
  const { tour, you } = s, yo = env.quien(you.id);
  return pantalla(['es-plata', `es-m${n}`], n === 2 ? 'plata' : 'bronce', 70, h('div.ta-fin__arte', rayos(n === 2 ? '#DDE6FF' : '#FFC79A'), h('span.ta-fin__copa', medalla(n)), h('span.ta-fin__cara', Cara(yo, { animated: true }))),
    h('p.ta-fin__p', p), h('h1', { tabindex: '-1' }, `¡${nombreMedalla(n)}!`), h('p.ta-fin__v', icon('corona', { size: 28 }), ya ? 'Ya es tuya.' : 'Ya está en tu vitrina.'), ya ? null : premio(you.prize), ya ? h('p.ta-fin__quien', h('span', copaAjedrez()), h('span', 'Pasa ', h('b', env.quien(you.rival).name))) : laCopaEs(env, tour), h('div.ta-fin__b', pie));
}

/** `ceremony`: su premio. */
export function Final(env, s) {
  const { tour, you } = s, yo = env.quien(you.id), clase = tour.kind === 'class', repasar = tour.finale?.from != null ? btn('Repasar la final', 'recargar', { variant: 'info', dataset: { act: 'repasar' } }, () => env.repasaFinal()) : null;
  if (tour.champion === you.id) return { el: pantalla('es-copa', 'gana', 80, h('div.ta-fin__arte', rayos('#FFD34D'), h('span.ta-fin__copa', copaAjedrez({ animated: true })), h('span.ta-fin__cara', Cara(yo, { animated: true }))),
    h('p.ta-fin__p', 'Has ganado la Gran Final'), h('h1', { tabindex: '-1' }, '¡La Copa de Ajedrez es tuya!'), h('p.ta-fin__v', icon('corona', { size: 28 }), clase ? 'Ya está en tu vitrina, con el nombre de tu clase.' : 'Ya está en tu vitrina.'), premio(you.prize),
    clase ? h('p.ta-fin__ojo', icon('pantalla-completa', { size: 26 }), 'Mira la pizarra') : null, h('div.ta-fin__b', vitrina(env), repasar)), confeti: true };
  if (you.cup === 'silver') return { el: ConMedalla(env, s, 2, 'Has llegado a la Gran Final', { pie: [vitrina(env), repasar] }) };
  if (you.cup === 'bronze') return { el: ConMedalla(env, s, 3, you.missed ? 'Te ganaste un sitio en el cuadro' : tour.cup?.semis ? 'Has llegado a semifinales' : 'Has quedado entre las tres primeras personas', { pie: [vitrina(env), repasar] }) };
  const datos = numeros(you);
  return { el: pantalla(null, 'juega', 45, h('div.ta-fin__arte.es-yo', rayos('#8F7BFF'), h('span.ta-fin__cara', Cara(yo, { animated: true })), h('span.ta-fin__g', Guia(yo, 'cheer', { animated: true }))),
    h('p.ta-fin__p', 'Torneo terminado'), h('h1', { tabindex: '-1' }, '¡Qué bien has jugado!'), datos.length ? h('ul.ta-fin__d', datos.map(([n, t]) => h('li', h('b', String(n)), h('span', t)))) : null, premio(you.prize), laCopaEs(env, tour),
    h('div.ta-fin__b', btn('Mis partidas', 'recargar', { variant: 'info', dataset: { act: 'partidas' } }, () => env.salir('/clasicos/mias')), salir(env))) };
}
/** No ha ganado su semifinal: primero, la medalla, a pantalla completa. */
export function BronceYa(env, s) {
  const otra = s.tour.cup?.semis?.some((g) => g.state !== 'done' && !g.ids.includes(s.you.id));
  return { el: ConMedalla(env, s, 3, 'Has llegado a semifinales', { ya: true, pie: [btn(env.ultima ? 'Ver mi partida' : 'Seguir', 'recargar', { dataset: { act: 'seguir' }, attrs: { 'data-autofocus': '' } }, () => env.ir({ que: 'auto' })), otra ? btn('La otra semifinal', 'ojo', { variant: 'info', dataset: { act: 'mirar' } }, () => env.ir({ que: 'mira' })) : null] }) };
}
/** Ha acabado la Gran Final y otras mesas no: nadie se la pierde (§4.7). Quién la ha ganado solo lo sabe este portátil si la ha jugado aquí. */
export function FinalAcabada(env, s, got = null) {
  const { you } = s, yo = env.quien(you.id), gane = you.cup === 'final' && got === 2, jugue = you.cup === 'final';
  return { el: pantalla(gane ? 'es-copa' : null, 'final', gane ? 60 : 0, h('div.ta-fin__arte', rayos('#FFD34D'), h('span.ta-fin__copa', copaAjedrez({ animated: true })), h('span.ta-fin__cara', Cara(yo, { animated: true }))),
    h('p.ta-fin__p', jugue ? 'Has jugado la Gran Final' : 'La Gran Final ha terminado'), h('h1', { tabindex: '-1' }, gane ? '¡Has ganado la Gran Final!' : jugue ? '¡Qué final!' : '¡Enseguida la vemos!'), h('p.ta-fin__v', icon('reloj', { size: 28 }), gane ? 'La Copa, en un momento.' : 'En un momento, la Copa.'),
    h('p.ta-fin__ojo', icon('pantalla-completa', { size: 26 }), 'Aún quedan partidas en juego'), h('div.ta-fin__b', btn('Mirar una partida', 'ojo', { variant: 'info', dataset: { act: 'mirar' } }, () => env.ir({ que: 'mira' })), btn('Hacer retos', 'cerebro', { variant: 'secondary', dataset: { act: 'retos' } }, () => env.ir({ que: 'reto' })))) };
}
