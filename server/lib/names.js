// Apodos y nombres de invitado: lo que un desconocido puede hacer llegar a la pantalla de un niño sin ser su amigo («… quiere ser tu
// amigo»). Además de las palabrotas (lib/profanity.js), no valen como mensaje: ni amenazas, ni citas, ni fotos, ni teléfonos.
// Solo se mira al crear uno: las cuentas que ya existen no cambian.
import { checkMessage } from './messageFilter.js';
import { nameHasProfanity } from './profanity.js';

const NOT_A_NAME = new Set(['rude', 'hurtful', 'threat', 'unsafe', 'personal', 'help']);
/** Seis cifras o más, aunque lleven guiones: un teléfono. Un año o un dorsal caben de sobra. */
const PHONE = /\d(?:[_ ]?\d){5,}/g;
// Lo que no puede ser un teléfono, que empieza por 6, 7, 8 o 9: una fecha (120315, 10102015, 20151010), dos años (20152016) o un número redondo (100000).
const DAY = '(?:0[1-9]|[12]\\d|3[01])', MONTH = '(?:0[1-9]|1[0-2])', YEAR = '(?:19|20)\\d\\d';
const NOT_A_PHONE = new RegExp(`^(?:${DAY}${MONTH}(?:\\d\\d|${YEAR})|${YEAR}${MONTH}${DAY}|${YEAR}${YEAR}|\\d0{5,})$`);
const hasPhone = (name) => (name.match(PHONE) ?? []).some((digits) => !NOT_A_PHONE.test(digits.replace(/\D/g, '')));
/** Las palabras de un apodo: «VenSolaAlParque7» → «Ven Sola Al Parque». */
const wordsOf = (name) => name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2').replace(/[^\p{L}]+/gu, ' ').trim();
/** Dichos a otra persona serían un insulto; como apodo son un apellido o un animal. */
const HARMLESS = /^(?:cabez[oó]n|zorrito)$/i;
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };

/** ¿Hay que rechazar este apodo o nombre? @param {string} name */
export function isBadName(name) {
  if (nameHasProfanity(name) || hasPhone(name)) return true;
  return [name, name.replace(/[013457]/g, (digit) => LEET[digit])].some((reading) => {
    const text = wordsOf(reading).replace(/^hola (?=\p{L}+$)/iu, '');      // «HolaZorro» saluda; no le llama zorro a nadie
    // Una sola palabra corta ya la ha mirado lib/profanity.js, y puede ser un apellido: Calvo, Mora.
    if (text.length <= 5 || HARMLESS.test(text)) return false;
    const { reason } = checkMessage(text, { ideas: false });
    return NOT_A_NAME.has(reason) && (reason !== 'help' || text.includes(' '));      // Socorro es también un nombre
  });
}
