// TriviGalaxia — de dónde sale cada emote: su apartado en «Mis emotes», el icono de ese juego y a dónde lleva «Ir a jugar» (docs/EMOTES.md §6).
// Lo usan la mochila (coleccion/emotes.js) y la tienda. La frase de cómo se consigue la da shared/emotes.js; aquí no se repite.
import { control } from '/js/core/control.js';
import { BIRDS_NAME } from '/shared/birds/contrato.js';
import { TRIVIA_NAME } from '/shared/constants.js';
import { GRUPO } from '/shared/emotes.js';

const VOLVER = { volver: '/coleccion' };
const JUGAR = 'Ir a jugar';
/** Los apartados, en el orden en que se ven: primero lo que se gana jugando; lo de entrada, que ya lo tiene cualquiera, detrás. */
const APARTADOS = {
  [TRIVIA_NAME]: { icon: 'jugar', to: '/jugar' },
  Campaña: { icon: 'aventura', to: '/aventura' },
  Crucigramas: { icon: 'crucigrama', to: '/crucigramas/mapas' },
  'La Última Carta': { icon: 'juegos', to: '/clasicos' },
  Ajedrez: { icon: 'corona', to: '/ajedrez' },
  'El Gran Viaje': { icon: 'mapa', to: '/online/viaje' },
  'En línea': { icon: 'online', to: '/online' },
  'Cada día': { icon: 'calendario', to: '/recompensa-diaria', label: 'Ver el regalo del día' },
  [GRUPO.nivel]: { icon: 'estrella', to: '/niveles', label: 'Ver el Camino de niveles' },
  [GRUPO.tienda]: { icon: 'tienda', to: '/tienda', label: 'Verlo en la tienda' },
  [GRUPO.cofre]: { icon: 'regalo', to: '/cofres', label: 'Ver mis cofres' },
  [GRUPO.deberes]: { icon: 'clase', to: '/deberes', label: 'Ver mis deberes' },
  [GRUPO.clan]: { icon: 'amigos', to: '/amigos' },
  [GRUPO.entrada]: { icon: 'regalo', to: null },
};
/** Los de un logro no dicen su apartado: [apartado, a dónde, si no es a la entrada de ese juego]. */
const LOGROS = {
  'escalera-peldanos': [TRIVIA_NAME, '/jugar/ladder'], 'supervivencia-10': [TRIVIA_NAME, '/jugar/survival'], 'contrarreloj-10': [TRIVIA_NAME, '/jugar/timeattack'], 'repaso-limpio-10': [TRIVIA_NAME, '/repaso'],
  'primer-nivel': ['Campaña'], 'primer-jefe': ['Campaña'], 'estrellas-30': ['Campaña'],
  'cruci-primero': ['Crucigramas'], 'cruci-hechos': ['Crucigramas'], 'cruci-secretas': ['Crucigramas'], 'cruci-enviar': ['Crucigramas', '/crucigramas/envios'], 'cruci-duo': ['Crucigramas', '/crucigramas/online'],
  'clasicos-domar': ['La Última Carta'], 'ajedrez-primera': ['Ajedrez'], 'ajedrez-lecciones': ['Ajedrez', '/ajedrez/aprender'], 'ajedrez-partidas': ['Ajedrez'],
  'gran-viaje': ['El Gran Viaje'], 'primera-batalla': ['En línea'], 'torneo-duelos': ['En línea', '/torneo'], 'recompensas-7': ['Cada día'],
};

/** Con las cartas apagadas, el que también se gana en Multiplica Birds lleva allí (docs/BIRDS.md §6). */
const enBirds = (que) => que === 'clasicos-domar' && !['classics', 'cards'].every(control.modeOn) && control.modeOn('birds');

/** @returns {{ grupo: string, icon: string, ir: { label: string, to: string, query?: object }|null }} de un emote de shared/emotes.js */
export function origenDe({ id, obtain: [tipo, que] }) {
  const [grupo, propia] = tipo === 'logro' ? LOGROS[que] ?? [TRIVIA_NAME] : tipo === 'cuenta' ? ['La Última Carta'] : [GRUPO[tipo]];
  const { icon, to, label = JUGAR } = APARTADOS[grupo];
  if (enBirds(que)) return { grupo, icon, ir: { label: `Ir a ${BIRDS_NAME}`, to: '/birds' } };
  const query = tipo === 'nivel' ? { nivel: que, ...VOLVER } : tipo === 'tienda' ? { seccion: 'emotes', articulo: id } : undefined;
  return { grupo, icon, ir: to && { label, to: propia ?? to, query } };
}
/** Los apartados con algo dentro, en su orden: [{ grupo, icon, emotes }]. @param {object[]} emotes de shared/emotes.js */
export function porApartados(emotes) {
  return Object.entries(APARTADOS).map(([grupo, { icon }]) => ({ grupo, icon, emotes: emotes.filter((emote) => origenDe(emote).grupo === grupo) })).filter((one) => one.emotes.length);
}
