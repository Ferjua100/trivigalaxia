// Operation Royale EN LÍNEA · lo que comparten el servidor, la página y el juego (docs/ROYALE-EN-LINEA.md).

/**
 * ¿Se puede jugar ya en línea? Con `false`, Online, Clan y los desafíos dicen «¡Muy pronto!» y nadie conecta. En un servidor de pruebas, ROYALE_LINEA=1 lo abre.
 * Lo cambia SOLO quien junte las partes, al publicar.
 */
export const ABIERTO = true;

/**
 * Con cuántas copas Online, en Clásico o en Touchdown, se abre la Liga (Competitivo Online). ESTE es el único sitio: `royale:juntar` lo pone en el contenido, y de ahí lo leen la pantalla,
 * el candado y el servidor. Son 7 victorias, y hasta 300 no se pierden copas: por qué esa cifra, en docs/ROYALE-EN-LINEA.md §10. Si se sube, quien ya la abrió la conserva.
 */
export const COPAS_PARA_LA_LIGA = 200;

/** La conexión del juego es otra que la de la página: `/ws?canal=royale` (server/realtime/gateway.js, `channel`). */
export const CANAL = 'royale';
/** Un mensaje no puede pasar de 16 KB: lo que no cabe va a trozos. */
export const TROZO = 12_000;
export const MAX_TROZOS = 8;
/** Y no lleva más órdenes que estas: el servidor no lo miraría. */
export const POR_MENSAJE = 400;
/** Los «sigo aquí» de una batalla (30 por segundo) se juntan: sale uno cada tanto. */
export const RITMO_MS = 120;

/** Quién es cada uno en el árbol. Nunca un nombre ni un código: el número de su cuenta. */
export const uidDe = (userId) => `u${userId}`;
export const userIdDe = (uid) => (/^u[1-9]\d*$/.test(uid) ? Number(uid.slice(1)) : null);

// El juego de origen distingue las clases por un código de seis letras que tecleaba cada niño. Aquí nadie lo ve: sale del número de la clase, y cada clase tiene su propio árbol.
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';      // las que admite: ni I, ni L, ni O, ni 0, ni 1
export function codigoDeClase(groupId) {
  let n = groupId, codigo = '';
  for (let i = 0; i < 6; i++) { codigo = LETRAS[n % LETRAS.length] + codigo; n = Math.floor(n / LETRAS.length); }
  return codigo;
}

/** Por qué no se puede entrar. Lo que se le dice a un niño en cada caso lo pone la pantalla. */
export const MOTIVOS = Object.freeze(['cerrado', 'apagado', 'permiso', 'sin-clase', 'elige']);
