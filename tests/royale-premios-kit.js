// Batallas en línea que acaban y se cobran, para tests/**/royale-premios-* y royale-arbitro-*: los de tests/royale-linea-kit.js, con cartas en su partida y todos los tipos de batalla.
import { uidDe } from '../shared/royale/linea.js';
import { jugador } from './royale-kit.js';
import { contenido, createDuoBattle, createOnlineBattle, hasta } from './royale-linea-kit.js';

const TODAS = contenido.cards.filter((carta) => !carta.token).map(({ id }) => id);
/** Cuatro mazos sin cartas en común: los cuatro de una guerra, o uno para cada uno de un 2 contra 2. */
export const MAZOS = [0, 1, 2, 3].map((i) => TODAS.slice(i * 8, i * 8 + 8));
export const SOBRA = TODAS[33];      // una carta que no tiene quien solo tiene las de los mazos

/** Una partida guardada con esas cartas, como la que tendría quien lleva tiempo jugando. `cambia(save)`: lo demás. */
export function conPartida(srv, { id }, cambia = () => {}, cartas = MAZOS.flat()) {
  const { royale } = srv.services, save = (royale.abre(id).nueva ?? JSON.parse(srv.db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck().get(id)));
  for (const c of cartas) save.cards[c] ??= { level: 1, shards: 0, obtainedAt: 1, skin: null };
  cambia(save);
  srv.db.prepare("INSERT INTO royale_saves (user_id, rev, writer, seq, version, save, updated_at) VALUES (?, 1, '', 0, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET rev = rev + 1, save = excluded.save")
    .run(id, save.schemaVersion, JSON.stringify(save), srv.ctx.now());
}

/** Los que faltan por cobrar, como los pide su pantalla. */
export const encargos = async (cuenta, sala = '') => (await cuenta.client.get(`/api/royale/encargos?sala=${sala.split('/').at(-1)}`)).body;
let veces = 0;
/** Abre el juego, cobra lo que haya y lo manda. → { yo, que, sale: la respuesta } */
export async function cobra(srv, cuenta, pantalla = null, mates = 0) {
  const yo = await jugador(srv, cuenta, { writer: String(++veces).padStart(16, '0') }), { encargos: lista } = await encargos(cuenta);
  for (let i = 0; i < mates; i++) yo.contesta('mul:3x4', 12);
  for (const que of lista) yo.hace('encargo', [que, pantalla]);
  const r = await yo.manda();
  return { yo, lista, r };
}
export const encargosDe = (srv, cuenta) => srv.db.prepare('SELECT * FROM royale_encargos WHERE user_id = ? ORDER BY id').all(cuenta.id).map((f) => ({ ...f, que: JSON.parse(f.que) }));
export const guardada = (srv, { id }) => JSON.parse(srv.db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck().get(id));
export const esUid = ({ id }) => uidDe(id);

/**
 * Una batalla de dos, de cualquier tipo. `busca(sesion)`: cómo se encuentran · `mode`, `sala`: lo de prepareRoom · `datos(i)`: lo que dice cada uno al entrar.
 * @returns {Promise<{ sala: string, lados: object[], hasta(tick): Promise, rinde(i): void, acaba(): Promise, para(): void }>}
 */
export async function batalla(srv, jugadores, { busca = (sesion) => sesion.findMatch('classic'), mode = 'classic', sala: extra = {}, datos = (i) => ({ deck: MAZOS[i] }) } = {}) {
  const lados = await Promise.all(jugadores.map(async ({ sesion, saludo }, i) => {
    const sala = await sesion.prepareRoom(await busca(sesion, i), mode, extra);
    await sesion.publishMe(sala, { nick: saludo.apodo, ready: true, ...datos(i) });
    const motor = createOnlineBattle(contenido, (await sesion.startMatch(sala, { countdownMs: 300 })).setup), lado = { sala, motor, cosas: [] };
    lado.red = sesion.createMatchRuntime(sala, { engine: motor, onRivalGone: () => lado.cosas.push('rival'), onLostByDisconnect: () => lado.cosas.push('fuera') });
    return lado;
  }));
  return enMarcha(srv, lados, (i) => jugadores[i].sesion.finishMatch(lados[i].sala, lados[i].motor));
}
/** Un 2 contra 2, buscando compañero y rivales los cuatro a la vez. `lados` va en el orden de `jugadores`; `lados[i].asiento`, su sitio. */
export async function deCuatro(srv, jugadores) {
  const lados = await Promise.all(jugadores.map(async ({ sesion, saludo }, i) => {
    const sala = await sesion.prepareDuoRoom(await sesion.searchDuoRivals(await sesion.findDuoMate()));
    await sesion.publishMe(sala, { nick: saludo.apodo, ready: true, deck: MAZOS[i] });
    const motor = createDuoBattle(contenido, (await sesion.startDuoMatch(sala, { countdownMs: 300 })).setup), lado = { sala, motor, cosas: [], asiento: sala.mySeat };
    lado.red = sesion.createDuoRuntime(sala, { engine: motor, onPeerLeft: () => lado.cosas.push('otro'), onKicked: () => lado.cosas.push('fuera') });
    return lado;
  }));
  return enMarcha(srv, lados, (i) => jugadores[i].sesion.finishDuoMatch(lados[i].sala, lados[i].motor));
}
function enMarcha(srv, lados, final) {
  const reloj = setInterval(() => { for (const { motor, red } of lados) if (!red.stopped && !motor.state.ended) red.driver.frame(); }, 20);
  const b = {
    sala: lados[0].sala.path(), lados,
    hasta: (tick, ms = 30_000) => hasta(() => lados.every(({ motor, red }) => red.stopped || motor.state.ended || motor.state.tick >= tick), `el momento ${tick}`, ms),
    rinde: (i) => lados[i].red.driver.issue('surrender', {}),
    async acaba(ms = 30_000) { await hasta(() => lados.every(({ motor, red }) => red.stopped || motor.state.ended), 'el final', ms); return Promise.all(lados.map((l, i) => (l.red.stopped ? null : final(i)))); },
    para() { clearInterval(reloj); for (const { red } of lados) red.stop(); },
  };
  srv.antesDeCerrar?.push(async () => b.para());
  return b;
}
