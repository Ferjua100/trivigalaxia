// Clásicos · AJEDREZ · TORNEO · QUIEN JUEGA · QUIEN NO GANA (docs/TORNEO-AJEDREZ.md §6.5). En cada ronda pierde casi la mitad de la clase: su pantalla importa tanto
// como la otra. Mismo sitio, mismo tamaño y mismos colores que ganar; sin confeti, con su guía al lado. «¡Bien jugado!», quién ha ganado, lo que ha hecho de
// verdad en ESA partida (facts(), la misma del juego), un paso útil («Haz tú el mate», o «Ver mi partida») y qué viene. Nunca se le dice que ha perdido.
//   NoGana(env, s) → { el, destroy() }      con env.ultima: la partida que acaba de jugar en este portátil
import { h } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { Guia } from '/js/ui/torneo/piezas.js';
import { Hechos, hechos, medalla } from '/js/ui/torneo-ajedrez/piezas.js';
import { openMate } from '../ajedrez/final.js';
import { boardPrefs, mountBoard } from '../ajedrez/tablero.js';
import { follow } from '../ajedrez/voz.js';
import { Cabeza, Cara, Copita, Premio, Quedan, Sala, Viene, diaFinal, icon, queViene } from './sala.js';

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/** Qué viene, en dos líneas: su próxima partida y lo del cuadro. Solo con `you.left`: no se promete una partida a quien puede descansar. */
export function loQueViene(s) {
  const { tour, you } = s, v = queViene(tour), out = [], [a, b] = you.left ?? [0, 0], dia = diaFinal(tour);
  if (b > 0) out.push([icon('jugar', { size: null }), b === 1 ? (a ? 'Te queda una partida' : 'Puede que te quede una partida') : 'Otra partida', tour.stage === 'semis' ? (dia ? cap(dia) : 'Luego') : v.dia && !v.hoy ? cap(v.dia) : 'Hoy mismo, al acabar esta ronda']);
  if (tour.stage === 'rounds') out.push([Copita(), tour.semis === false ? 'La Gran Final' : 'Las semifinales', tour.semis === false ? 'Podrás verla desde tu sitio' : 'Podrás verlas desde tu sitio']);
  else if (tour.stage === 'semis') out.push([Copita(), 'La Gran Final', b > 0 ? 'Ese día, al acabar tu partida' : dia ? cap(dia) : 'Podrás verla desde tu sitio']);
  else out.push([Copita(), 'La Copa', 'Al acabar la Gran Final']);
  return out;
}

export function NoGana(env, s) {
  const { tour, you } = s, u = env.ultima, yo = env.quien(you.id), otro = env.quien(you.rival), juego = follow(u.moves), mate = u.reason === 'mate', semi = you.cup === 'bronze' && tour.stage === 'semis', caja = h('div.ta-mira__t');
  const prefs = boardPrefs(), board = mountBoard(caja, { readOnly: true, flip: u.colour === 'b', theme: prefs.theme, coords: prefs.letters ? undefined : false, sfx: false });
  board.set({ pos: juego.pos, last: juego.last, attackers: juego.checkers }, { animate: false });
  let layer = null;
  const paso = mate
    ? Button({ label: 'Haz tú el mate', icon: 'cerebro', variant: 'success', size: 'lg', dataset: { act: 'mate' }, attrs: { 'data-autofocus': '' }, onClick: () => { if (!layer) layer = openMate(juego.moves, { host: env.capa, under: [el], onClose: () => { layer = null; } }); } })
    : Button({ label: 'Ver mi partida', icon: 'ojo', variant: 'info', size: 'lg', dataset: { act: 'ver' }, attrs: { 'data-autofocus': '' }, onClick: () => env.repasa() });
  const btn = (label, ico, variant, act, modo) => Button({ label, icon: ico, variant, block: true, dataset: { act }, onClick: () => env.ir(modo) });
  const mientras = semi || tour.stage !== 'rounds' ? [btn(tour.stage === 'final' ? 'Mirar la final' : 'La otra semifinal', 'ojo', 'info', 'mirar', { que: 'mira' }), btn('Ver el cuadro', 'corona', 'secondary', 'cuadro', { que: 'cuadro' })] : [btn('Mirar una partida', 'ojo', 'info', 'mirar', { que: 'mira' }), btn('Hacer retos', 'cerebro', 'secondary', 'retos', { que: 'reto' })];
  const titulo = semi ? '¡Medalla de bronce!' : '¡Bien jugado!', gana = `${semi ? 'Pasa' : 'Ha ganado'} ${otro.name}.`, sub = semi ? `Has llegado a semifinales. ${gana}` : mate || !u.sub ? gana : `${gana} ${u.sub}`;
  const lista = hechos(u.moves, u.colour);
  const el = Sala(null, Cabeza({ cara: Cara(yo, { animated: true }), titulo, sub, extra: [Premio(u.rewards), Quedan(env, s, tour.stage === 'semis' ? 'Semifinales' : tour.stage === 'final' ? 'La Gran Final' : `Ronda ${tour.round}${tour.rounds ? ` de ${tour.rounds}` : ''}`)] }),
    h('div.ta-sala__dos.es-pierde', h('section.cla-panel.ta-mira', caja, h('div.ta-pierde__x', h('span.ta-reto__g', { class: { 'es-premio': semi }, aria: { hidden: 'true' } }, semi ? medalla(3) : Guia(yo, 'cheer', { animated: true })), h('h2', 'Tu partida'), lista.length ? Hechos(lista) : null, paso, mate ? h('p', `¿Ves cómo lo ha hecho ${otro.name}? Ahora, tú.`) : null)),
      h('section.cla-panel.ta-luego-yo', h('h2', 'Ahora viene'), loQueViene(s).map(Viene), h('h3', 'Mientras'), mientras)));
  return { el, destroy() { layer?.close(); board.destroy(); } };
}
