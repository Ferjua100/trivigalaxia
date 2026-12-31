// Clásicos · AJEDREZ · TORNEO · LA PIZARRA: EL CUADRO, en grande (docs/TORNEO-AJEDREZ.md §4.6, §4.7, §6 `cup` y §13).
//
//   Anuncio      «¡Las semifinales!»: la clase entera, abajo; cuatro caras vuelan a su casilla, de una en una (unos 6,5 s: mientras, los portátiles
//                solo dicen «¡Mira la pizarra!»). El resto sigue ahí: también juega. Si hubo empate por entrar, se dice en general y sin nombrar a nadie
//   GranFinal    «¡La Gran Final!», con las dos personas; con 7 o menos, el cuadro es solo esa partida
//   Finalistas   acabadas las semifinales: cada cara sigue su línea hasta la final
//   CuadroDia    al cerrar el día, o al abrirlo con algo a medias: el cuadro como está, y cuándo sigue
//   Pasa         acaba una semifinal y la otra sigue: 5 segundos a pantalla completa (lo pone semis-pizarra.js). A quien no pasa no se le nombra
//   CuadroCopa   el cuadro completo, y la Copa ya tiene nombre (lo pone ceremonia.js)
// El dibujo no pinta la cortita ni la partida guardada: eso lo dice el pie. Ni el orden de las cuatro ni sus puntos viajan en `cup`.
import { h } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { Cara, confeti } from '/js/ui/torneo/piezas.js';
import { COLORES, Cuadro, anima, corona, cuadroDe, pasa } from '/js/ui/torneo-ajedrez/piezas.js';
import { Mayus, calendario, elDia, juntos } from './barra.js';

const POR_QUE = {
  played: 'Ha pasado quien ha jugado más rondas.', power: 'Han contado los puntos de los rivales.', deep: 'Han contado los puntos de los rivales.',
  among: 'Han contado las partidas entre quienes empataban.', ahead: 'Ha contado quien ha ido más rato por delante.', luck: 'Lo hemos echado a suertes.',
};
const cal = (env) => calendario(env.tour, env.now());
const cuando = (env) => { const c = cal(env); return c.final ? Mayus(elDia(c.final, c)) : ''; };
const dos = (env, ids) => juntos(ids.filter((id) => id !== null && id !== undefined).map((id) => env.person(id).name));
/** El cuadro de ahora mismo, listo para pintar. */
export const elCuadro = (env, mas = {}) => Cuadro({ ...cuadroDe(env.tour, env.people), cuando: cuando(env), ...mas });
/** Lo que el dibujo no dice: una cortita, una partida guardada. */
export function avisos(env) {
  const { cup } = env.tour, c = cal(env), out = [];
  if (!cup) return out;
  for (const [g, que] of [...(cup.semis ?? []).map((x) => [x, 'semifinal']), [cup.final, 'final']]) {
    const quienes = dos(env, g.ids);
    if (g.state === 'tie') out.push(`¡Empate! ${quienes} juegan otra partida cortita.`);
    else if (g.state === 'playing' && g.leg === 2) out.push(`${quienes} van por la partida cortita.`);
    else if (g.state === 'saved') out.push(`La ${que} de ${quienes} se queda guardada${c.luego ? `: sigue ${elDia(c.luego, c)}` : ''}.`);
  }
  return out;
}
const Pie = (...kids) => h('p.ta-cuadros__pie', kids);
function marco(env, { cls = '', fiesta = false }, pinta) {
  const el = h(`section.tor-piz.ta-cuadros${cls}`, { style: COLORES });
  const update = () => { const { titulo, cuadro, pie = null, extra = null } = pinta(); el.replaceChildren(...[fiesta ? confeti({ n: 90, seed: 'cuadro' }) : null, h('header', h('h1', { tabindex: '-1' }, titulo)), cuadro, extra, pie].filter(Boolean)); env.encoge(el); return cuadro; };
  return { el, update, lee: () => `${el.querySelector('h1')?.textContent ?? ''} ${el.querySelector('.ta-cuadro')?.getAttribute('aria-label') ?? ''}` };
}

