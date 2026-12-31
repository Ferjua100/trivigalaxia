// Torres · LA OPERACIÓN de una carta: la cuenta, cuatro respuestas y su corrección (docs/TORRES.md §3.3).
//
//   const { pedir, contestar } = crearPreguntas({ curso, semilla })
//   await pedir({ motivo, carta })  → { id, texto, opciones, segundos }     sin la respuesta
//   await contestar(id, valor)      → { bien, resultado, truco }            valor: una de las opciones, o null si se acaba el tiempo
//
// Las cuentas son las de los demás juegos (shared/clasicos/calculo.js): las de su curso, y un paso más fáciles o más difíciles según vaya acertando.
// Es el ÚNICO archivo del juego que lo importa. Solo en la entrega 1, que no da premios; en la siguiente corrige el servidor y este archivo deja de viajar.
import { check, makeOp, nextStep, startTrack, trick } from '../clasicos/calculo.js';
import { cursoDe } from './contrato.js';

const SIN_REPETIR = 12;

/** Azar que se repite: mulberry32. */
function azarDe(semilla) {
  let s = semilla >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function barajar(lista, rnd) { const l = [...lista]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }

/** Los fallos de verdad: una tabla al lado, una decena de más o de menos, no llevarse una, sumar en vez de restar… Del más propio de esa cuenta al más corriente. */
function fallos({ skill, kind, a, b, args = [], form, result: r }) {
  switch (skill) {
    case 'tablas': return [a * (b + 1), a * (b - 1), (a + 1) * b, (a - 1) * b, r + 10, r - 10];
    case 'division': return [r + 1, r - 1, r + 2, r - 2];
    case 'suma': return [...((a % 10) + (b % 10) >= 10 ? [r - 10] : [r + 10]), r + 1, r - 1, r - 10, r + 10];
    case 'resta': return [...(a % 10 < b % 10 ? [r + 10, Math.floor(a / 10) * 10 - Math.floor(b / 10) * 10 + (b % 10) - (a % 10)] : [r - 10]), r + 1, r - 1, r + 10, r - 10];
    case 'dobles': return [r + 2, r - 2, ...(a % 10 >= 5 ? [r - 10] : [r + 10]), r + 10, r - 10];
    case 'mitades': return [r + 5, r - 5, r + 1, r - 1, r + 10, r - 10];
    case 'decenas': return kind === 'division' ? [r + 10, r - 10, r + 20, r - 20] : [a * (b + 1), a * (b - 1), (a + 10) * b, (a - 10) * b];
    case 'largas': return kind === 'division' ? [r + 1, r - 1, r + 10, r - 10, r + 2] : [r + a, r - a, r + 10, r - 10, r + b, r - b];
    case 'cuadrados': return [(args[0] + 1) ** 2, (args[0] - 1) ** 2, args[0] * 2, r + 10, r - 10];
    case 'combinadas': return [...(form === 'addMul' ? [(args[0] + args[1]) * args[2]] : form === 'parMul' ? [args[0] + args[1] * args[2]] : []), r + (args[2] ?? 2), r - (args[2] ?? 2), r + 10, r - 10, r + 1, r - 1];
    default: return [r * 2, r + 5, r - 5, r + 1, r - 1, r + 10, r - 10];
  }
}

/** Tres falsas creíbles: enteras, distintas, nunca negativas ni lejísimos. Unas veces la buena es la más pequeña y otras la más grande: por el sitio no se saca. */
export function falsas(op, rnd) {
  const r = op.result, paso = r % 10 === 0 && (op.skill === 'decenas' ? r >= 20 : r >= 40) && [op.a, op.b].some((n) => n >= 10 && n % 10 === 0) ? 10 : 1, por = op.skill === 'tablas' || op.skill === 'largas';
  const lejos = por ? Math.max(10, r * 0.4, paso * 2) : r <= 20 && paso === 1 ? 5 : Math.max(12 * paso, r * 0.4);
  const vale = (n) => Number.isInteger(n) && n !== r && n >= (r > 1 ? 1 : 0) && Math.abs(n - r) <= lejos && (paso === 1 || n % 10 === 0);
  const relleno = [1, -1, 2, -2, 3, -3, 10, -10, 4, -4, 5].map((d) => r + d * paso);
  const todas = [...new Set([...barajar(fallos(op).slice(0, 4), rnd), ...fallos(op).slice(4), ...relleno].filter(vale))];
  const menores = todas.filter((n) => n < r), mayores = todas.filter((n) => n > r);
  const debajo = Math.min(menores.length, Math.max(Math.floor(rnd() * 4), 3 - mayores.length));
  return [...menores.slice(0, debajo), ...mayores.slice(0, 3 - debajo)];
}

export function crearPreguntas({ curso, semilla = 0 } = {}) {
  const rnd = azarDe(semilla ^ 0x7042e5), nivel = cursoDe(curso), dadas = new Map(), ultimas = [];
  let ritmo = startTrack(nivel), n = 0;
  return {
    async pedir() {
      const op = makeOp({ n: Math.floor(rnd() * 10), level: ritmo.level, step: ritmo.step, avoid: ultimas }, rnd), id = `op${++n}`;
      ultimas.push(op.key); if (ultimas.length > SIN_REPETIR) ultimas.shift();
      dadas.set(id, { op, hecho: null });
      return { id, texto: op.text, opciones: barajar([op.result, ...falsas(op, rnd)], rnd), segundos: op.seconds };
    },
    async contestar(id, valor) {
      const p = dadas.get(id);
      if (!p) throw new Error('esa operación no existe');
      if (!p.hecho) {
        const bien = valor != null && check(p.op, valor);
        p.hecho = { bien, resultado: p.op.result, truco: bien ? null : trick(p.op) || null };
        ritmo = nextStep(ritmo, bien);
      }
      return { ...p.hecho };
    },
  };
}
