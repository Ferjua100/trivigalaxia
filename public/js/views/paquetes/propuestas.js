// TriviGalaxia — lo que el editor escribe solo en una pregunta de tocar el mapa, poner el reloj o pagar: el enunciado y la explicación, a partir de lo que
// se ha elegido. Se proponen; quien escribe los cambia cuando quiera (paquetes/formulario.js). Sin pantallas.
//
//   propose(borrador)      → { q, x }       '' en lo que todavía no se puede decir
//   tidyDraft(borrador)    → { value, errors } de shared/teacher-formats.js para el reloj y el dinero   ·   rightTimes(borrador)

import { FORMAT_LIMITS } from '/shared/formats.js';
import { bestPayment, clockDigits, durationText, goodPayment, isDigital, isNote, longPlace, moneyText, parsePurse, parseTime, piecesText, shortPlace, timeText, timeWords } from '/shared/hands.js';
import { placeOf } from '/shared/maps.js';
import { tidyHands } from '/shared/teacher-formats.js';
import { toPayload } from './borrador.js';

const capital = (text) => (text ? text[0].toUpperCase() + text.slice(1) : '');
/** Punto final, sin repetirlo detrás de «cént.». */
export const stop = (text) => (text.endsWith('.') ? text : `${text}.`);
export const tidyDraft = (d) => tidyHands(toPayload(d));

/* ---------- tocar ---------- */
/** De estos, decir «está al norte» no explica nada: van de lado a lado, o su sitio es justo lo que se pregunta. */
const NO_PLACE = new Set(['río', 'línea', 'calle', 'cruce', 'punto', 'rumbo', 'casilla']);
const isMany = (name) => /^(los|las) /.test(name);
function proposeTap(d) {
  if (!d.za.length) return { q: '', x: '' };
  const names = d.za.map((zone) => zone.name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} o ${names.at(-1)}` : names[0];
  const q = list && `Toca ${list}.`.length <= FORMAT_LIMITS.q.tap ? `Toca ${list}.` : '';
  const [zone] = d.za, known = d.za.length === 1 && d.view && zone.x !== undefined && d.mapWhat && !NO_PLACE.has(d.mapWhat);
  return { q, x: known ? `${capital(zone.name)} ${isMany(zone.name) ? 'están' : 'está'} ${placeOf(d.view, zone.x, zone.y)}${!d.view.compass ? '' : d.mapFamily === 'planos' ? ' del plano' : ' del mapa'}.` : '' };
}

/* ---------- reloj ---------- */
export const rightTimes = (value) => value.a.map((text) => parseTime(text, value.face));
function whereHands(n) {
  const minute = n % 60, long = `La larga va ${longPlace(n)}`;
  return minute === 0 ? `${long} y la corta, ${shortPlace(n)}.` : `${long}: son ${minute} ${minute === 1 ? 'minuto' : 'minutos'}. La corta va ${shortPlace(n)}.`;
}
function proposeClock(d) {
  const { value } = tidyDraft(d);
  if (!value) return { q: '', x: '' };
  const digital = isDigital(value.face), [right] = rightTimes(value);
  if (value.base) {
    const start = parseTime(value.base, 'digital24') % (value.face === 'digital24' ? 1440 : 720), say = (n) => (digital ? timeText(n, value.face) : timeWords(n)), long = durationText(value.shift);
    const is = /^la /.test(say(start)) ? 'Es' : 'Son';
    return {
      q: value.shift > 0 ? `${is} ${say(start)}. Pon la hora que será dentro de ${long}.` : `${is} ${say(start)}. Pon la hora que era hace ${long}.`,
      x: `${long} ${value.shift > 0 ? 'después' : 'antes'} de ${say(start)} ${/^la /.test(say(right)) ? 'es' : 'son'} ${say(right)}.`.replace(/^./, (c) => c.toUpperCase()),
    };
  }
  if (value.a.length > 1) return { q: '', x: '' };       // «pon una hora que…»: eso solo lo sabe quien pregunta
  const [hour, minute] = clockDigits(right, value.face);
  return { q: `Pon el reloj a ${timeWords(right)}${value.face === 'digital24' ? ` ${partOfDay(right)}` : ''}.`, x: digital ? `Delante de los dos puntos va la hora, ${hour}, y detrás, los minutos, ${minute}.` : whereHands(right) };
}
/** En uno de 24 horas hace falta decir en qué parte del día es. */
const partOfDay = (n) => (n < 360 ? 'de la madrugada' : n < 720 ? 'de la mañana' : n < 780 ? 'del mediodía' : n < 1260 ? 'de la tarde' : 'de la noche');

/* ---------- pagar ---------- */
const noun = (list) => (list.some(isNote) ? (list.every(isNote) ? 'los menos billetes posibles' : 'las menos monedas y billetes posibles') : 'las menos monedas posibles');
function proposePay(d) {
  const { value } = tidyDraft(d);
  if (!value) return { q: '', x: '' };
  const way = goodPayment(value), purse = parsePurse(value.purse), example = way.length > 1 ? piecesText(way) : '';
  if (value.cost) return { q: `Cuesta ${moneyText(value.cost)} y te dan ${moneyText(value.paid)}. Dale el cambio.`, x: `De ${moneyText(value.cost)} a ${moneyText(value.paid)} van ${moneyText(value.a)}.` };
  if (value.fewest) return { q: `Paga ${moneyText(value.a)} con ${noun(purse.map(([piece]) => piece))}.`, x: stop(`Empieza por la que más vale sin pasarte: ${piecesText(bestPayment(value.a, purse))}`) };
  const kind = purse.every(([piece]) => isNote(piece)) ? ['billete', 'billetes'] : purse.some(([piece]) => isNote(piece)) ? ['pieza', 'piezas'] : ['moneda', 'monedas'];
  const how = value.pieces ? ` con ${value.pieces} ${kind[value.pieces === 1 ? 0 : 1]}${value.same ? ' iguales' : ''}` : value.same ? ` con ${kind[1]} iguales` : '';
  return { q: how ? `Paga ${moneyText(value.a)}${how}.` : `Cuesta ${moneyText(value.a)}. Paga justo.`, x: example ? stop(`Por ejemplo, así: ${example}`) : '' };
}

const MAKERS = { tap: proposeTap, clock: proposeClock, pay: proposePay };
export const propose = (d) => MAKERS[d.t]?.(d) ?? { q: '', x: '' };
