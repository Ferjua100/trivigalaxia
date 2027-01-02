// PARTE «cuenta/clase/profe» (docs/ROYALE-EN-LINEA.md §6 y §10): lo que el servidor pone en el árbol para que el juego encuentre hecha la clase, lo que puede su profe
// y lo que no: mira sin que le vean y sin salir de rival, salvo que él lo diga, y no entra en la tabla de la liga.
import { en } from '../../../../shared/royale/arbol.js';
import { codigoDeClase, uidDe } from '../../../../shared/royale/linea.js';
import { SERVIDOR } from '../almacen.js';

const ETIQUETA = 20;      // lo que admite el juego para el nombre de una clase
/** Donde se busca rival o se reta a alguien. Una batalla ya empezada está en `rooms`: eso no se toca. */
const COLAS = ['queue', 'draftQueue', 'leagueQueue', 'warQueue', 'eventQueue', 'duoSolo', 'duoInvites', 'duoMates', 'duoTeams', 'challenges', 'leagueChallenges'];
const DE_ENCUENTRO = new Set(COLAS);
/** `true` en profeJuega/<código>/<uid>: su profe quiere jugar con la clase. Solo mientras está dentro. */
const AUSENTE_MS = 2 * 60_000;      // lo que aguanta un corte de la red
const JUEGA = 'profeJuega';
/** Retar o invitar: a alguien de la clase, y sin machacar. [colección]: qué trozo del camino dice a quién. */
const A_QUIEN = { challenges: 2, leagueChallenges: 2, duoInvites: 2, clanInv: 1 };
const RETOS = { cuantos: 6, ms: 20_000 };

