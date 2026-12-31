// Clásicos · AJEDREZ · TORNEO · EL DOCENTE: «¿Por qué estas cuatro?» (docs/TORNEO-AJEDREZ.md §4.6). Para contestar a «¿por qué entra Brisa y yo no?»
// sin hacer cuentas: quiénes tenían los mismos puntos que la última persona que entra, qué lo decidió y con qué números (`host.cut`, de cutReport).
// Solo aquí: en la pizarra no sale nunca; con una sola pantalla, va dentro de «Las partidas».
import { h } from '/js/core/dom.js';
import { Button, openModal } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { Cara } from '/js/ui/torneo/piezas.js';
import { COLORES, cuantos } from '/js/ui/torneo-ajedrez/piezas.js';
import { Nombre } from './barra.js';

const N = ['Ninguna', 'Una persona', 'Dos personas', 'Tres personas', 'Cuatro personas', 'Cinco personas', 'Seis personas', 'Siete personas', 'Ocho personas'];
/** Por cada manera de deshacer el empate: lo que se cuenta, cómo se escribe el número y cómo decírselo a quien pregunta. */
const COMO = {
  played: { regla: 'Entra quien ha jugado más rondas.', de: 'Rondas jugadas (descansar cuenta; faltar, no)', n: (x) => String(x), dile: (a) => `«Tenías los mismos puntos. ${a} ha jugado más rondas que tú».` },
  power: { regla: 'Entra quien ha jugado con rivales que llevan más puntos.', de: 'Los puntos de sus rivales, sumados', n: cuantos, dile: (a) => `«Tenías los mismos puntos. Los rivales de ${a} han ganado un poco más que los tuyos».` },
  among: { regla: 'Entra quien ganó en las partidas entre quienes empataban.', de: null, dile: (a) => `«Tenías los mismos puntos. ${a} ganó la partida entre quienes empatabais».` },
  ahead: { regla: 'Entra quien ha ido más rato por delante durante las rondas.', de: null, dile: (a) => `«Tenías los mismos puntos. ${a} ha ido más rato por delante».` },
  deep: { regla: 'Entra quien ha jugado con rivales más difíciles.', de: null, dile: (a) => `«Tenías los mismos puntos. Los rivales de ${a} lo han tenido más difícil que los tuyos».` },
  luck: { regla: 'Iban igual en todo, y lo hemos echado a suertes.', de: null, dile: () => '«Ibais igual en todo. Lo hemos echado a suertes, y esta vez no te ha tocado».' },
};

export function abrirPorque(env) {
  const { cut } = env.host ?? {}, { tour } = env, sitios = tour.cup?.semis ? 'cuatro' : 'dos';
  if (!cut) return null;
  const ultima = env.person(cut.last), fila = (p, n, entra) => h('li', { class: { 'es-si': entra } }, Cara(p), h('span', Nombre(p), h('small', entra ? 'Entra' : 'Se queda a las puertas')), n === null ? null : h('b', n));
  const grupos = [...new Set(cut.out.map((o) => o.why))].map((why) => ({ why, como: COMO[why] ?? COMO.luck, fuera: cut.out.filter((o) => o.why === why) }));
  const content = h('div', { style: COLORES }, !cut.out.length ? h('p', `No ha hecho falta desempatar: han entrado las ${sitios} personas con más puntos.`)
    : [h('p', `${N[cut.out.length + 1] ?? `${cut.out.length + 1} personas`} tenían `, h('b', 'los mismos puntos'), ` para el último sitio, y hay ${sitios} sitios.`),
      grupos.map(({ como, fuera }) => [h('p', como.regla), como.de ? h('h3', como.de) : null, h('ul', fila(ultima, como.de ? como.n(fuera[0].last) : null, true), fuera.map((o) => fila(env.person(o.id), como.de ? como.n(o.own) : null, false))),
        h('p.ta-porque__d', icon('info', { size: 26 }), h('span', h('b', 'Para contárselo: '), como.dile(ultima.name)))])]);
  const modal = openModal({ title: tour.cup?.semis ? '¿Por qué estas cuatro?' : '¿Por qué estas dos?', size: 'lg', class: 'ta-porque', content, actions: [Button({ label: 'Entendido', icon: 'check', size: 'lg', dataset: { act: 'entendido' }, onClick: () => modal.close() })] });
  env.encoge(document.getElementById('overlay-root') ?? document.body, 16);
  return modal;
}
