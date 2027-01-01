// Multiplica Birds · SUS COFRES: la tabla de premios que Birds pone encima de shared/cofres-de-juego.js (docs/COFRES-DE-JUEGO.md).
// Un Cofre de adornos trae trozos; el Gran cofre, además, un adorno nuevo seguro. Nunca dan monedas ni gemas, no se compran y no salen repetidos.
//
// Armario de una persona, tal como entra y sale: { tengo: ids de adorno, mundos: números de mundo completados, busca: id | null, trozos, ayudas: { pista, pajaro, escudo }, pajaros?: ids de los que tiene }
import { COFRES, GRAN, NORMAL, apuntarPartida, faltanParaGran, queNuevo, sortearNuevo, unoDe } from '../cofres-de-juego.js';
import { ADORNOS, adornoPorId } from './adornos.js';
import { AYUDAS, PRECIOS, TOPES_AYUDA, TOPES_DIA, TROZOS } from './economia.js';
import { DESAFIOS, GUARIDAS, LEGENDARIOS, LLAVES, mundoPorId, nivelPorId } from './niveles.js';

export const NOMBRES = Object.freeze({ [NORMAL]: 'Cofre de adornos', [GRAN]: 'Gran cofre de adornos' });
export const TROZOS_COFRE = 4, LLAVES_COFRE = 3;
export const ARMARIO = Object.freeze({ tengo: [], mundos: [], busca: null, trozos: 0, ayudas: Object.freeze({ pista: 0, pajaro: 0, escudo: 0 }) });
/** Premios del álbum que dan un Cofre de adornos. Los otros 18 que quedan dan su adorno. */
export const ALBUM_CON_COFRE = Object.freeze(['alb_birds_4', 'alb_birds_8', 'alb_bestiary_all', 'alb_math_1', 'alb_math_4', 'alb_math_8', 'alb_math_all', 'alb_total_25', 'alb_total_50', 'alb_total_75', 'alb_total_100']);
export const PISOS_CON_COFRE = Object.freeze([10, 20, 30, 40, 50]), OLEADAS_CON_COFRE = Object.freeze([10, 20, 30]), SELLO_CON_COFRE = 6;

// ---------- Candados ----------
/**
 * Los candados de una partida ya pagada. `pago`: lo que ha devuelto pagar(). Torre, Supervivencia y Entrenamiento no abren ninguno.
 * `acabada`: ha terminado, gane o pierda, sin salirse. Sin nada nuevo (repitiendo o perdiendo), tres cofres al día como mucho: después no cuentan ni las multiplicaciones.
 * @returns {{ estado, abiertos, cofre, hoy, parado: null | 'hoy' | 'todo' }} `hoy`: el mismo contador que lleva pagar(), con el cofre sumado
 */
export function candadosDe(estado, { tipo, acabada, bien = 0 }, pago, armario = ARMARIO) {
  const quieto = (parado) => ({ estado, abiertos: [], cofre: null, hoy: pago.hoy, parado });
  if (tipo !== 'nivel' && tipo !== 'reto') return quieto(null);
  if (loTieneTodo(armario)) return quieto('todo');
  if (!pago.algoNuevo && pago.hoy.cofresRepitiendo >= TOPES_DIA.cofresRepitiendo) return quieto('hoy');
  if (acabada !== true) return quieto(null);
  const r = apuntarPartida(estado, { acabar: true, ganar: pago.algoNuevo, bien }, { sigueContando: true });
  return { ...r, hoy: r.cofre && !pago.algoNuevo ? { ...pago.hoy, cofresRepitiendo: pago.hoy.cofresRepitiendo + 1 } : pago.hoy, parado: null };
}

