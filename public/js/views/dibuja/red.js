// Clásicos · DIBUJA Y ADIVINA: la tinta por la red, en la pantalla (docs/DIBUJA.md). Une el lienzo y las láminas con el servidor. El otro lado: tables-lib/ink.js.
//
//   const red = createRed(ws)                     el `ws` de core/ws.js. Uno por mesa
//     red.draw(id, lienzo) → { send, stop }       quien dibuja en esa lámina (`id`: sheetId, de laminas.js). `send` es lo que se le da a mountLienzo
//     red.watch(id, lamina) → stop                quien mira: le va llegando
//     red.fetch(id) → Promise<string|null>        el registro entero de una, para la galería; de una en una. null: no se puede ver
//     red.destroy()
//   createRed(eyeOf(ws, código))                  para el profe, que mira varias mesas a la vez: una por mesa. Solo `watch` y `fetch`
//
//   const lienzo = mountLienzo(host, { send: (d, at) => pen.send(d, at) }), pen = red.draw(id, lienzo);      // al acabar: lienzo.destroy(); pen.stop();
//
// NO SE PIERDE NADA. Un dibujo es un texto que solo crece y se numera por letras: a cada lado le basta con saber hasta cuál tiene el otro.
//   Quien dibuja manda lo que falta; si se corta internet sigue dibujando, y al volver sale todo junto desde lo último que le confirmaron.
//   Quien mira pide lo que le falta al empezar, al volver de un corte y cuando lo que llega no empieza donde se había quedado.
// Con la red lenta no se amontonan mensajes: sin contestar hay seis como mucho, y mientras tanto las letras se van juntando en el siguiente.
import { S2C } from '/shared/clasicos/online.js';
import { WIRE, cut } from '/shared/clasicos/dibuja/tinta.js';

const FLYING = 6;
const TICK_MS = 500;
/** Sin noticias de lo mandado, o de lo pedido, se repite. Repetir no estropea nada, pero con la red lenta estorba: entonces se espera el doble de lo que está tardando. */
const QUIET_MS = 2500;
/** «Ahora no» o «demasiado deprisa»: se prueba otra vez pasado esto. */
const HOLD_MS = 1000;
/** Veces que se vuelve a pedir una lámina que no se entiende, o que no llega. */
const TRIES = 3;

/**
 * La conexión, vista desde una sola mesa de las que mira el profe: lo que pide lleva su código, y solo oye lo de ella. A él no le llega ningún `tb_room`: al volver de un corte, lo que
 * dice que el servidor ya sabe quién es, es la lista de sus mesas.
 */
export const eyeOf = (ws, code) => ({
  get connected() { return ws.connected; },
  send: (type, data, how) => ws.send(type, { ...data, code }, how),
  on: (type, fn) => (type === S2C.room ? ws.on(S2C.classAll, fn) : ws.on(type, (msg) => { if (msg.code === code) fn(msg); })),
  onStatus: (fn) => ws.onStatus(fn),
});

