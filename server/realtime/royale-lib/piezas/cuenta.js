// PARTE «cuenta/clase/profe» (docs/ROYALE-EN-LINEA.md §10): lo que el servidor pone en el árbol para que el juego encuentre hecha la clase, y quien la lleva.
import { en } from '../../../../shared/royale/arbol.js';
import { uidDe } from '../../../../shared/royale/linea.js';
import { SERVIDOR } from '../almacen.js';

const ETIQUETA = 20;      // lo que admite el juego para el nombre de una clase

export default function piezaCuenta(ctx, linea) {
  /** La clase, su profe y que en el chat solo haya frases hechas. Se repasa cada vez que se abre: el nombre o el profe pueden haber cambiado. */
  function siembra({ groupId, codigo, almacen }) {
    const profe = linea.identidad.profeDe(groupId), antes = en(almacen.datos, ['classes', codigo, 'meta']);
    const clase = { owner: uidDe(profe), createdAt: antes?.createdAt ?? ctx.now(), closed: false, label: linea.nombreDe(groupId).slice(0, ETIQUETA), v: 1, ...(antes?.season && { season: antes.season }) };
    almacen.escribe(SERVIDOR, [
      ['serverCfg', { chat: 'quick', lockClasses: true }],
      [`classes/${codigo}/meta`, clase],
      ['mods', { [uidDe(profe)]: { k: linea.llave, at: ctx.now() } }],
    ]);
  }
  return { abre: siembra };
}
