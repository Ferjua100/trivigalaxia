// Operation Royale EN LÍNEA (docs/ROYALE-EN-LINEA.md). Lo de dentro está en royale-lib/; aquí solo se engancha a la web:
//   · su propio canal en la pasarela (`/ws?canal=royale`), con su propio límite de mensajes: una batalla manda muchos más que una página
//   · ctx.services.royaleLinea, para las cuentas, las clases, el interruptor del profe y el apagado del servidor
import { CANAL } from '../../shared/royale/linea.js';
import { creaLinea } from './royale-lib/aulas.js';
import { ponRed } from './royale-lib/red.js';

/** Una batalla son unos 50 mensajes cada 5 s por jugador. El triple, para el momento de entrar y el de volver tras un corte. */
const RITMO = { windowMs: 5_000, max: 150 };

export default function register(ctx) {
  const linea = creaLinea(ctx), canal = ctx.gateway.channel(CANAL, { rate: RITMO, perUser: 2 });      // dos un instante: la que llega y la que se va
  linea.conRed(ponRed(canal, linea));
  ctx.services.royaleLinea = linea;
  ctx.services.control.onChange(linea.controlChanged);
  ctx.registry.onClose(linea.close);
}