// ---------- Cofres por otra cosa ----------
const uno = (lista, id) => lista.some((x) => x.id === id), numero = (t) => (/^[1-9]\d?$/.test(t) ? Number(t) : null);
const MOTIVOS = {
  mundo: (x) => { const m = mundoPorId(numero(x)); return m && { clase: GRAN, mundo: m.id, ...(m.adorno && { seguro: m.adorno }) }; },
  oro: (x) => { const d = DESAFIOS.find((y) => y.id === x); return d && { clase: GRAN, ...(d.adorno && { seguro: d.adorno }) }; },
  legendario: (x) => uno(LEGENDARIOS, x) && { clase: GRAN },
  guarida: (x) => uno(GUARIDAS, x) && { clase: GRAN },
  secreto: (x) => nivelPorId(x)?.granCofre && { clase: GRAN },
  llaves: (x) => numero(x) !== null && numero(x) * LLAVES_COFRE <= LLAVES && { clase: GRAN },
  sello: (x) => numero(x) === SELLO_CON_COFRE && { clase: GRAN },
  torre: (x) => PISOS_CON_COFRE.includes(numero(x)) && { clase: GRAN },
  oleada: (x) => OLEADAS_CON_COFRE.includes(numero(x)) && { clase: GRAN },
  album: (x) => ALBUM_CON_COFRE.includes(x) && { clase: NORMAL },
};
/**
 * El cofre que da un motivo, o null si ese motivo no existe. Cada motivo, una sola vez en la vida de la cuenta, y no mueve el «uno de cada tres».
 * 'bienvenida' · 'multiverso' (completar los mundos 9 a 12) · 'mundo:3' · 'oro:c-tab-6' · 'legendario:two_shots' · 'guarida:kraken' · 'secreto:2-S3' · 'llaves:1' (el primero de 3 llaves) · 'sello:6' · 'torre:10' · 'oleada:10' · 'album:alb_birds_4'
 */
export function cofrePorMotivo(motivo) {
  if (motivo === 'bienvenida' || motivo === 'multiverso') return { clase: GRAN };
  const [que, cual, ...resto] = String(motivo).split(':');
  return (!resto.length && cual && Object.hasOwn(MOTIVOS, que) && MOTIVOS[que](cual)) || null;
}

// ---------- Qué hay dentro ----------
const libres = ADORNOS.filter((x) => !x.camino);
/** Los que le faltan y ya pueden salir, comprarse o buscarse: ni los de ganar jugando ni los que esperan a su mundo. */
export const adornosLibres = ({ tengo, mundos }) => { const ya = new Set(tengo), abiertos = new Set(mundos); return libres.filter((x) => !ya.has(x.id) && (!x.espera || abiertos.has(x.espera))); };
const ayudasQueCaben = (ayudas) => Object.keys(AYUDAS).filter((a) => (ayudas?.[a] ?? 0) < TOPES_AYUDA.guardadas);
/** Ni adornos por salir (tampoco esperando a su mundo) ni sitio para ayudas: un cofre saldría vacío, así que no se da. */
export const loTieneTodo = ({ tengo, ayudas }) => { const ya = new Set(tengo); return libres.every((x) => ya.has(x.id)) && !ayudasQueCaben(ayudas).length; };
/** De esa lista, los que ya se puede poner: un aspecto es de un solo pájaro. Los de pájaros que aún no tiene salen cuando no queda otra cosa. Sin `pajaros`, todos. */
function paraPoner(lista, pajaros) {
  const suyos = pajaros ? lista.filter((x) => !x.pajaro || pajaros.includes(x.pajaro)) : lista;
  return suyos.length ? suyos : lista;
}
/** Lo que se le pasa al sorteo común. Desde el mundo 7, su cofre da un épico o un legendario mientras quede alguno. */
function opciones(armario, { mundo = 0, seguro = null }) {
  const quedan = adornosLibres(armario), ese = quedan.find((x) => x.id === seguro), faltan = ese ? [ese, ...quedan] : paraPoner(quedan, armario.pajaros);
  return { faltan: faltan.map((x) => x.id), antes: mundo >= 7 ? faltan.filter((x) => x.rareza === 'epic' || x.rareza === 'legendary').map((x) => x.id) : [], seguro };
}
/** Lo que puede traer ESE cofre: { probabilidad, entre }. Es la misma tabla del sorteo. */
export const quePuedeSalir = (armario, cofre) => queNuevo(cofre.clase, opciones(armario, cofre));

/** Si ya tiene los trozos del que busca, es suyo. Los que sobran se quedan, y elige otro. */
function juntar(armario) {
  const x = armario.busca && adornoPorId(armario.busca);
  if (!x || armario.trozos < TROZOS[x.rareza]) return { armario, junto: null };
  return { armario: { ...armario, tengo: [...armario.tengo, x.id], trozos: armario.trozos - TROZOS[x.rareza], busca: null }, junto: x.id };
}
/**
 * Abre un cofre. `cofre`: { clase, mundo?, seguro? }, de cofrePorMotivo() o { clase } si es de candados.
 * @returns {null | { armario, sale: { adorno, trozos, junto, ayuda } }} `sale` se guarda con el cofre: si se vuelve a pedir, se enseña lo guardado y no se sortea otra vez.
 *   `adorno`: el nuevo · `junto`: el que buscaba, completado con los trozos · `ayuda`: solo si no quedaba ningún adorno por salir · null si lo tiene todo
 */
