// Apodos y nombres de invitado: lo que un desconocido puede hacer llegar a la pantalla de un niño sin ser su amigo («… quiere ser tu
// amigo»). Además de las palabrotas (lib/profanity.js), no valen como mensaje: ni amenazas, ni citas, ni fotos, ni teléfonos.
// Solo se mira al crear uno: las cuentas que ya existen no cambian.
import { checkMessage } from './messageFilter.js';
import { nameHasProfanity } from './profanity.js';

const NOT_A_NAME = new Set(['rude', 'hurtful', 'threat', 'unsafe', 'personal', 'help']);
/** Seis cifras o más, aunque lleven guiones: un teléfono. Un año o un dorsal caben de sobra. */
const PHONE = /\d(?:[_ ]?\d){5}/;
/** Las palabras de un apodo: «VenSolaAlParque7» → «Ven Sola Al Parque». */
const wordsOf = (name) => name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2').replace(/[^\p{L}]+/gu, ' ').trim();
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };

/** ¿Hay que rechazar este apodo o nombre? @param {string} name */
export function isBadName(name) {
  if (nameHasProfanity(name) || PHONE.test(name)) return true;
  return [name, name.replace(/[013457]/g, (digit) => LEET[digit])].some((reading) => {
    const text = wordsOf(reading);
    // Una sola palabra corta ya la ha mirado lib/profanity.js, y puede ser un apellido: Calvo, Mora.
    return text.length > 5 && NOT_A_NAME.has(checkMessage(text).reason);
  });
}
