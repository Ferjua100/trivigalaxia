// Online (design/online/ARCHITECTURE.md §10.3): vista girada del combate para el invitado (bando 1).
// Los dos clientes simulan el MISMO motor canónico (anfitrión = bando 0 abajo). Para que cada niño se vea abajo, el
// invitado no dibuja el motor real sino una «vista espejo»: los mismos datos con las coordenadas giradas 180° alrededor
// del centro del campo (x → FIELD_W − x, y → FIELD_H − y), las direcciones invertidas y los bandos intercambiados (el suyo
// pasa a ser el 0). Así el renderer y el HUD, que piensan en «bando 0 = yo, abajo», funcionan sin cambios y cualquier
// desplazamiento visual (vida encima de la tropa, números de daño…) cae en su sitio.
// Solo lectura: la vista nunca escribe en el motor (las escrituras pasan tal cual, y el renderer no escribe coordenadas).
// Con viewSide 0 no se usa: el combate de un jugador dibuja el motor real exactamente igual que antes.
import { FIELD_W, FIELD_H } from './arenaLayout.js';

const X_KEYS = new Set(['x', 'px', 'fromX', 'toX', 'tx', 'homeX', 'sx', 'ix', 'cx', 'targetX', 'lastX', 'startX', 'endX']);
const Y_KEYS = new Set(['y', 'py', 'fromY', 'toY', 'ty', 'homeY', 'sy', 'iy', 'cy', 'targetY', 'lastY', 'startY', 'endY']);
const NEG_KEYS = new Set(['dirX', 'dirY', 'vx', 'vy', 'dx', 'dy', 'nx', 'ny']);
const SIDE_KEYS = new Set(['side', 'sourceSide', 'winner']);
const SWAP_ARRAYS = new Set(['players', 'score']);

const isPlain = (v) => {
  if (!v || typeof v !== 'object') return false;
  if (Array.isArray(v)) return true;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};
// Objetos «del mundo» (entidades, proyectiles, zonas, jugadores, marcador…). Las definiciones de contenido (def, stats…) no
// tienen coordenadas ni bando y se devuelven tal cual (así siguen siendo === a las de content).
const isWorld = (o) => Array.isArray(o) || 'x' in o || 'fromX' in o || 'x0' in o || 'side' in o || 'score' in o || 'players' in o || 'elixir' in o;

/** Coordenadas de la vista ↔ coordenadas reales (la transformación es su propia inversa). */
export const mirrorX = (x) => FIELD_W - x;
export const mirrorY = (y) => FIELD_H - y;
export const mirrorPoint = (x, y) => ({ x: FIELD_W - x, y: FIELD_H - y });
export const viewSideOf = (side, mySide) => (side === 0 || side === 1 ? (mySide === 1 ? 1 - side : side) : side);

