// EL JUEGO EN LÍNEA en la web (docs/ROYALE-EN-LINEA.md §6): de dónde sale la conexión y quién es cada uno. En el de origen se tecleaban un código de clase y un apodo; aquí los dice el servidor.
// PARTE «cuenta/clase/profe»: esto es lo mínimo para entrar teniendo una sola clase.
import { setOnlineIdentity } from '../../src/progression/onlineStats.js';
import { puente } from '../puente.js';
import { conexion } from './firebase.js';

/** ¿Está abierto en este servidor? Si no, las pantallas dicen «¡Muy pronto!». */
export const abierto = () => puente.linea !== null;
/** Lo que el juego espera de net/onlineConfig.js. La dirección de verdad es la de `conexion`. */
export const configuracion = () => ({ config: { databaseURL: 'web' }, source: 'web', dev: null });

/** Lo llama accountClient.js al montar el juego. */
export function ponEnLinea(ctx) {
  if (!abierto()) return;
  conexion.url = puente.linea.url;
  conexion.alEntrar = ({ apodo, codigo }) => {
    ctx.account.classState = 'ok';
    setOnlineIdentity(ctx, { nick: apodo, classCode: codigo });
  };
  /** motivo: shared/royale/linea.js, MOTIVOS, o 'otro-sitio' · clases: [{ id, nombre }] cuando hay que elegir (se pone el número en conexion.clase y se vuelve a conectar) */
  conexion.alNegar = (motivo, clases) => { Object.assign(ctx.account, { classState: 'missing', motivo, clases }); };
  ctx.account.state = 'signed';      // para el juego, alguien que ya tiene cuenta y clase: entra directo en su sala
}
