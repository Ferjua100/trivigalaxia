// Operation Royale en línea con la web ENTERA: un servidor de verdad, cuentas con su cookie, una clase, y el programa del juego (royale/src/net) hablando con él por royale/casa/juego/firebase.js.
//
//   const srv = await servidorEnLinea(t), clase = await newClass(srv, { people: 2 });
//   const [ana, leo] = await Promise.all(clase.students.map((x) => conecta(srv, x)));      // ya en su clase
//   const batalla = await juegan(srv, ana, leo);  await batalla.hasta(300);  batalla.para();
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { WebSocket } from 'ws';
import * as SDK from '../royale/casa/juego/firebase.js';
import { createOnlineSession } from '../royale/src/net/onlineSession.js';
import { startTestServer } from './helpers.js';

const require = createRequire(import.meta.url);
export const { createOnlineBattle } = await import('../royale/src/battle/onlineSetup.js');
export const { createDuoBattle } = await import('../royale/src/battle/duoSetup.js');
(await import('../royale/src/battle/detMath.js')).setDeterministicMath(true);
/** El contenido del juego, tal como lo ve cada ordenador. */
export const { contenido } = require('../server/royale/batallas.cjs').crearBatallas(JSON.parse(readFileSync(new URL('../public/royale/contenido.json', import.meta.url), 'utf8')));
delete require.cache[require.resolve('../server/royale/batallas.cjs')];

export const espera = (ms) => new Promise((bien) => { setTimeout(bien, ms); });
export async function hasta(mira, que, ms = 10_000) {
  for (const fin = Date.now() + ms; Date.now() < fin; await espera(20)) { const r = await mira(); if (r) return r; }
  throw new Error(`no ha llegado a pasar: ${que}`);
}

// El programa del juego abre la conexión con `new WebSocket(url)`, y en el navegador la cookie va sola. Aquí se le pone según la dirección.
const cookies = new Map();
globalThis.WebSocket = class extends WebSocket { constructor(url) { super(url, { headers: { cookie: cookies.get(url) ?? '' } }); } };

export async function servidorEnLinea(t, { config = {}, ...resto } = {}) {
  const srv = await startTestServer({ ...resto, config: { ROYALE_LINEA: true, ...config } });
  srv.antesDeCerrar = [];
  t?.after(async () => { for (const hace of srv.antesDeCerrar.reverse()) await Promise.race([hace(), espera(3000)]).catch(() => {}); await srv.close(); });
  return srv;
}

let cuantas = 0;
/** La sesión del juego de esa cuenta. Sin `entra: false`, ya en la sala de su clase. */
export async function conecta(srv, cuenta, { clase, entra = true, escala = 1 } = {}) {
  const url = `${srv.wsUrl}?canal=royale&n=${++cuantas}`;
  cookies.set(url, cuenta.client.cookieHeader());
  const sdk = { ...SDK, getDatabase: (app) => Object.assign(SDK.getDatabase(app), { url, clase }) };
  const sesion = createOnlineSession({ content: contenido, config: { databaseURL: 'web' }, sdk, persistence: 'memory', v: 'prueba', timeScale: escala });
  let base = null;
  srv.antesDeCerrar?.push(async () => { await Promise.race([sesion.close(), espera(1000)]); base?.cierra(); });      // a quien se ha borrado no le contesta nadie
  await sesion.connect();
  base = sesion.fb.db;
  const jugador = { sesion, cuenta, uid: sesion.fb.uid, fb: sesion.fb, base: sesion.fb.db, saludo: sesion.fb.db.saludo, url, 
    /** El ordenador se queda sin red un momento. */
    corta: () => sesion.fb.db.ws?.terminate(),
    /** La web se ha reiniciado: en la misma dirección hay ahora otro servidor. */
    muda(otro) { const nueva = url.replace(srv.wsUrl, otro.wsUrl); cookies.set(nueva, cuenta.client.cookieHeader()); sesion.fb.db.url = nueva; } };
  if (entra) { const r = await sesion.joinClass(jugador.saludo.codigo, { nick: jugador.saludo.apodo }); if (!r.ok) throw new Error(r.reason); }
  return jugador;
}