export function Anuncio(env) {
  let volado = false;
  const m = marco(env, { cls: '.es-anuncio' }, () => {
    const { tour } = env, dentro = (tour.cup.semis ?? []).flatMap((g) => g.ids), clase = h('ul.ta-clase', { class: { 'tap-muchos': env.people.length > 19 }, aria: { hidden: 'true' } }, env.people.map((p) => h('li', { dataset: { p: p.id }, class: { 'es-fuera': dentro.includes(p.id) } }, Cara(p))));
    const notas = avisos(env);
    return { titulo: '¡Las semifinales!', cuadro: elCuadro(env), extra: clase, pie: notas.length ? Pie(notas.join(' ')) : tour.cup.why ? Pie(h('b', 'Había empate a puntos.'), ` ${POR_QUE[tour.cup.why]}`) : Pie(h('b', 'Las cuatro personas con más puntos.'), ' Quien gane su semifinal juega la Gran Final.') };
  });
  const cuadro = m.update();
  return { ...m, update() { m.update(); }, shown() { if (volado || !env.envivo) return; volado = true; anima(cuadro, { desde: (id) => m.el.querySelector(`.ta-clase [data-p="${id}"] .tor-cara`) }); env.suena('reveal'); } };
}

export function GranFinal(env) {
  const m = marco(env, {}, () => {
    const { tour } = env, solo = !tour.cup.semis, c = cal(env), hoy = !c.final || c.final === c.hoy, notas = avisos(env);
    return { titulo: '¡La Gran Final!', cuadro: elCuadro(env),
      pie: notas.length ? Pie(notas.join(' ')) : solo ? Pie(h('b', 'Las dos personas con más puntos,'), ' por la Copa.', tour.cup.why ? ` Había empate: ${POR_QUE[tour.cup.why].toLowerCase()}` : '')
        : Pie(icon('calendario', { size: null }), h('span', h('b', hoy ? 'Ahora' : Mayus(elDia(c.final, c))), ' juegan por la Copa. Y a la vez, las últimas partidas.')) };
  });
  const cuadro = m.update();
  return { ...m, shown() { if (env.envivo) pasa(cuadro); } };
}

export function Finalistas(env) {
  const m = marco(env, {}, () => {
    const { tour } = env, ids = tour.cup.final.ids.filter((id) => id !== null && id !== undefined), c = cal(env), hoy = !c.final || c.final === c.hoy;
    return { titulo: ids.length === 2 ? `¡${dos(env, ids)}, a la Gran Final!` : '¡Ya hay finalistas!', cuadro: elCuadro(env), pie: Pie(icon('calendario', { size: null }), h('span', h('b', hoy ? 'Enseguida' : Mayus(elDia(c.final, c))), ' juegan por la Copa. Y a la vez, las últimas partidas.')) };
  });
  const cuadro = m.update();
  return { ...m, shown() { if (env.envivo) pasa(cuadro); } };
}

export function CuadroDia(env) {
  const m = marco(env, {}, () => {
    const { tour } = env, { cup } = tour, c = cal(env), notas = avisos(env), semis = cup.semis ?? [], guardada = semis.some((g) => g.state === 'saved'), sinJugar = semis.length && semis.every((g) => g.state === 'wait');
    const titulo = tour.phase === 'resume' ? 'Primero, las partidas a medias' : guardada ? `¡La semifinal sigue ${c.luego ? elDia(c.luego, c) : 'otro día'}!` : sinJugar ? `Las semifinales: ${c.luego ? elDia(c.luego, c) : 'otro día'}` : `La Gran Final: ${c.final ? elDia(c.final, c) : c.luego ? elDia(c.luego, c) : 'otro día'}`;
    return { titulo, cuadro: elCuadro(env), pie: Pie(notas.length ? notas.join(' ') : sinJugar ? 'Y luego, ¡la Gran Final!' : 'Ese día, a la vez, las últimas partidas.', guardada && tour.phase !== 'resume' ? ' Hoy se acaba la clase, no la partida.' : '') };
  });
  m.update();
  return m;
}

/** Cinco segundos, encima de las semifinales en directo. @param {{ text: string, id: number }} momento */
export function Pasa(env, momento) {
  const m = marco(env, { cls: '.tap-encima' }, () => {
    const sigue = (env.tour.cup.semis ?? []).find((g) => g.state !== 'done' && g.state !== 'saved');
    return { titulo: momento.text, cuadro: elCuadro(env), pie: sigue ? Pie(h('b', dos(env, sigue.ids)), ' siguen jugando. ¿Quién será la otra persona?') : null };
  });
  const cuadro = m.update();
  m.el.setAttribute('role', 'status');
  return { ...m, shown() { pasa(cuadro); } };
}

export function CuadroCopa(env) {
  const m = marco(env, { cls: '.es-copa-ya', fiesta: true }, () => ({ titulo: `¡La Copa es para ${env.person(env.tour.champion).name}!`, cuadro: elCuadro(env) }));
  const cuadro = m.update();
  return { ...m, shown() { corona(cuadro); } };
}