export function createMirrorView(engine) {
  const cache = new WeakMap();
  const swapCache = new WeakMap();

  function wrapValue(v, force = false) {
    if (!isPlain(v)) return v;
    if (!force && !isWorld(v)) return v;
    let p = cache.get(v);
    if (!p) { p = new Proxy(v, handler); cache.set(v, p); }
    return p;
  }
  // Array por bando [a, b] → [b, a] (jugadores, marcador).
  function swapped(arr) {
    if (!Array.isArray(arr) || arr.length !== 2) return wrapValue(arr);
    let p = swapCache.get(arr);
    if (!p) {
      p = new Proxy(arr, {
        get(t, k) {
          if (k === '0') return wrapValue(t[1]);
          if (k === '1') return wrapValue(t[0]);
          if (k === Symbol.iterator) return function* it() { yield wrapValue(t[1]); yield wrapValue(t[0]); };
          const v = Reflect.get(t, k);
          if (typeof v === 'function') return (...a) => Array.prototype[k]?.apply([wrapValue(t[1]), wrapValue(t[0])], a) ?? v.apply(t, a);
          return v;
        },
      });
      swapCache.set(arr, p);
    }
    return p;
  }
  const handler = {
    get(t, k, r) {
      const v = Reflect.get(t, k, r);
      if (typeof k !== 'string') return v;
      if (typeof v === 'number') {
        if (X_KEYS.has(k)) return FIELD_W - v;
        if (Y_KEYS.has(k)) return FIELD_H - v;
        if (k === 'x0') return Number.isFinite(t.x1) ? FIELD_W - t.x1 : FIELD_W - v;
        if (k === 'x1') return Number.isFinite(t.x0) ? FIELD_W - t.x0 : FIELD_W - v;
        if (k === 'y0') return Number.isFinite(t.y1) ? FIELD_H - t.y1 : FIELD_H - v;
        if (k === 'y1') return Number.isFinite(t.y0) ? FIELD_H - t.y0 : FIELD_H - v;
        if (NEG_KEYS.has(k)) return -v;
        if (SIDE_KEYS.has(k) && (v === 0 || v === 1)) return 1 - v;
        return v;
      }
      if (k === 'destroyed' && v && typeof v === 'object' && !Array.isArray(v)) return { ...v, left: !!v.right, right: !!v.left };
      if (SWAP_ARRAYS.has(k) && Array.isArray(v)) return swapped(v);
      if (Array.isArray(t) && /^\d+$/.test(k)) return wrapValue(v, Array.isArray(v));
      return wrapValue(v, Array.isArray(v));
    },
    getOwnPropertyDescriptor(t, k) {
      const d = Reflect.getOwnPropertyDescriptor(t, k);
      if (d && 'value' in d) d.value = handler.get(t, k, t);
      return d;
    },
  };

  const state = engine.state;
  const vstate = wrapValue(state, true);
  const listeners = new Map();
  const view = {
    real: engine,
    get state() { return engine.state === state ? vstate : wrapValue(engine.state, true); },
    get alpha() { return engine.alpha; },
    get content() { return engine.content; },
    /** Eventos con la carga útil vista desde el otro lado (bandos y coordenadas). */
    on(evt, fn) {
      const w = (e) => fn(e && typeof e === 'object' ? wrapValue(e, true) : e);
      listeners.set(fn, w);
      return engine.on(evt, w);
    },
    off(evt, fn) { const w = listeners.get(fn); if (w && engine.off) engine.off(evt, w); },
    wrap: (o) => wrapValue(o, true),
  };
  return view;
}

// =====================================================================================================================
// 2 VS 2 (design/two_v_two/ARCHITECTURE.md §3.4): vista de un ASIENTO. Los cuatro clientes simulan el mismo motor con
// asientos (state.seats); cada niño lo dibuja «desde su silla»:
//   - su equipo abajo: si su bando es el 1, el campo se gira con la misma vista espejo de arriba (createMirrorView);
//   - state.players[0] = MI BANDO fundido con MI ASIENTO (elixir, hand, queue, deck y contadores salen del asiento; coronas,
//     torres caídas y nombre, del bando) y state.players[1] = el bando rival. Así el HUD y el renderer, que piensan en
//     «players[0] = yo», siguen funcionando sin cambios de lógica;
//   - view.team = { me, mate, rivals: [a, b] } (índices de asiento) y view.roleOf(x) → 'me' | 'mate' | 'team' | 'rival'
//     para una entidad, proyectil, zona o evento de la vista (o un índice de asiento). 'team' = de mi equipo sin dueño.
// Solo lectura, como la vista espejo. createMirrorView no cambia.
// =====================================================================================================================
const SEAT_OWN_KEYS = new Set(['seat', 'elixir', 'hand', 'queue', 'deck', 'elixirMult', 'cardsPlayed', 'unitsDeployed', 'elixirSpent', 'elixirPumped', 'active', 'leftAt', 'leftWhy']);

