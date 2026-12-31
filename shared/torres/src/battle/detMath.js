// Matemáticas deterministas para el combate ONLINE (design/online/ARCHITECTURE.md §8).
//
// Math.sin/cos/atan2/pow/hypot NO están fijadas por el estándar: cada navegador (V8, SpiderMonkey, JavaScriptCore) puede
// dar un resultado distinto en el último bit. En una partida en red los dos clientes simulan el mismo motor, así que una
// diferencia mínima acabaría separando las dos partidas. Aquí están versiones hechas SOLO con operaciones IEEE exactas
// (+ − × ÷, sqrt, round), que dan los mismos bits en cualquier motor.
//
// `M` es lo que usa el código de simulación (M.hypot, M.sin…). Por defecto apunta a las funciones nativas de Math, así que
// el combate de un jugador es idéntico bit a bit al de siempre (balance_sim cf9eef0e). Las pantallas online llaman a
// setDeterministicMath(true) justo antes de crear el motor y a setDeterministicMath(false) al salir.
// Decisión documentada en ARCHITECTURE.md §8.3: el cambio incondicional altera el hash de balance_sim, por eso es un
// interruptor; la suma de control + instantánea (§7) recupera cualquier diferencia que quedara.

const NATIVE = { hypot: Math.hypot, sin: Math.sin, cos: Math.cos, atan2: Math.atan2, pow: Math.pow };

// ---------------------------------------------------------------- sin / cos (núcleos de fdlibm, reducción Cody-Waite)
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
const INV_PIO2 = 6.36619772367581382433e-01;
const PIO2_1 = 1.57079632673412561417e+00, PIO2_1T = 6.07710050650619224932e-11;
const PIO2_2 = 6.07710050630396597660e-11, PIO2_2T = 2.02226624879595063154e-21;

function kSin(x, y) {
  const z = x * x; const v = z * x;
  const r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return x - ((z * (0.5 * y - v * r) - y) - v * S1);
}
function kCos(x, y) {
  const z = x * x;
  const r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  const hz = 0.5 * z; const w = 1.0 - hz;
  return w + (((1.0 - w) - hz) + (z * r - x * y));
}
// x = n·π/2 + (y0 + y1), |y0 + y1| <= ~π/4. Válida para |x| < 2^19·π/2 (de sobra en el campo: ángulos pequeños).
function reduce(x) {
  const n = Math.round(x * INV_PIO2);
  let r = x - n * PIO2_1; let w = n * PIO2_1T;
  // Segunda vuelta (como fdlibm) para perder menos precisión.
  const t = r; w = n * PIO2_2; r = t - w; w = n * PIO2_2T - ((t - r) - w);
  const y0 = r - w; const y1 = (r - y0) - w;
  return [n, y0, y1];
}
export function detSin(x) {
  if (!Number.isFinite(x)) return NaN;
  if (Math.abs(x) <= 0.7853981633974483) return kSin(x, 0);
  if (Math.abs(x) > 8.2e5) return NaN;   // nunca en la simulación; fuera de rango de la reducción simple
  const [n, y0, y1] = reduce(x);
  switch (((n % 4) + 4) % 4) {
    case 0: return kSin(y0, y1);
    case 1: return kCos(y0, y1);
    case 2: return -kSin(y0, y1);
    default: return -kCos(y0, y1);
  }
}
export function detCos(x) {
  if (!Number.isFinite(x)) return NaN;
  if (Math.abs(x) <= 0.7853981633974483) return kCos(x, 0);
  if (Math.abs(x) > 8.2e5) return NaN;
  const [n, y0, y1] = reduce(x);
  switch (((n % 4) + 4) % 4) {
    case 0: return kCos(y0, y1);
    case 1: return -kSin(y0, y1);
    case 2: return -kCos(y0, y1);
    default: return kSin(y0, y1);
  }
}

// ---------------------------------------------------------------- atan / atan2 (fdlibm)
const ATANHI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const ATANLO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01,
  9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02,
  4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02];
