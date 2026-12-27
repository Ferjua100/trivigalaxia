// El orden en que salen las tarjetas de unir y de ordenar (docs/FORMATOS.md §3). Módulo puro: lo usan el servidor, al servir una pregunta, y el editor del
// profe, en «Probar paquete» y la vista previa. Va en su archivo para que lo encuentre también una pestaña abierta con la versión anterior.

/**
 * En qué orden salen las tarjetas de unir y de ordenar. Nunca ya resueltas: al ordenar, no salen en su orden; al unir, como mucho una enfrente de su pareja.
 * @param {'match'|'order'} t  @param {number} size cuántas parejas o tarjetas  @param {(list: number[]) => number[]} shuffle devuelve una copia barajada
 * @returns {{ left: number[], right: number[] }|number[]} índices originales por posición ('match': uno por columna)
 */
export function cardOrder(t, size, shuffle) {
  const sorted = Array.from({ length: size }, (_, i) => i), first = t === 'match' ? shuffle(sorted) : sorted;
  let other = [...first.slice(1), first[0]]; // por si el azar no da con uno
  for (let tries = 0; tries < 40; tries += 1) {
    const order = shuffle(sorted), same = order.filter((original, at) => original === first[at]).length;
    if (t === 'match' ? same <= 1 : same < size) { other = order; break; }
  }
  return t === 'match' ? { left: first, right: other } : other;
}
