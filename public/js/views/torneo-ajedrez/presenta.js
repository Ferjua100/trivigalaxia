// Clásicos · AJEDREZ · TORNEO · QUIEN JUEGA · QUIEN DESCANSA DURANTE LAS SEMIFINALES O LA FINAL TIENE UN PAPEL, SI QUIERE (docs/TORNEO-AJEDREZ.md §4.5):
// «¿Presentas las semifinales?», con dos frases para leer en voz alta y, al lado, el cuadro. Si no quiere, mira o hace retos: ni se apunta ni se pregunta otra vez.
// También la pantalla de quien descansa al decir con quién toca (`pairs`) en una ronda normal: «Esta ronda descansas», y por qué.
import { h } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { Cuadro, cuadroDe } from '/js/ui/torneo-ajedrez/piezas.js';
import { Cabeza, Cara, Puntos, Quedan, Sala, diaFinal, quedanTxt } from './sala.js';

/** Por qué descansa: «Sois 19: en cada ronda descansa una persona distinta». */
export const porQue = (tour) => `Sois ${tour.here % 2 ? tour.here : tour.here + 1}: en cada ronda descansa una persona distinta.`;
const gente = (env) => env.ct.people ?? [];

export function Presenta(env, s) {
  const { tour, you } = s, final = tour.stage === 'final', cup = tour.cup, yo = env.quien(you.id), n = (id) => h('b', env.quien(id).name), jugando = ['semis', 'final'].includes(tour.phase);
  const frases = final ? [h('p', '¡Atención, clase!'), h('p', 'La Gran Final: ', n(cup.final.ids[0]), ' contra ', n(cup.final.ids[1]), '.'), h('p', 'Quien gane se lleva la Copa de Ajedrez.'), h('p', '¡Que empiece la partida!')]
    : [h('p', '¡Atención, clase!'), h('p', 'Primera semifinal: ', n(cup.semis[0].ids[0]), ' contra ', n(cup.semis[0].ids[1]), '.'), h('p', 'Segunda semifinal: ', n(cup.semis[1].ids[0]), ' contra ', n(cup.semis[1].ids[1]), '.'), h('p', '¡Que empiecen las partidas!')];
  const luego = you.left?.[1] > 0 ? ' La última partida la juegas.' : '';
  const el = Sala(null, Cabeza({ cara: Cara(yo, { animated: true }), titulo: final ? '¿Presentas la Gran Final?' : '¿Presentas las semifinales?', sub: `Esta ronda descansas: ${porQue(tour).replace(/^Sois (\d+):.*/, 'sois $1')}.${luego}`, extra: Quedan(env, s, !jugando ? (final ? 'Empieza en' : 'Empiezan en') : final ? 'La Gran Final' : 'Semifinales') }),
    h('div.ta-sala__dos.es-sigue', h('section.cla-panel.ta-lee', h('h2', 'Si quieres, léelo en voz alta'), h('blockquote', frases),
      jugando ? h('div.ta-lee__b', Button({ label: final ? 'Mirar la final' : 'Mirar una semifinal', icon: 'ojo', variant: 'info', dataset: { act: 'mirar' }, attrs: { 'data-autofocus': '' }, onClick: () => env.ir({ que: 'mira' }) }), Button({ label: 'Hacer retos', icon: 'cerebro', variant: 'secondary', dataset: { act: 'retos' }, onClick: () => env.ir({ que: 'reto' }) }))
        : h('p.ta-lee__luego', 'Cuando empiecen, podrás mirar o hacer retos.')),
      h('section.cla-panel.ta-asoma', h('h2', final ? 'La Gran Final' : 'Las semifinales'), Cuadro({ ...cuadroDe(tour, gente(env)), cuando: diaFinal(tour), alto: true }), h('p', final ? 'Quien gane se lleva la Copa.' : 'Quien gane juega la Gran Final.'))));
  return { el };
}
/** `pairs` y le toca descansar en una ronda normal. */
export function Descansas(env, s) {
  const { tour, you } = s, yo = env.quien(you.id), queda = quedanTxt(you.left);
  const el = Sala('ta-descansa', Cabeza({ cara: Cara(yo, { animated: true }), titulo: 'Esta ronda descansas', sub: `${porQue(tour)}${you.left?.[1] > 0 ? ' La próxima la juegas.' : ''}`, extra: [Puntos(you, { mas: '+1' }), Quedan(env, s, 'Empieza en')] }),
    h('section.cla-panel.ta-descansa__m', h('h2', 'Mientras, tú eliges'), h('p', 'Podrás hacer retos o mirar una partida.'), queda ? h('p.ta-descansa__q', queda) : null));
  return { el };
}
