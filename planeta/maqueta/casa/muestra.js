// Para la muestra: junta la casa con la gente y los datos inventados. Lo usa la página suelta de esta carpeta (index.html) y le vale tal cual a la grande:
//   const V = visitador({ casa: K, clase: vecinos, yo: { apodo, cara, casa, mascota, vida }, … });   V.abre('NoraLuna') · V.abre('Leo_10') · V.abre('Leo_10', { profe: true })
import { COPAS, casaDentro, laMia, loMio } from './clase.js';
import { todos } from './piezas.js';
/** `mias`: null si aún no la ha estrenado. donde(apodo): de qué sitio de la página sale la puerta. detalles(apodo): lo que hay en su corcho. mas: lo que se quiera pasar tal cual a entra(). */
export function visitador({ casa, clase, yo, mias = laMia(), habitaciones = () => 1, tengo = () => loMio(), donde = () => null, detalles = () => ['flor', 'sol'], alDetalle = () => {}, alPersona = () => {}, alSalir = () => {}, mas = () => ({}) }) {
  let datos = mias; const deHoy = !mias; const dejados = new Map(), lleva = new Map(todos().map((m, i) => [m.id, .12 + ((i * 37) % 80) / 100])), abre = (apodo = yo.apodo, op = {}) => {
    const mia = apodo === yo.apodo, i = clase.findIndex((g) => g.apodo === apodo), g = mia ? yo : clase[i], n = habitaciones(); if (!g) return Promise.resolve(false); const suyo = mia ? datos : casaDentro(g, i, n);
    return casa.entra({ apodo: g.apodo, cara: g.cara, casa: g.casa, mascota: g.mascota, vida: g.vida }, { mia: mia && !op.profe, profe: !!op.profe, yo, habitaciones: n, desde: donde(apodo), copas: COPAS[apodo] ?? [], deEstaClase: true, tengo: tengo(), lleva: (id) => lleva.get(id) ?? .4, clase: clase.filter((q) => q.apodo !== yo.apodo).map(({ apodo: a, cara }) => ({ apodo: a, cara })), detalles: mia && !deHoy ? detalles(apodo) : [], dejado: dejados.get(apodo) ?? null, leer: () => suyo, guardar: (d) => { if (mia) datos = d; else Object.assign(suyo, d); }, alDetalle: (id) => { dejados.set(apodo, id); alDetalle(apodo, id); }, alPersona: (c) => { Object.assign(yo, c); alPersona(c); }, alMia: () => abre(), alOtra: (a) => abre(a ?? siguiente(apodo), op), alSalir: () => alSalir(apodo), ...mas(apodo), ...op });
  }, siguiente = (a) => { const l = clase.filter((g) => g.apodo !== yo.apodo), i = l.findIndex((g) => g.apodo === a); return l[(i + 1) % l.length].apodo; };
  return { abre, get datos() { return datos; } };
}