export function createRed(ws) {
  const pens = new Map(), eyes = new Map(), wanted = [];      // quién dibuja y quiénes miran cada lámina · las que ha pedido la galería
  const put = (type, sheet, v, rest) => ws.send(type, { sheet, ...(v && { v }), ...rest }, { queue: false });
  let away = false, trip = 0;                                 // trip: lo que tarda en volver la respuesta
  const patience = () => Math.max(QUIET_MS, 2 * trip), back = (since) => { const ms = Date.now() - since; trip = ms > trip ? ms : trip * 0.8 + ms * 0.2; };

  /* ═════════ quien dibuja ═════════ */

  function draw(id, lienzo) {
    let v = 0, log = lienzo.drawing.log, sent = 0, acked = 0, flying = [], hold = 0, askedAt = 0, triedAt = 0, reset = false, over = false;      // flying: la hora de cada lote sin contestar
    function pump() {
      while (!over && !hold && !askedAt && flying.length < FLYING && sent < log.length) {
        const end = cut(log, sent);
        if (end === sent || !put(WIRE.put, id, v, { at: sent, d: log.slice(sent, end) })) return;
        if (acked === sent) triedAt = Date.now();
        sent = end; flying.push(Date.now());
      }
    }
    /** Sigue desde lo último que se sabe que ha llegado. */
    function resume() { sent = acked; flying = []; hold = 0; pump(); }
    function ask() { triedAt = Date.now(); askedAt ||= triedAt; put(WIRE.get, id, v); }
    const pen = {
      send(d, at = log.length) { log = (at === log.length ? log : log.slice(0, at)) + d; pump(); },
      stop() { over = true; if (pens.get(id) === pen) pens.delete(id); },
      heard({ v: of = 0, at, no }) {
        if (over || of !== v) return;                         // de antes de que la borraran
        if (flying.length) back(flying.shift());
        triedAt = Date.now();
        if (!no) { acked = Math.max(acked, at); pump(); } else if (no === 'late') over = true;
        else if (no === 'gap') { acked = at; resume(); } else if (no === 'wait' || no === 'fast') hold = Date.now() + HOLD_MS;
        else if (!askedAt) { reset = true; ask(); }           // lo de aquí no es lo de allí: manda lo de allí
      },
      /** Lo que tiene el servidor. Casi siempre es el principio de lo de aquí, y se sigue; si no, se dibuja lo suyo: la han borrado, o es otra pestaña. */
      load({ v: next = 0, at, d = '' }) {
        const same = !reset && next === v && log.startsWith(d);
        if (over || at || next < v || (same && !askedAt)) return;      // contestaciones repetidas, de antes
        if (askedAt) back(askedAt);
        askedAt = 0; reset = false; acked = d.length;
        if (!same) { v = next; log = d; lienzo.load(d); }
        resume();
      },
      back() { if (askedAt) ask(); else resume(); },
      tick(t) { if (over) return; if (hold) { if (t > hold) resume(); } else if ((askedAt || acked < sent) && t - triedAt > patience()) { if (askedAt) ask(); else resume(); } },
    };
    pens.set(id, pen);
    ask();                                                    // si ha recargado la página a medias, su dibujo está allí
    return pen;
  }

  /* ═════════ quien mira ═════════ */

  function watch(id, lamina) {
    let v = 0, askedAt = 0, triedAt = 0, wrong = 0, over = false;
    function ask() { triedAt = Date.now(); askedAt ||= triedAt; put(WIRE.get, id, v, lamina.have ? { have: lamina.have } : undefined); }
    const eye = {
      load({ v: next = 0, at, d = '', none }) {
        if (over || next < v) return;
        if (none) { over = true; return; }
        if (next !== v ? at : at > lamina.have) { if (!askedAt) ask(); return; }      // falta algo antes. Si ya se ha pedido, está al llegar
        if (askedAt) back(askedAt);
        askedAt = 0;
        if (next !== v) { v = next; lamina.load(d); } else if (!lamina.feed(at, d) && (wrong += 1) <= TRIES) { lamina.load(''); ask(); }
      },
      back: ask,
      tick(t) { if (!over && askedAt && t - triedAt > patience()) ask(); },
    };
    if (!eyes.has(id)) eyes.set(id, new Set());
    eyes.get(id).add(eye);
    ask();
    return () => { over = true; const all = eyes.get(id); all?.delete(eye); if (!all?.size) eyes.delete(id); };
  }

  /* ═════════ la galería ═════════ */

  /** La primera de la cola es la que se está pidiendo. */
  function next() { const [one] = wanted; if (one && !one.at) { one.at = Date.now(); put(WIRE.get, one.id, 0); } }
  const fetch = (id) => new Promise((done) => { wanted.push({ id, done, at: 0, tries: 1 }); next(); });
  function arrived({ sheet, at, d = '', none }) {
    if (wanted[0]?.id !== sheet || at) return;
    wanted.shift().done(none ? null : d);
    next();
  }

  /* ═════════ la conexión ═════════ */

  const everyone = () => [...pens.values(), ...[...eyes.values()].flatMap((all) => [...all])];
  function tick() {
    const t = Date.now(), [one] = wanted;
    for (const each of everyone()) each.tick(t);
    if (!one?.at || t - one.at <= patience() || !ws.connected) return;
    one.at = 0; one.tries += 1;
    if (one.tries > TRIES) wanted.shift().done(null);
    next();
  }
  const timer = setInterval(tick, TICK_MS), offs = [
    ws.on(WIRE.put, (msg) => { pens.get(msg.sheet)?.load(msg); for (const eye of [...(eyes.get(msg.sheet) ?? [])]) eye.load(msg); arrived(msg); }),
    ws.on(WIRE.got, (msg) => pens.get(msg.sheet)?.heard(msg)),
    // Al volver, hasta que no llega la mesa el servidor no sabe que esta conexión es la suya.
    ws.onStatus((status) => { if (status !== 'open') away = true; }),
    ws.on(S2C.room, () => { if (!away) return; away = false; for (const each of everyone()) each.back(); if (wanted[0]) { wanted[0].at = 0; next(); } }),
  ];
  return { draw, watch, fetch, destroy() { clearInterval(timer); for (const off of offs) off(); pens.clear(); eyes.clear(); for (const { done } of wanted.splice(0)) done(null); } };
}
