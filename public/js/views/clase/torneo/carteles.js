// TriviGalaxia — LA PIZARRA DEL TORNEO: los carteles de los momentos (`to_moment`, docs/TORNEO.md §13.5).
import { fmtNumber, listText } from '/js/core/dom.js';

const TEXT = {
  last: (names) => `¡${names}, todo a la última!`,
  tie: (names) => `¡Desempate entre ${names}!`,
  comeback: (names) => `¡Menuda remontada, ${names}!`,
  'all-lights': (names) => `¡${names}, todas las luces!`,
  bridge: (names) => `¡${names} han cruzado el puente!`,
  'round-light': (names, n) => `¡${names} ha encendido la luz ${fmtNumber(n)}!`,
};
/** @returns {string|null} null si no se sabe de quién habla */
export function cartelDe({ kind, who, n }, { person }) {
  const names = who.map((id) => person(id)?.name).filter(Boolean);
  return names.length && TEXT[kind] ? TEXT[kind](listText(names), n) : null;
}
