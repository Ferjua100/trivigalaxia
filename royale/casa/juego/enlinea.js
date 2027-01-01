// EL JUEGO EN LÍNEA en la web (docs/ROYALE-EN-LINEA.md §6): de dónde sale la conexión y quién es cada uno. En el de origen se tecleaban un código de clase y un apodo; aquí los dice el servidor.
import { CLASS_CODE_ALPHABET as LETRAS } from '../../src/net/classCode.js';
import { getOnline, setOnlineIdentity } from '../../src/progression/onlineStats.js';
import { closeOnlineSession, currentOnlineSession } from '../../src/ui/onlineClient.js';
import { puente } from '../puente.js';
import { conexion } from './firebase.js';

/** ¿Está abierto en este servidor? Si no, las pantallas dicen «¡Muy pronto!». */
export const abierto = () => puente.linea !== null;
/** Lo que el juego espera de net/onlineConfig.js. La dirección de verdad es la de `conexion`. */
export const configuracion = () => ({ config: { databaseURL: 'web' }, source: 'web', dev: null });

// ───────── en qué clase ─────────

/** El número de la clase de un código: lo contrario de codigoDeClase (shared/royale/linea.js). */
export const claseDeCodigo = (codigo) => [...codigo].reduce((n, letra) => n * LETRAS.length + LETRAS.indexOf(letra), 0);

/** El código de la clase en la que está, o null. */
let dentro = null;
/** Un profe ha dicho que juega con la clase. Al salir de ella, vuelve a solo mirar. */
let profeJuega = false;
const olvida = () => { dentro = null; profeJuega = false; };

/** Con dos clases se entra en la de la última vez, que está en su partida, o en la de la batalla que dejó a medias. Si ya no es suya, el servidor pide que elija. */
export function recuerdaClase(ctx) {
  ctx.account.motivo = null;
  const { classCode, pending } = getOnline(ctx), codigo = pending?.classCode ?? classCode;
  conexion.clase ??= codigo ? claseDeCodigo(codigo) : null;
}
/** Entra en esa clase (o, con null, vuelve a preguntar en cuál), dejando la de ahora. */
export async function cambiaDeClase(ctx, id) {
  olvida();
  await closeOnlineSession();
  conexion.clase = id;
  if (id === null) setOnlineIdentity(ctx, { classCode: '' });
}

// ───────── un profe mira; si quiere, juega ─────────

/** ¿Está esta conexión solo mirando? Entonces no sale en la sala ni en las colas, y el servidor tampoco la deja (piezas/cuenta.js). */
export const soloMira = (fb) => Boolean(fb?.db?.saludo?.profe) && !profeJuega;
export async function ponProfeJuega({ fb }, si) {
  await fb.sdk.set(fb.ref(`profeJuega/${fb.db.saludo.codigo}/${fb.uid}`), si || null);
  profeJuega = si;
}

// ───────── entrar y quedarse fuera ─────────

const DE_LINEA = new Set(['online', 'onlineBattle', 'duoBattle', 'clan', 'clanWarDecks']);

/** Lo llama accountClient.js al montar el juego. */
export function ponEnLinea(ctx) {
  if (!abierto()) return;
  conexion.url = puente.linea.url;
  /** Estaba dentro y ya no: la pantalla que dependa de la conexión deja paso a la que dice por qué. */
  const fuera = (params) => {
    olvida();
    closeOnlineSession();      // ya no es la de ahora: la pantalla nueva abre otra
    if (DE_LINEA.has(ctx.router.current)) ctx.router.go('online', params, { replace: true });
  };
  conexion.alEntrar = ({ apodo, codigo, clase, uid }) => {
    const otra = dentro !== null && dentro !== codigo;
    Object.assign(ctx.account, { classState: 'ok', motivo: null, clases: null });
    conexion.clase = clase.id;      // si se corta la red vuelve a esta, aunque entretanto le metan en otra
    const { nick, classCode } = getOnline(ctx);
    if (nick !== apodo || classCode !== codigo) setOnlineIdentity(ctx, { nick: apodo, classCode: codigo });
    dentro = codigo;
    // Tras un corte largo el servidor lo ha dejado en «solo mira»: se le dice otra vez
    const fb = currentOnlineSession()?.fb;
    if (profeJuega && fb) fb.sdk.set(fb.ref(`profeJuega/${codigo}/${uid}`), true).catch(() => { profeJuega = false; });
    if (otra) fuera({ notice: `Ahora estás en la clase ${clase.nombre}.` });      // le han cambiado de clase mientras estaba sin red
  };
  /** motivo: shared/royale/linea.js, MOTIVOS, o 'otro-sitio' · clases: [{ id, nombre }] cuando hay que elegir */
  conexion.alNegar = (motivo, clases = null) => {
    Object.assign(ctx.account, { classState: motivo, motivo, clases });
    if (motivo === 'sin-clase') setOnlineIdentity(ctx, { classCode: '' });
    if (dentro !== null) fuera({ motivo });
  };
  ctx.account.state = 'signed';      // para el juego, alguien que ya tiene cuenta y clase: entra directo en su sala
}
