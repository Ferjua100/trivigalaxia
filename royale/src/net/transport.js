// Transporte de comandos de combate (preparado para multijugador online).
//
// Interfaz común de un transporte:
//   connect(opts) → Promise<{ ok, side, seed? }>   conecta (online: con el servidor/sala) y asigna bando
//   send(cmd)                                       envía un comando { tick, side, type, payload }
//   onCommand(fn) → off()                           recibe comandos (propios con eco y del rival)
//   onStatus(fn) → off()                            'connecting' | 'connected' | 'disconnected' | 'error'
//   close()
//   inputDelayTicks                                 ticks de retraso de entrada que el motor debe aplicar
//
// LocalTransport: bucle local (loopback) — todo lo enviado se entrega a los oyentes (opcionalmente con
// retraso simulado en ms o con un "par" para conectar dos instancias en la misma página/test).
// OnlineTransport: esqueleto documentado sobre WebSocket. El protocolo previsto es lockstep por comandos:
//   cliente → servidor: { t: 'join', room, name } | { t: 'cmd', cmd }
//   servidor → cliente: { t: 'start', side, seed, deckHashes } | { t: 'cmd', cmd } | { t: 'end' }
// Como el motor es determinista (rng con semilla y paso fijo), ambos clientes simulan lo mismo
// aplicando los mismos comandos en el mismo tick (cmd.tick = tick actual + inputDelayTicks).