const MAZOS = () => { const ids = contenido.cards.filter((carta) => !carta.token).map(({ id }) => id); return [ids.slice(0, 8), ids.slice(8, 16), ids.slice(16, 24), ids.slice(24, 32)]; };
/** Las cartas con las que va a jugar, en su partida guardada: el servidor no deja entrar con otras (piezas/premios.js). */
function tiene({ db, ctx, services: { royale } }, uid, cartas) {
  const id = Number(uid.slice(1)), guardada = db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck().get(id), save = guardada ? JSON.parse(guardada) : royale.abre(id).nueva;
  for (const carta of cartas) save.cards[carta] ??= { level: 1, shards: 0, obtainedAt: 1, skin: null };
  db.prepare("INSERT INTO royale_saves (user_id, rev, writer, seq, version, save, updated_at) VALUES (?, 1, '', 0, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET rev = rev + 1, save = excluded.save").run(id, save.schemaVersion, JSON.stringify(save), ctx.now());
}
/** Juega como un niño: cada segundo y pico pone una carta que puede pagar, en un sitio que vale. */
function pulgar(lado, motor) {
  let siguiente = 20 + lado * 9, vez = lado;
  return (pone) => {
    const { tick, players, ended } = motor.state;
    if (ended || tick < siguiente) return;
    siguiente = tick + 50;
    const carta = players[lado].hand.map((id) => motor.defOf(id)).find((d) => d && d.type !== 'spell' && (d.cost ?? 3) <= players[lado].elixir);
    if (carta) pone('deploy', { cardId: carta.id, x: [3.5, 14.5, 9][vez++ % 3], y: lado === 0 ? 22 : 10, buff: null });
  };
}

/**
 * Una batalla de dos, buscando rival los dos a la vez.
 * @returns {Promise<{ sala: string, jugadores: object[], ticks(): number[], hasta(tick, ms?): Promise, acaba(): Promise, para(): void }>}
 */
export async function juegan(srv, ...jugadores) {
  const mazos = MAZOS(), ruta = []; jugadores.forEach(({ uid }, i) => tiene(srv, uid, mazos[i]));
  const lados = await Promise.all(jugadores.map(async ({ sesion, saludo }, i) => {
    const encuentro = await sesion.findMatch('classic'), sala = await sesion.prepareRoom(encuentro, 'classic');
    await sesion.publishMe(sala, { nick: saludo.apodo, deck: mazos[i], ready: true });
    const empieza = await sesion.startMatch(sala, { countdownMs: 300 }), motor = createOnlineBattle(contenido, empieza.setup);
    const lado = { sala, motor, cosas: [], pulgar: pulgar(sala.mySide, motor) };
    lado.red = sesion.createMatchRuntime(sala, { engine: motor, onRivalGone: () => lado.cosas.push('rival'), onLostByDisconnect: () => lado.cosas.push('fuera'), onRoomLost: () => lado.cosas.push('perdida') });
    ruta.push(sala.path());
    return lado;
  }));
  const reloj = setInterval(() => { for (const { motor, red, pulgar: pone } of lados) { if (!motor.state.ended && !red.stopped) pone((que, datos) => red.driver.issue(que, datos)); red.driver.frame(); } }, 20);
  const batalla = {
    sala: ruta[0], lados,
    ticks: () => lados.map(({ motor }) => motor.state.tick),
    hasta: (tick, ms = 30_000) => hasta(() => lados.every(({ motor }) => motor.state.ended || motor.state.tick >= tick), `el momento ${tick} (van ${lados.map(({ motor }) => motor.state.tick)})`, ms),
    async acaba(ms = 90_000) {
      await hasta(() => lados.every(({ motor }) => motor.state.ended), 'el final', ms);
      return Promise.all(jugadores.map(({ sesion }, i) => sesion.finishMatch(lados[i].sala, lados[i].motor)));
    },
    /** Recarga la página en plena batalla: lo de su pantalla se pierde y entra de nuevo con otra sesión. */
    async recarga(i, jugador) {
      lados[i].red.stop();
      const vuelta = await jugador.sesion.rejoin(jugador.saludo.codigo, lados[i].sala.room), motor = createOnlineBattle(contenido, vuelta.setup);
      const red = jugador.sesion.createMatchRuntime(vuelta.room, { engine: motor, initial: vuelta.initial, onRivalGone: () => lados[i].cosas.push('rival') });
      Object.assign(lados[i], { sala: vuelta.room, motor, red, pulgar: pulgar(vuelta.room.mySide, motor) });
    },
    para() { clearInterval(reloj); for (const { red } of lados) red.stop(); },
  };
  srv.antesDeCerrar?.push(async () => batalla.para());
  return batalla;
}
/** Lo que hay en el árbol de la clase, en el servidor. */
export const arbol = (srv, groupId) => srv.services.royaleLinea.aulas.get(groupId)?.almacen.datos ?? null;

/** El servidor muere de golpe, como con un `kill -9`: lo que tenía en la memoria de esa clase ya no está, y se cortan las conexiones. */
export function muere(srv, groupId) {
  const { aulas } = srv.services.royaleLinea, conns = [...aulas.get(groupId).gente.values()];
  aulas.delete(groupId); for (const { ws } of conns) ws.terminate();
}
