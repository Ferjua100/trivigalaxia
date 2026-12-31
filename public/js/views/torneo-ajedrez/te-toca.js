// Clásicos · AJEDREZ · TORNEO · QUIEN JUEGA · «¡TE TOCA CON…!» (docs/TORNEO-AJEDREZ.md §6.1): con quién, con qué color y lo único que hay que saber. La partida se abre sola.
// Vale antes de cada ronda, de las semifinales y de la final (`pairs`), y para decirle a quien entra en el cuadro que entra (`cup`): «¡Estás en semifinales!», «¡Juegas la Gran Final!».
//   TeToca(env, s) → { el }      · MiraPizarra(env, s): mientras vuelan las caras en la pizarra (`tour.reveal`), los portátiles esperan
import { h } from '/js/core/dom.js';
import { COLORES, Cara, Nombre, copaAjedrez, diaFinal, icon, minutosDe, rayos } from './sala.js';
import { chapa, rey } from '/js/ui/torneo-ajedrez/piezas.js';

const MANDA = { w: 'Blancas: empiezas tú', b: 'Negras: juegas después' };
/** Dos personas frente a frente. `color`: el suyo; sin él (aún no se sabe), no se dice. `cuenta`: los segundos que faltan, en medio. */
function VS(env, s, { rival, color, titulo, chapaDe, regla, final = false, icono = null }) {
  const yo = env.quien(s.you.id), otro = color === 'w' ? 'b' : 'w', n = h('span'), medio = h('div.tor-vs__v', n);
  const lado = (p, c, mio) => h(`div.tor-vs__lado.tor-vs__lado--${mio ? 'a' : 'b'}`, { class: c ? `es-${c}` : null }, h('div.tor-vs__fondo'), h('div.tor-vs__quien',
    h('div.tor-vs__caras', Cara(p, { animated: true }), c ? h('span.ta-vs__rey', rey(c)) : null),
    h('div.tor-vs__txt', mio ? h('span.tor-vs__tu', 'Tú') : null, Nombre(p), c ? h('span', mio ? MANDA[c] : c === 'w' ? 'Blancas: empieza' : 'Negras') : null)));
  const pinta = () => { const { tour } = env.ct.state ?? s, left = tour.phaseEndsAt && !tour.paused ? Math.ceil(env.ct.left(tour.phaseEndsAt) / 1000) : null; medio.hidden = left === null; n.textContent = left === null ? '' : String(left); medio.setAttribute('aria-label', left === null ? '' : `Empieza en ${left}`); };
  pinta(); env.cada(500, pinta);
  return { el: h('section.tor-vs.ta-vs', { class: { 'es-final': final }, style: COLORES }, lado(yo, color, true), lado(rival, color ? otro : null, false),
    final ? h('div.ta-vs__copa', rayos('#FFD34D'), copaAjedrez({ animated: true })) : medio,
    h('div.ta-vs__arriba', h('h1', { tabindex: '-1' }, titulo), chapaDe), h('div.tor-vs__abajo', h('div.tor-regla', icono ?? icon(final ? 'recargar' : 'reloj', { size: null }), h('div', h('b', regla[0]), h('span', regla[1]))))) };
}
const ronda = (t, mesa) => h('span.tor-vs__ronda', h('b', t), mesa ? ` · Tablero ${mesa}` : null);
const mesaDe = (tour, id) => tour.tables.find((x) => x.white === id || x.black === id)?.n ?? null;
const por = (min) => `${min} ${min === 1 ? 'minuto' : 'minutos'} por persona`;

/** `pairs`: con quién le toca. Quien descansa no llega aquí (views/torneo-ajedrez.js lo manda a su pantalla). */
export function TeToca(env, s, { llega = false } = {}) {
  const { tour, you } = s, rival = env.quien(you.rival), mesa = mesaDe(tour, you.id), min = minutosDe(tour, you), reloj = [por(min), 'Si tu reloj llega a 0, gana la otra persona.'];
  if (tour.stage === 'semis' && you.cup === 'semis') return VS(env, s, { rival, color: you.colour, titulo: ['¡Te toca con ', h('em', rival.name), '!'], chapaDe: ronda('Semifinal', mesa), regla: ['Si ganas, juegas la Gran Final', `${por(min)}. Si hay empate, otra partida cortita.`], icono: icon('corona', { size: null }), final: true });
  if (tour.stage === 'final' && you.cup === 'final') return VS(env, s, { rival, color: you.colour, titulo: '¡Juegas la Gran Final!', chapaDe: chapa('Por la Copa de Ajedrez'), regla: [por(min), 'Si hay empate, otra partida cortita.'], final: true });
  if (tour.stage === 'final') return VS(env, s, { rival, color: you.colour, titulo: ['Tu última partida: con ', h('em', rival.name)], chapaDe: ronda('Última partida', mesa), regla: [por(min), 'Luego, ¡a ver la final!'] });
  const cual = tour.stage === 'rounds' ? `Ronda ${tour.round}${tour.rounds ? ` de ${tour.rounds}` : ''}` : 'Otra partida';
  if (llega) return VS(env, s, { rival, color: you.colour, titulo: ['¡Ha llegado ', h('em', rival.name), '! Te toca'], chapaDe: ronda(cual, mesa), regla: [por(min), 'Ya no descansas: el punto, si ganas. La partida se abre sola.'] });
  return VS(env, s, { rival, color: you.colour, titulo: ['¡Te toca con ', h('em', rival.name), '!'], chapaDe: ronda(cual, mesa), regla: reloj });
}
/** `cup`, y está en el cuadro: con quién juega su semifinal, o la Gran Final, y cuándo. Los colores aún no se saben: se dicen al tocar (`pairs`). */
export function Entras(env, s) {
  const { tour, you } = s, juego = you.cup === 'final' ? tour.cup.final : tour.cup.semis.find((g) => g.ids.includes(you.id)), rival = env.quien(juego.ids.find((id) => id !== you.id) ?? null), dia = diaFinal(tour);
  if (you.cup === 'final') return VS(env, s, { rival, color: null, titulo: '¡Juegas la Gran Final!', chapaDe: chapa(dia ? `Es ${dia}` : 'Por la Copa de Ajedrez'), regla: [por(tour.cup.minutes), 'Si hay empate, otra partida cortita.'], final: true });
  return VS(env, s, { rival, color: null, titulo: '¡Estás en semifinales!', chapaDe: ronda('Semifinal', juego.n), regla: ['Si ganas, juegas la Gran Final', 'Si hay empate, otra partida cortita.'], icono: icon('corona', { size: null }), final: true });
}
/** Mientras las caras vuelan en la pizarra: la sorpresa es de toda la clase a la vez (§6). El servidor aún no ha mandado el cuadro. */
export function MiraPizarra(env, s) {
  const final = s.tour.stage === 'final' || s.tour.semis === false, texto = s.tour.phase === 'ceremony' ? 'Así ha acabado la Gran Final. Y ahora… ¡la Copa!' : final ? '¿Quiénes juegan la Gran Final?' : '¿Quiénes juegan las semifinales?';
  return { el: h('section.ta-sala.ta-atento', { style: COLORES }, rayos('#FFD34D'), h('span.ta-atento__copa', copaAjedrez({ animated: true })), h('h1', { tabindex: '-1' }, '¡Mira la pizarra!'), h('p', texto)) };
}