const PI = 3.14159265358979311600e+00; const PI_LO = 1.2246467991473531772e-16; const PIO2 = 1.57079632679489655800e+00;

export function detAtan(x0) {
  if (Number.isNaN(x0)) return NaN;
  const neg = x0 < 0 || Object.is(x0, -0);
  let x = Math.abs(x0);
  if (x >= 7.37869762948382064640e+19) return neg ? -(ATANHI[3] + ATANLO[3]) : ATANHI[3] + ATANLO[3];
  let id;
  if (x < 0.4375) {
    if (x < 1e-29) return x0;
    id = -1;
  } else if (x < 1.1875) {
    if (x < 0.6875) { id = 0; x = (2.0 * x - 1.0) / (2.0 + x); } else { id = 1; x = (x - 1.0) / (x + 1.0); }
  } else if (x < 2.4375) { id = 2; x = (x - 1.5) / (1.0 + 1.5 * x); } else { id = 3; x = -1.0 / x; }
  const z = x * x; const w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  if (id < 0) { const r = x - x * (s1 + s2); return neg ? -r : r; }
  const r = ATANHI[id] - ((x * (s1 + s2) - ATANLO[id]) - x);
  return neg ? -r : r;
}
export function detAtan2(y, x) {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  if (x === 1) return detAtan(y);
  const yNeg = y < 0 || Object.is(y, -0); const xNeg = x < 0 || Object.is(x, -0);
  const m = (yNeg ? 1 : 0) | (xNeg ? 2 : 0);
  if (y === 0) {
    if (m === 0 || m === 1) return y;          // atan(±0, +x) = ±0
    return m === 2 ? PI : -PI; // atan(+0, -x) = π ; atan(-0, -x) = -π
  }
  if (x === 0) return yNeg ? -PIO2 : PIO2;
  if (!Number.isFinite(x)) {
    if (!Number.isFinite(y)) {
      const v = m === 0 ? PI / 4 : m === 1 ? -PI / 4 : m === 2 ? 3 * PI / 4 : -3 * PI / 4;
      return v;
    }
    return m === 0 ? 0 : m === 1 ? -0 : m === 2 ? PI : -PI;
  }
  if (!Number.isFinite(y)) return yNeg ? -PIO2 : PIO2;
  const z = detAtan(Math.abs(y / x));
  switch (m) {
    case 0: return z;
    case 1: return -z;
    case 2: return PI - (z - PI_LO);
    default: return (z - PI_LO) - PI;
  }
}

// ---------------------------------------------------------------- hypot / pow
export function detHypot(a, b = 0) { return Math.sqrt(a * a + b * b); }
// Solo exponentes enteros (la simulación solo los usa así: multiplicadores de nivel). Orden fijo: cuadrado y multiplicación.
export function detPow(b, e) {
  if (!Number.isInteger(e) || Math.abs(e) > 1e6) {
    if (DET_STRICT) throw new Error(`detPow: exponente no entero ${e}`);
    return NATIVE.pow(b, e);
  }
  let n = Math.abs(e); let r = 1; let x = b;
  while (n > 0) { if (n & 1) r *= x; n = Math.floor(n / 2); if (n > 0) x *= x; }
  return e < 0 ? 1 / r : r;
}
let DET_STRICT = false;
/** Solo tests: detPow con exponente no entero lanza un error. */
export function setDetStrict(on) { DET_STRICT = !!on; }

export const DETERMINISTIC = { hypot: detHypot, sin: detSin, cos: detCos, atan2: detAtan2, pow: detPow };

/** Funciones que usa la simulación. Por defecto, las nativas (un jugador: sin cambios). */
export const M = { ...NATIVE };
let detOn = false;

/** Activa (online) o desactiva (resto) las versiones deterministas. Devuelve el estado anterior. */
export function setDeterministicMath(on) {
  const prev = detOn;
  detOn = !!on;
  Object.assign(M, detOn ? DETERMINISTIC : NATIVE);
  return prev;
}
export function isDeterministicMath() { return detOn; }
