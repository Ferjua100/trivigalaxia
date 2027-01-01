// Lo que ha cambiado en una casa, y nada más: es lo que viaja al guardar. Así, si su dueño y el profe tocan cosas distintas a la vez, no se pisan. Sin DOM: el servidor usa lo mismo.
//   diferencia(antes, ahora) → [{ piso, pon: [cosas nuevas o cambiadas], quita: [n], orden: [n…] si ha cambiado, papel, suelo, luz, ventana }] y, si toca, { obras }
//   aplica(datos, cambios) → los datos con esos cambios encima. No comprueba nada: eso es de planeta/comprobar.js, que va antes y después.
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), SUELTOS = ['papel', 'suelo', 'luz', 'ventana'];
export function diferencia(antes, ahora) {
  const l = []; if (!!antes?.obras !== !!ahora.obras) l.push({ obras: ahora.obras ? 1 : 0 });
  ahora.habitaciones.forEach((h, piso) => {
    const v = antes?.habitaciones?.[piso], c = { piso }, era = new Map((v?.cosas ?? []).map((x) => [x.n, x])), es = new Set(h.cosas.map((x) => x.n));
    for (const k of SUELTOS) if (!igual(v?.[k], h[k])) c[k] = h[k] ?? null;
    const pon = h.cosas.filter((x) => !igual(era.get(x.n), x)), quita = [...era.keys()].filter((n) => !es.has(n)), orden = h.cosas.map((x) => x.n), natural = [...(v?.cosas ?? []).map((x) => x.n).filter((n) => es.has(n)), ...orden.filter((n) => !era.has(n))];
    if (pon.length) c.pon = pon; if (quita.length) c.quita = quita; if (!igual(orden, natural)) c.orden = orden; if (Object.keys(c).length > 1) l.push(c);
  });
  return l;
}
export function aplica(datos, cambios) {
  const d = structuredClone(datos ?? { obras: 0, habitaciones: [] });
  for (const c of cambios) {
    if (c.piso === undefined) { if ('obras' in c) d.obras = c.obras; continue; } const h = (d.habitaciones[c.piso] ??= { cosas: [] });
    for (const k of SUELTOS) if (k in c) { if (c[k] === null) delete h[k]; else h[k] = c[k]; }
    if (c.quita) { const f = new Set(c.quita); h.cosas = h.cosas.filter((x) => !f.has(x.n)); } for (const x of c.pon ?? []) { const i = h.cosas.findIndex((y) => y.n === x.n); if (i < 0) h.cosas.push(structuredClone(x)); else h.cosas[i] = structuredClone(x); }
    if (c.orden) { const p = new Map(c.orden.map((n, i) => [n, i])); h.cosas = h.cosas.map((x, i) => [x, p.get(x.n) ?? 1e6 + i]).sort((a, b) => a[1] - b[1]).map(([x]) => x); }
    // Si otra persona ha quitado el mueble que la llevaba, la cosa baja al suelo: nada se pierde
    const hay = new Set(h.cosas.map((x) => x.n)); for (const x of h.cosas) if (x.en && !hay.has(x.en)) { delete x.en; Object.assign(x, { d: 'encima', x: 500, y: 560 }); }
  }
  return d;
}
