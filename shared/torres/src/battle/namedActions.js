// Acciones con nombre (design/online/ARCHITECTURE.md §7.3): sustituyen a las funciones (closures) que antes se guardaban en
// el estado del combate (acciones programadas, golpes de proyectil, zonas). Así el estado es solo datos y se puede guardar
// en una instantánea y restaurar (partidas online). Los argumentos son datos (números, objetos, referencias a entidades o a
// definiciones del contenido); el serializador del motor conserva las referencias compartidas.
//
// fn(eng, args, ...extra) — extra: el proyectil (golpes), la zona (ticks de zona) o el enemigo y la zona (onEnemy).
const NAMED = new Map();

export function registerNamed(name, fn) {
  if (typeof fn !== 'function') throw new Error(`registerNamed: ${name} no es una función`);
  NAMED.set(name, fn);
  return name;
}
export function getNamed(name) { return NAMED.get(name) || null; }
export function runNamed(ref, eng, ...extra) {
  if (!ref) return undefined;
  if (typeof ref === 'function') return ref(...extra);
  const fn = NAMED.get(ref.name);
  if (!fn) throw new Error(`acción desconocida: ${ref.name}`);
  return fn(eng, ref.args || {}, ...extra);
}