export class LocalTransport {
  // Online (lockstep.js): además del bucle local clásico, canales con nombre post(kind, data) / on(kind, fn) que solo llegan
  // al PAR (como la base de datos online): 'cmd', 'ack', 'sum', 'snap', 'resync', 'conn'. Para pruebas sin red:
  //   latencyMs / jitterMs (ms; con jitter los mensajes pueden llegar desordenados), clock ({ now(), setTimeout(fn, ms) },
  //   reloj virtual), rng (() → [0,1)), suspend()/resume() (corte de red: lo enviado se guarda y sale al volver, como RTDB).
  constructor({ latencyMs = 0, jitterMs = 0, inputDelayTicks = 0, clock = null, rng = null } = {}) {
    this.latencyMs = latencyMs; this.jitterMs = jitterMs; this.inputDelayTicks = inputDelayTicks;
    this.clock = clock; this.rng = rng || Math.random;
    this.handlers = new Set(); this.statusHandlers = new Set();
    this.kindHandlers = new Map();
    this.peer = null; this.connected = false; this.sent = [];
    this.suspended = false; this.outbox = []; this.posted = 0;
  }
  _later(fn, ms) {
    if (this.clock) this.clock.setTimeout(fn, ms);
    else if (ms > 0) setTimeout(fn, ms); else queueMicrotask(fn);
  }
  /** Envía un mensaje de un canal al par (copia JSON, con latencia y jitter). */
  post(kind, data) {
    const copy = data === undefined ? null : JSON.parse(JSON.stringify(data));
    this.posted++;
    if (this.suspended) { this.outbox.push([kind, copy]); return true; }
    const peer = this.peer;
    if (!peer) return false;
    const delay = this.latencyMs + (this.jitterMs > 0 ? this.rng() * this.jitterMs : 0);
    this._later(() => peer._recv(kind, copy), delay);
    return true;
  }
  on(kind, fn) {
    if (!this.kindHandlers.has(kind)) this.kindHandlers.set(kind, new Set());
    this.kindHandlers.get(kind).add(fn);
    return () => this.kindHandlers.get(kind)?.delete(fn);
  }
  _recv(kind, data) {
    if (this.suspended) { (this.inbox ||= []).push([kind, data]); return; }
    for (const fn of [...(this.kindHandlers.get(kind) || [])]) { try { fn(data); } catch (e) { console.error('[transport]', e); } }
  }
  /** Corte de red (pruebas): el par ve al rival desconectado; lo enviado y lo recibido espera a resume(). */
  suspend() {
    if (this.suspended) return;
    this.suspended = true;
    this.peer?._recv('conn', { online: false });
  }
  resume() {
    if (!this.suspended) return;
    this.suspended = false;
    const inbox = this.inbox || []; this.inbox = [];
    for (const [k, d] of inbox) this._recv(k, d);
    const out = this.outbox; this.outbox = [];
    this.peer?._recv('conn', { online: true });
    for (const [k, d] of out) this.post(k, d);
  }
  async connect({ side = 0 } = {}) { this.connected = true; this.side = side; this._status('connected'); return { ok: true, side }; }
  // Conecta dos transportes locales entre sí (simula dos jugadores).
  pair(other) { this.peer = other; other.peer = this; return this; }
  send(cmd) {
    if (!this.connected) return false;
    const copy = JSON.parse(JSON.stringify(cmd));
    this.sent.push(copy);
    const deliver = () => {
      this._deliver(copy);
      if (this.peer) this.peer._deliver(copy);
    };
    if (this.latencyMs > 0) setTimeout(deliver, this.latencyMs); else deliver();
    return true;
  }
  _deliver(cmd) { for (const fn of [...this.handlers]) { try { fn(cmd); } catch (e) { console.error('[transport]', e); } } }
  onCommand(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  onStatus(fn) { this.statusHandlers.add(fn); return () => this.statusHandlers.delete(fn); }
  _status(s) { for (const fn of [...this.statusHandlers]) fn(s); }
  close() { this.connected = false; this.handlers.clear(); this.kindHandlers.clear(); this._status('disconnected'); }
}

/**
 * N transportes locales que se ven entre sí (2 vs 2: lockstep de 4 sin red; design/two_v_two/ARCHITECTURE.md §4.2). Hace de
 * «servidor» de mentira: lo que un par publica llega a TODOS los demás (cada uno con su latencia y jitter) y los oyentes
 * reciben fn(datos, from) con el índice de quien lo envió. Mismas opciones que LocalTransport (clock, rng).
 *   hub.transports[i].post / on / suspend() / resume()      (corte de red de ese par: lo enviado y lo recibido espera)
 *   hub.lastAck(i)   último ack de ese par que llegó al «servidor»
 *   hub.kick(i)      baja acordada, como la regla de duoRooms/…/out: congela su último ack, desde ahora se RECHAZA todo lo que
 *                    publique y los demás (y él, cuando vuelva) reciben 'out' { peer, t, n }. → { t, n }
 */
export function createLocalHub(n, { latencyMs = 0, jitterMs = 0, clock = null, rng = null } = {}) {
  const rnd = rng || Math.random;
  const later = (fn, ms) => { if (clock) clock.setTimeout(fn, ms); else if (ms > 0) setTimeout(fn, ms); else queueMicrotask(fn); };
  const delay = () => latencyMs + (jitterMs > 0 ? rnd() * jitterMs : 0);
  const serverAck = Array.from({ length: n }, () => ({ t: 0, n: 0 }));
  const kicked = Array.from({ length: n }, () => null);
  const nodes = [];
  const recv = (i, kind, data, from) => {
    const node = nodes[i];
    if (node.suspended) { node.inbox.push([kind, data, from]); return; }
    for (const fn of [...(node.handlers.get(kind) || [])]) { try { fn(data, from); } catch (e) { console.error('[hub]', e); } }
  };
  const publish = (from, kind, data) => {
    if (kicked[from]) return false;   // el servidor ya no acepta nada de un par dado de baja
    if (kind === 'ack' && data) serverAck[from] = { t: data.t, n: data.n };
    for (let i = 0; i < n; i++) if (i !== from) { const copy = data == null ? null : JSON.parse(JSON.stringify(data)); later(() => recv(i, kind, copy, from), delay()); }
    return true;
  };
  for (let i = 0; i < n; i++) {
    const node = {
      index: i, handlers: new Map(), suspended: false, inbox: [], outbox: [], posted: 0,
      post(kind, data) {
        const copy = data === undefined ? null : JSON.parse(JSON.stringify(data));
        node.posted++;
        if (node.suspended) { node.outbox.push([kind, copy]); return true; }
        return publish(i, kind, copy);
      },
      on(kind, fn) {
        if (!node.handlers.has(kind)) node.handlers.set(kind, new Set());
        node.handlers.get(kind).add(fn);
        return () => node.handlers.get(kind)?.delete(fn);
      },
      suspend() {
        if (node.suspended) return;
        node.suspended = true;
        for (let k = 0; k < n; k++) if (k !== i) recv(k, 'conn', { online: false }, i);
      },
      resume() {
        if (!node.suspended) return;
        node.suspended = false;
        const inbox = node.inbox; node.inbox = [];
        for (const [k, d, f] of inbox) recv(i, k, d, f);
        const out = node.outbox; node.outbox = [];
        for (let k = 0; k < n; k++) if (k !== i) recv(k, 'conn', { online: true }, i);
        for (const [k, d] of out) publish(i, k, d);
      },
      close() { node.handlers.clear(); },
    };
    nodes.push(node);
  }
  return {
    transports: nodes,
    lastAck: (i) => ({ ...serverAck[i] }),
    kicked: (i) => (kicked[i] ? { ...kicked[i] } : null),
    kick(i) {
      if (kicked[i]) return { ...kicked[i] };
      kicked[i] = { ...serverAck[i] };
      const msg = { peer: i, ...kicked[i] };
      for (let k = 0; k < n; k++) later(() => recv(k, 'out', { ...msg }, i), delay());
      return { ...kicked[i] };
    },
  };
}

export class OnlineTransport {
  constructor({ url, room = null, name = 'Jugador', inputDelayTicks = 4 } = {}) {
    this.url = url; this.room = room; this.name = name; this.inputDelayTicks = inputDelayTicks;
    this.handlers = new Set(); this.statusHandlers = new Set(); this.ws = null; this.side = null;
  }
  connect() {
    return new Promise((resolve) => {
      if (typeof WebSocket === 'undefined' || !this.url) { this._status('error'); resolve({ ok: false, reason: 'no-websocket' }); return; }
      this._status('connecting');
      const ws = new WebSocket(this.url);
      this.ws = ws;
      ws.onopen = () => ws.send(JSON.stringify({ t: 'join', room: this.room, name: this.name }));
      ws.onmessage = (ev) => {
        let msg; try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.t === 'start') { this.side = msg.side; this._status('connected'); resolve({ ok: true, side: msg.side, seed: msg.seed }); }
        else if (msg.t === 'cmd') for (const fn of [...this.handlers]) fn(msg.cmd);
      };
      ws.onerror = () => { this._status('error'); resolve({ ok: false, reason: 'error' }); };
      ws.onclose = () => this._status('disconnected');
    });
  }
  send(cmd) { if (this.ws?.readyState === 1) { this.ws.send(JSON.stringify({ t: 'cmd', cmd })); return true; } return false; }
  onCommand(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  onStatus(fn) { this.statusHandlers.add(fn); return () => this.statusHandlers.delete(fn); }
  _status(s) { for (const fn of [...this.statusHandlers]) fn(s); }
  close() { try { this.ws?.close(); } catch { /* nada */ } this.handlers.clear(); }
}

export function createTransport(kind = 'local', opts = {}) {
  return kind === 'online' ? new OnlineTransport(opts) : new LocalTransport(opts);
}