export function createSeatView(engine, seat) {
  const seats0 = engine.state?.seats;
  if (!Array.isArray(seats0) || !seats0[seat]) throw new Error('asiento no válido');
  const mySide = seats0[seat].side;
  const mirrored = mySide === 1;
  const base = mirrored ? createMirrorView(engine) : null;
  const viewState = () => (base ? base.state : engine.state);
  const mate = seats0.find((s) => s.side === mySide && s.seat !== seat)?.seat ?? null;
  const rivals = seats0.filter((s) => s.side !== mySide).map((s) => s.seat);
  const team = { me: seat, mate, rivals };

  // «Yo»: mi asiento por delante y, para lo que es del equipo, mi bando (ya girado si hace falta). El bando visto es el 0.
  const me = new Proxy({}, {
    get(_t, k) {
      if (k === 'side') return 0;
      const s = engine.state.seats?.[seat];
      if (s && SEAT_OWN_KEYS.has(k)) return s[k];
      if (k === 'name') return s?.name;
      if (k === 'teamName') return viewState().players[0].name;
      return viewState().players[0][k];
    },
    has(_t, k) { return SEAT_OWN_KEYS.has(k) || k in engine.state.players[mySide]; },
    ownKeys() { return [...new Set([...Reflect.ownKeys(engine.state.players[mySide]), ...SEAT_OWN_KEYS])]; },
    getOwnPropertyDescriptor(t, k) { return { value: this.get(t, k), enumerable: true, configurable: true, writable: false }; },
    set() { return false; },
  });
  const players = new Proxy([], {
    get(_t, k) {
      if (k === '0') return me;
      if (k === '1') return viewState().players[1];
      if (k === 'length') return 2;
      if (k === Symbol.iterator) return function* it() { yield me; yield viewState().players[1]; };
      const v = Array.prototype[k];
      return typeof v === 'function' ? (...a) => v.apply([me, viewState().players[1]], a) : undefined;
    },
  });
  const state = new Proxy({}, {
    get(_t, k) { return k === 'players' ? players : viewState()[k]; },
    has(_t, k) { return k in engine.state; },
    ownKeys() { return Reflect.ownKeys(engine.state); },
    getOwnPropertyDescriptor(t, k) { return k in engine.state ? { value: this.get(t, k), enumerable: true, configurable: true, writable: false } : undefined; },
    set() { return false; },
  });

  const roleOfSeat = (i) => (i === seat ? 'me' : i === mate ? 'mate' : rivals.includes(i) ? 'rival' : null);
  /** Rol de un asiento (número) o de algo de la vista: entidad, proyectil, zona o evento ({ seat } o { unit }). */
  function roleOf(x) {
    if (typeof x === 'number') return roleOfSeat(x) || 'rival';
    if (!x || typeof x !== 'object') return 'rival';
    if (Number.isInteger(x.seat)) return roleOfSeat(x.seat) || 'rival';
    if (x.unit && typeof x.unit === 'object' && x.side == null) return roleOf(x.unit);
    return x.side === 0 ? 'team' : 'rival';   // en la vista, el bando 0 siempre es el mío
  }

  const listeners = new Map();
  return {
    real: engine, seat, side: mySide, mirrored, team, roleOf,
    get state() { return state; },
    get alpha() { return engine.alpha; },
    get content() { return engine.content; },
    /** Eventos vistos desde mi silla (bandos y coordenadas girados si mi bando es el 1). El rol: view.roleOf(evento). */
    on(evt, fn) {
      if (base) return base.on(evt, fn);
      listeners.set(fn, fn);
      return engine.on(evt, fn);
    },
    off(evt, fn) { if (base) base.off(evt, fn); else if (engine.off) engine.off(evt, fn); },
    wrap: (o) => (base ? base.wrap(o) : o),
    /** Coordenadas de la vista → reales (para enviar un despliegue). */
    toReal: (x, y) => (mirrored ? { x: FIELD_W - x, y: FIELD_H - y } : { x, y }),
  };
}