export function abrirCofre(antes, cofre, rnd) {
  let armario = { ...ARMARIO, ...antes, ayudas: { ...ARMARIO.ayudas, ...antes.ayudas } };
  if (loTieneTodo(armario)) return null;
  const habia = adornosLibres(armario).length > 0, adorno = sortearNuevo(cofre.clase, opciones(armario, cofre), rnd);
  if (adorno) armario = { ...armario, tengo: [...armario.tengo, adorno] };
  let ayuda = null;
  if (!habia) { ayuda = unoDe(ayudasQueCaben(armario.ayudas), rnd); if (ayuda) armario.ayudas = { ...armario.ayudas, [ayuda]: armario.ayudas[ayuda] + 1 }; }
  // Si no había elegido, o el que buscaba acaba de salir, se elige solo; pero no se gastan trozos en él hasta el cofre siguiente: puede querer otro.
  const quedan = adornosLibres(armario), elegido = quedan.some((x) => x.id === armario.busca);
  armario = { ...armario, trozos: armario.trozos + TROZOS_COFRE, busca: elegido ? armario.busca : unoDe(paraPoner(quedan, armario.pajaros).map((x) => x.id), rnd) };
  const r = elegido ? juntar(armario) : { armario, junto: null };
  return { armario: r.armario, sale: { adorno, trozos: TROZOS_COFRE, junto: r.junto, ayuda } };
}

/** Por qué no puede comprarlo ni buscarlo, o null. */
export function pegaAdorno(id, { tengo, mundos }) {
  const x = adornoPorId(id);
  if (!x) return 'no-existe';
  if (tengo.includes(id)) return 'ya-lo-tiene';
  if (x.camino) return 'solo-jugando';
  return x.espera && !mundos.includes(x.espera) ? 'espera-a-su-mundo' : null;
}
export const precioDe = (id) => { const x = adornoPorId(id); return x && !x.camino ? PRECIOS[x.rareza] : null; };
/** Elige el adorno que busca, sin perder trozos. Si ya los tenía todos, `junto` es ese adorno y es suyo. null si no puede elegirlo. */
export const buscar = (armario, id) => (pegaAdorno(id, armario) ? null : juntar({ ...armario, busca: id }));
/** El adorno pasa a ser suyo: comprado o ganado jugando. Si era el que buscaba, los trozos se guardan y queda sin elegir. */
export const darAdorno = (armario, id) => (armario.tengo.includes(id) ? armario : { ...armario, tengo: [...armario.tengo, id], busca: armario.busca === id ? null : armario.busca });

// ---------- Cómo se ve ----------
/** Con qué dibujo de los que trae el juego se pinta. `mundo`: el que está jugando o el que ha completado. */
export function dibujoDe({ clase, mundo }, jugando = 1) {
  if (clase === GRAN) return mundo ? 'legendario' : 'epico';
  return jugando >= 9 ? 'oro' : jugando >= 5 ? 'plata' : 'madera';
}
/** «¿Qué puede salir?», con la tabla del sorteo. `estado`: el de los candados, para decir cuándo toca el Gran cofre. */
export function frase(armario, cofre, estado = null) {
  const { probabilidad, entre } = quePuedeSalir(armario, cofre), trozos = `${TROZOS_COFRE} trozos`, falta = faltanParaGran(estado), cabe = ayudasQueCaben(armario.ayudas).length > 0;
  const toca = cofre.clase === GRAN && estado ? (falta === 1 ? ' Te toca en el próximo cofre.' : ` Te toca dentro de ${falta} cofres.`) : '';
  if (!entre.length) return `${NOMBRES[cofre.clase]}. ${cabe ? `Una ayuda y ${trozos}` : `${trozos}`}: ahora no te queda ningún adorno por salir.${toca}`;
  if (probabilidad < 1) return `${NOMBRES[cofre.clase]}. ${trozos} para el adorno que buscas. Uno de cada ${COFRES.sueltoCada} trae además un adorno nuevo.`;
  if (entre.length === 1) return `${NOMBRES[cofre.clase]}. ${adornoPorId(entre[0]).nombre} y ${trozos}.${toca}`;
  const buenos = entre.every((id) => ['epic', 'legendary'].includes(adornoPorId(id).rareza));
  return `${NOMBRES[cofre.clase]}. Un adorno nuevo seguro${buenos ? ', épico o legendario,' : ''} y ${trozos}.${toca}`;
}
