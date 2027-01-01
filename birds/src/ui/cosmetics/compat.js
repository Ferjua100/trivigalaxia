// REGLAS DE COMPATIBILIDAD entre piezas (dueño: agente cosmetics). No cambian lo equipado ni el guardado: solo
// deciden QUÉ SE VE, para que nada se solape mal. Al quitar la pieza que tapa, lo tapado vuelve a verse.
//   1. Un aspecto completo que ya trae casco / corona (SKIN4[look].blocks) no deja ver esas ranuras.
//   2. Un casco CERRADO (item.covers: ['glasses', 'face']) tapa gafas y lo que va en la cara.
//   3. La espalda es UNA sola ranura: alas, capas, mochilas y cohetes no se pueden llevar a la vez (lo garantiza
//      el guardado: equipar una sustituye a la otra).
//   4. Sombrero + pieza de cabeza de la ranura «cara» (antenas, auriculares): se ven los dos; la pieza de cabeza se
//      pinta ANTES que el sombrero (queda por debajo).
//
// visibleEquipped(eq) → {visible: {ranura: id | null}, hidden: {ranura: {id, by (id que tapa), reason (texto)}}}
import { getCosmetic, SLOTS } from '../../data/cosmetics.js';
import { SKIN4 } from './skins4.js';

export function visibleEquipped(eq = {}) {
  const visible = {};
  const hidden = {};
  for (const s of SLOTS) visible[s] = eq[s] || null;
  const hide = (slot, by, reason) => {
    if (!visible[slot]) return;
    hidden[slot] = { id: visible[slot], by: by.id, reason };
    visible[slot] = null;
  };
  const skin = visible.skin ? getCosmetic(visible.skin) : null;
  const sk = skin && skin.look ? SKIN4[skin.look] : null;
  if (sk && sk.blocks) for (const slot of sk.blocks) hide(slot, skin, `El aspecto «${skin.name}» ${sk.why || 'no lo deja ver'}.`);
  const hat = visible.hat ? getCosmetic(visible.hat) : null;
  if (hat && hat.covers) for (const slot of hat.covers) hide(slot, hat, `«${hat.name}» es un casco cerrado y lo tapa.`);
  return { visible, hidden };
}

/** ¿Se vería este item con lo que lleva puesto el pájaro? → null si sí; si no, el texto del motivo */
export function hiddenReason(eq, item) {
  if (!item) return null;
  const h = visibleEquipped({ ...eq, [item.slot]: item.id }).hidden[item.slot];
  return h ? h.reason : null;
}

export default { visibleEquipped, hiddenReason };
