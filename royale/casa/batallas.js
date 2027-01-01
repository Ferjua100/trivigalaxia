// EL MOTOR DE LAS BATALLAS EN LÍNEA para el servidor, que las juega a la vez que los niños para saber quién gana de verdad (docs/ROYALE-EN-LINEA.md §8).
// Se junta en server/royale/batallas.cjs y lo usa server/realtime/royale-lib/arbitro.js. Son los mismos archivos que corren en cada ordenador.
import { setDeterministicMath } from '../src/battle/detMath.js';
import { createDuoBattle } from '../src/battle/duoSetup.js';
import { createOnlineBattle } from '../src/battle/onlineSetup.js';
import { fnv32 } from '../src/battle/snapshot.js';
import { buildContent } from '../src/core/contentLoader.js';
import { duoSeatUids, duoSetupFromRoom } from '../src/net/duoRoom.js';
import { createCommandGuard, decodeCommand, isWireCommand } from '../src/net/protocol.js';
import { setupFromRoom } from '../src/net/room.js';

/** @param {Record<string, object>} archivos public/royale/contenido.json, ya abierto */
export function crearBatallas(archivos) {
  const manifest = archivos['manifest.json'];
  const contenido = buildContent(Object.fromEntries(Object.entries(manifest.files).map(([clave, archivo]) => [clave, archivos[archivo]])), manifest);
  setDeterministicMath(true);      // la trigonometría que da lo mismo en todos los ordenadores
  return {
    contenido,
    /**
     * La batalla de una sala que empieza.
     * @param {object} sala { meta, players, draft? }, tal como está en el árbol
     * @param {boolean} duo de dos contra dos
     */
    abre(sala, duo) {
      const { meta, players = {}, draft = {} } = sala;
      const motor = duo ? createDuoBattle(contenido, duoSetupFromRoom(meta, players)) : createOnlineBattle(contenido, setupFromRoom(meta, players, draft));
      return { motor, uids: duo ? duoSeatUids(meta) : [meta.host, meta.guest], guardia: createCommandGuard({ content: contenido, rules: motor.state.rules, allowMath: meta.mode !== 'touchdown' }) };
    },
    /** Una orden tal como viaja → lo que entiende el motor, o null si no lo es. */
    orden: (cruda) => (isWireCommand(cruda) ? cruda : null),
    descifra: (cruda) => decodeCommand(cruda.k, cruda.p),
    /**
     * Cómo le ha ido a cada uno cuando se acaba: lo que en su pantalla sale de engine.summary(). Y si se fue a medias.
     * `w`, `r`: quién ha ganado y por qué, que puede no haberlo dicho el motor (el otro se cayó).
     * @returns {{ resultado: 'win'|'lose'|'draw', meFui: boolean, mateFue?: boolean, resumen: object }[]}
     */
    resumenes(motor, duo, w, r) {
      const { state } = motor, idos = duo ? state.seats.map((s) => !s.active) : [0, 1].map((lado) => w === 1 - lado && ['surrender', 'rivalLeft'].includes(r));
      return idos.map((meFui, i) => {
        const lado = duo ? i >> 1 : i, resultado = meFui ? 'lose' : w === -1 ? 'draw' : w === lado ? 'win' : 'lose';
        const { seats, seat, mateLeft, ...resumen } = motor.summary(lado, duo ? { seat: i } : {});
        const goles = state.modeData?.touchdowns;
        return { resultado, meFui, ...(duo && { mateFue: idos[i ^ 1] }), resumen: { ...resumen, ...(seat && { cardsPlayed: seat.cardsPlayed, unitsDeployed: seat.unitsDeployed }), ...(goles && { allTouchdowns: goles.map((g) => ({ ...g, side: g.side === lado ? 0 : 1 })) }), result: resultado, reason: r } };
      });
    },
    /** La partida entera en un texto, como se la mandan las pantallas entre ellas (net/lockstep.js). */
    foto(motor) { const d = JSON.stringify(motor.snapshot()); return { t: motor.state.tick, h: fnv32(d), d }; },
  };
}