export default function piezaCuenta(ctx, linea) {
  const meta = ctx.db.prepare('SELECT json FROM royale_nodos WHERE group_id = ? AND ruta = ?').pluck();
  /** aula → el uid de su profe. */
  const profes = new WeakMap();
  const esProfe = (aula, uid) => profes.get(aula) === uid;
  const juega = ({ almacen, codigo }, uid) => en(almacen.datos, [JUEGA, codigo, uid]) === true;
  /** aula → uid → cuándo ha retado a alguien en el último rato */
  const retos = new WeakMap();
  function demasiadosRetos(aula, uid) {
    if (!retos.has(aula)) retos.set(aula, new Map());
    const suyos = retos.get(aula), hace = (suyos.get(uid) ?? []).filter((t) => ctx.now() - t < RETOS.ms);
    if (hace.length >= RETOS.cuantos) return true;
    suyos.set(uid, [...hace, ctx.now()]);
    return false;
  }
  const cerrada = ({ almacen, codigo }) => en(almacen.datos, ['classes', codigo, 'meta', 'closed']) === true;

  /** La clase, su profe y que en el chat solo haya frases hechas. Se repasa cada vez que se abre: el nombre o el profe pueden haber cambiado. */
  function siembra(aula) {
    const { groupId, codigo, almacen } = aula, profe = uidDe(linea.identidad.profeDe(groupId)), antes = en(almacen.datos, ['classes', codigo, 'meta']);
    profes.set(aula, profe);
    const clase = { owner: profe, createdAt: antes?.createdAt ?? ctx.now(), closed: antes?.closed === true, label: linea.nombreDe(groupId).slice(0, ETIQUETA), v: 1, ...(antes?.season && { season: antes.season }) };
    almacen.escribe(SERVIDOR, [
      ['serverCfg', { chat: 'quick', lockClasses: true }],
      [`classes/${codigo}/meta`, clase],
      ['mods', { [profe]: { k: linea.llave, at: ctx.now() } }],
    ]);
  }

  /** Qué está haciendo cada uno de los que están dentro, para su profe. */
  function gente(aula) {
    const { almacen, arbitro, codigo } = aula, apodos = aula.apodos(), rivales = new Map();
    for (const salas of ['rooms', 'duoRooms']) {
      for (const id in en(almacen.datos, [salas, codigo]) ?? {}) {
        const batalla = arbitro.batalla(`${salas}/${codigo}/${id}`);
        if (batalla?.fin === null) for (const uid of batalla.uids) rivales.set(uid, batalla.uids.filter((otro) => otro !== uid).map((otro) => apodos.get(otro) ?? 'alguien'));
      }
    }
    return [...aula.gente.keys()].filter((uid) => !esProfe(aula, uid)).map((uid) => {
      const estado = en(almacen.datos, ['presence', codigo, uid, 'status']);
      return { apodo: apodos.get(uid) ?? '', estado: rivales.has(uid) ? 'jugando' : estado === 'searching' ? 'buscando' : 'sala', con: rivales.get(uid) ?? [] };
    }).sort((a, b) => a.apodo.localeCompare(b.apodo, 'es'));
  }

  /** Lo que usan las demás partes y la ruta de su profe (server/routes/royale-cuenta.js). */
  linea.cuenta = {
    /** ¿Lleva él esta clase? No gana, no gasta y no cuenta para nadie. */
    esProfe,
    /** Cómo está una clase, sin abrirla si está cerrada. */
    resumen(groupId) {
      const aula = linea.aulas.get(groupId), codigo = codigoDeClase(groupId);
      const suya = aula ? en(aula.almacen.datos, ['classes', codigo, 'meta']) : JSON.parse(meta.get(groupId, `classes/${codigo}/meta`) ?? 'null');
      return { cerrada: suya?.closed === true, curso: suya?.season ?? null, dentro: aula ? gente(aula) : [] };
    },
    /** Cerrar la sala: nadie entra, busca ni reta. Las batallas en marcha se acaban. */
    cierra(groupId, si) {
      linea.conAula(groupId, ({ almacen, codigo }) => {
        almacen.escribe(SERVIDOR, [[`classes/${codigo}/meta/closed`, si], ...(si ? ['presence', ...COLAS].map((cola) => [`${cola}/${codigo}`, null]) : [])]);
      });
    },
    /** Las copas las lleva la parte de premios: mientras no sepa ponerlas a cero, no se ofrece. */
    hayCursoNuevo: () => typeof linea.premios?.cursoNuevo === 'function',
    cursoNuevo(groupId) {
      linea.conAula(groupId, (aula) => {
        aula.almacen.escribe(SERVIDOR, [[`classes/${aula.codigo}/meta/season`, ctx.now()]]);
        linea.premios.cursoNuevo(aula);
      });
    },
  };

  return {
    reglas({ rules }) {
      rules[JUEGA] = { $code: { $uid: {
        '.read': 'auth != null && auth.uid === $uid',
        '.write': "auth != null && auth.uid === $uid && root.child('mods/' + auth.uid).exists()",
        '.validate': 'newData.isBoolean()',
      } } };
    },
    abre: siembra,
    cierra: ({ groupId }) => linea.identidad.olvida(groupId),
    limpia(aula, now) {
      const { almacen, codigo, gente: conectados, idos } = aula;
      for (const uid in en(almacen.datos, [JUEGA, codigo]) ?? {}) if (!conectados.has(uid) && now - (idos.get(uid) ?? 0) > AUSENTE_MS) almacen.escribe(SERVIDOR, [[`${JUEGA}/${codigo}/${uid}`, null]]);
    },
    antes(aula, auth, sets, antes) {
      const profe = esProfe(aula, auth.uid);
      for (const [camino, valor] of sets) {
        const [coleccion] = camino;
        if (valor === null) continue;
        if (Object.hasOwn(A_QUIEN, coleccion) && en(antes, camino.slice(0, A_QUIEN[coleccion] + 2)) === null) {
          if (!aula.apodos().has(camino[A_QUIEN[coleccion]])) return 'cuenta: ese no es de su clase';
          if (demasiadosRetos(aula, auth.uid)) return 'cuenta: demasiados retos seguidos';
        }
        if (DE_ENCUENTRO.has(coleccion) && cerrada(aula)) return 'cuenta: la sala de la clase está cerrada';
        if (!profe) continue;
        if (coleccion === 'leagueRank') return 'cuenta: un profe no sale en la tabla';
        if ((DE_ENCUENTRO.has(coleccion) || coleccion === 'presence') && !juega(aula, auth.uid)) return 'cuenta: su profe está mirando';
      }
      return null;
    },
  };
}
