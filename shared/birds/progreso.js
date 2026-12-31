// Multiplica Birds · PROGRESO: qué está abierto, qué multiplicaciones pueden salir en un nivel y cómo se corrigen. Lo usa el servidor para no pagar
// lo que no puede ser. Son las mismas reglas del juego (ui/MapProgress.js, progression/Endgame.js y questions/QuestionGenerator.js), sin su partida guardada.
// `estrellas`: { [id de nivel]: 1-3 } de lo superado. Ganar da siempre una al menos, así que tener estrellas es haberlo superado.
import { DESAFIOS, GUARIDAS, LEGENDARIOS, MUNDOS, NIVELES, mundoPorId, nivelPorId } from './niveles.js';

const hecho = (estrellas, id) => (Object.hasOwn(estrellas, id) ? Number(estrellas[id]) : 0) > 0;
/** Las que abren mundos: campaña y secretos. Las de los ascendidos van aparte. */
export const totalEstrellas = (estrellas) => NIVELES.reduce((n, l) => n + (l.clase !== 'ascendido' && hecho(estrellas, l.id) ? Math.min(3, estrellas[l.id]) : 0), 0);
export const mundoCompleto = (mundo, estrellas) => hecho(estrellas, mundoPorId(mundo)?.final ?? '');
export const mundosCompletos = (estrellas) => MUNDOS.filter((m) => mundoCompleto(m.id, estrellas)).map((m) => m.id);
export function mundoAbierto(mundo, estrellas) {
  const m = mundoPorId(mundo);
  if (!m) return false;
  if (m.id === 1 || mundoCompleto(m.id - 1, estrellas)) return true;
  if (NIVELES.some((l) => l.mundo === m.id && l.clase === 'campana' && hecho(estrellas, l.id))) return true;
  return m.trasMundo ? false : totalEstrellas(estrellas) >= m.estrellas;
}
/**
 * ¿Podía jugarlo? De los secretos solo se puede saber que su mundo está abierto: el secreto se descubre en el navegador.
 * Los niveles opcionales no cierran el paso a los siguientes.
 */
export function nivelAbierto(id, estrellas) {
  const l = nivelPorId(id);
  if (!l) return false;
  if (hecho(estrellas, id)) return true;
  if (l.clase === 'secreto') return mundoAbierto(l.mundo, estrellas);
  if (l.clase === 'ascendido' ? !mundoCompleto(l.mundo, estrellas) : !mundoAbierto(l.mundo, estrellas)) return false;
  const anteriores = NIVELES.filter((x) => x.mundo === l.mundo && x.clase === l.clase), i = anteriores.indexOf(l);
  const previo = anteriores.slice(0, i).findLast((x) => !x.opcional);
  return !previo || hecho(estrellas, previo.id);
}
/** `ganados`: { [id de desafío]: medalla 1-3 }. Los legendarios se abren al completar el mundo 8; cada guarida, al completar el suyo. */
export function retoAbierto(id, estrellas, ganados = {}) {
  const d = DESAFIOS.find((x) => x.id === id);
  if (d) return !d.tras || hecho(ganados, d.tras);
  const g = GUARIDAS.find((x) => x.id === id);
  return g ? mundoCompleto(g.trasMundo, estrellas) : LEGENDARIOS.some((x) => x.id === id) && mundoCompleto(8, estrellas);
}

// ---------- Multiplicaciones ----------
export const DIFICULTADES = Object.freeze(['facil', 'medio', 'dificil', 'experto']);
/** Pájaros que pueden llegar sin estar en el nivel: el Fénix, el de ánimo, la ayuda comprada y los de las sorpresas. */
export const PAJAROS_DE_MAS = 6;
/** Más respuestas que estas no las da nadie en una partida. */
export const MAX_RESPUESTAS = 400;
const hasta = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);

/** Las tablas y el otro número que pueden salir en ese nivel. Sin nivel (retos, Torre, Supervivencia), las suyas o todas. */
export function preguntasDe({ tablas = hasta(1, 12), factor = [] } = {}, { dificultad = 'facil', tabla = 10 } = {}) {
  const max = Number(tabla) === 12 ? 12 : 10, mayor = Math.max(...tablas), dificil = dificultad === 'dificil' || dificultad === 'experto';
  const repaso = dificultad === 'medio' ? hasta(2, mayor - 1) : dificil ? hasta(2, Math.max(max, mayor)) : [];
  const [menor, alto] = factor, tope = dificil ? max : 10;
  return { tablas: [...new Set([...tablas, ...repaso])], de: menor ?? (dificil ? 2 : 1), a: alto == null || (dificultad === 'facil' && alto > tope) ? tope : alto };
}
/** Las 12 × 12 multiplicaciones, en cualquier orden: ¿podía salir a × b? */
export function podiaSalir(a, b, preguntas) {
  const { tablas, de, a: hastaB } = preguntas, vale = (t, x) => tablas.includes(t) && x >= de && x <= hastaB;
  return Number.isInteger(a) && Number.isInteger(b) && (vale(a, b) || vale(b, a));
}
/**
 * Corrige lo contestado. Cada respuesta: { a, b, dicho, falta?: 'a' | 'b', candado?: true }. Con `falta`, la pregunta era «7 × ? = 56» y `dicho` es ese número.
 * `candado`: las de abrir un cofre escondido. Se corrigen y las ve el profe, pero no hay un pájaro detrás de cada una: ni pagan ni abren candados.
 * @returns {{ vale: boolean, bien: number, mal: number, lista: { a, b, ok, candado }[] }} `vale` false: lo mandado no puede ser de ese nivel; no se paga nada
 */
export function corregir(respuestas, nivel, ajustes = {}) {
  const no = { vale: false, bien: 0, mal: 0, lista: [] };
  if (!Array.isArray(respuestas) || respuestas.length > MAX_RESPUESTAS || (ajustes.dificultad !== undefined && !DIFICULTADES.includes(ajustes.dificultad))) return no;
  const preguntas = preguntasDe(nivel, ajustes), lista = [];
  for (const r of respuestas) {
    if (!podiaSalir(r?.a, r?.b, preguntas) || (r.falta !== undefined && r.falta !== 'a' && r.falta !== 'b')) return no;
    lista.push({ a: r.a, b: r.b, ok: r.dicho === (r.falta ? r[r.falta] : r.a * r.b), candado: r.candado === true });
  }
  const suyas = lista.filter((r) => !r.candado), bien = suyas.filter((r) => r.ok).length;
  if (nivel?.pajaros && bien > nivel.pajaros + (nivel.refuerzos ?? 0) + PAJAROS_DE_MAS) return no;
  return { vale: true, bien, mal: suyas.length - bien, lista };
}

export const DOMINAR = Object.freeze({ respuestas: 20, bien: 18 });
/** Tabla dominada: 18 bien de las últimas 20 de esa tabla. `ultimas`: aciertos (true o false), la más reciente al final. Una vez dominada no se pierde. */
export const tablaDominada = (ultimas) => ultimas.length >= DOMINAR.respuestas && ultimas.slice(-DOMINAR.respuestas).filter((x) => x === true).length >= DOMINAR.bien;
