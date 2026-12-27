// Lo que pasa DE VERDAD en cada montaje de Planeta Probeta, sin dibujar nada. Cada función lee los parámetros de su familia, da un error
// que nombra la referencia si no valen y devuelve los datos con los que se dibuja más `texto`, la respuesta en palabras.
// La usan las familias laboratorio-*.mjs (`:resuelto` pinta esto mismo: un dibujo no puede mentir), las pruebas y quien escribe preguntas.
// Regla: si algo depende de más cosas (una llave puede ser de latón o de acero), no se elige: la función se niega y dice por qué.
import { entero, fallo } from './_trazo.mjs';

export const LETRAS = 'ABCDEF';
export const y = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${/^h?i(?!e)/i.test(xs.at(-1)) ? 'e' : 'y'} ${xs.at(-1)}`);
const suma = (xs) => xs.reduce((a, b) => a + b, 0);
/** Quita una palabra del final de los parámetros (`:resuelto`) y dice si estaba. */
const cola = (p, palabra) => (p.at(-1) === palabra ? [p.slice(0, -1), true] : [p, false]);
/** Letras de los que tienen el valor más grande (o más pequeño). */
const mejores = (vs, signo = 1) => { const m = Math.max(...vs.map((v) => v * signo)); return vs.flatMap((v, i) => (Math.abs(v * signo - m) < 1e-9 ? [LETRAS[i]] : [])); };
/** «B, luego A y C»: las letras en orden, juntando los empates. */
export function orden(vs, signo = 1) {
  const g = new Map(); vs.forEach((v, i) => { const k = Math.round(v * 1e6) / 1e6; g.set(k, [...(g.get(k) ?? []), LETRAS[i]]); });
  return [...g].sort((a, b) => signo * (a[0] - b[0])).map(([, l]) => y(l)).join(', luego ');
}
const varios = (fam, params, t, min, max, sep = '+') => { const xs = (t ?? '').split(sep); if (!t || xs.length < min || xs.length > max || xs.some((x) => !x)) fallo(fam, params, `hacen falta de ${min} a ${max} cosas separadas por «${sep}»`); return xs; };
const uno = (fam, params, k, tabla, que) => (Object.hasOwn(tabla, k ?? '') ? tabla[k] : fallo(fam, params, `${que}: no hay «${k ?? ''}». Hay: ${Object.keys(tabla).join(', ')}`));
const num = (fam, params, t, min, max, que) => { const v = entero(t); return v >= min && v <= max ? v : fallo(fam, params, `${que}: un número de ${min} a ${max}`); };

// ---------- Cosas y de qué están hechas ----------
// conduce: ¿deja pasar la corriente de una pila? iman: ¿lo atrae un imán? flota: ¿flota en agua del grifo? null = depende, no se pregunta.
const cosa = (nombre, conduce, iman, flota) => ({ nombre, conduce, iman, flota });
export const COSAS = {
  clavo: cosa('un clavo de hierro', true, true, false), clip: cosa('un clip de acero', true, true, false), tuerca: cosa('una tuerca de hierro', true, true, false), tornillo: cosa('un tornillo de hierro', true, true, false),
  llave: cosa('una llave de metal', true, null, false), moneda: cosa('una moneda', true, null, false), cuchara: cosa('una cuchara de metal', true, null, false), anillo: cosa('un anillo de oro', true, false, false),
  aluminio: cosa('un trozo de papel de aluminio', true, false, null), cobre: cosa('un trozo de cable de cobre', true, false, false), lata: cosa('una lata de aluminio', null, false, null),
  palo: cosa('un palito de madera', false, false, true), tronco: cosa('un tronco muy grande', false, false, true), lapiz: cosa('un lápiz de madera', null, false, true), corcho: cosa('un tapón de corcho', false, false, true),
  goma: cosa('una goma de borrar', false, false, null), regla: cosa('una regla de plástico', false, false, null), boton: cosa('un botón de plástico', false, false, null), tapon: cosa('un tapón de plástico', false, false, true),
  canica: cosa('una canica de cristal', false, false, false), vaso: cosa('un vaso de cristal', false, false, null), piedra: cosa('una piedra', false, false, false), ladrillo: cosa('un ladrillo', false, false, false),
  pluma: cosa('una pluma', false, false, true), hoja: cosa('una hoja de árbol', null, false, true), papel: cosa('una tira de papel', false, false, null), cuerda: cosa('una cuerda', false, false, null), lana: cosa('un ovillo de lana', false, false, null),
  pelota: cosa('una pelota llena de aire', false, false, true), globo: cosa('un globo hinchado', false, false, true), vela: cosa('una vela', false, false, true), hielo: cosa('un cubito de hielo', null, false, true),
  manzana: cosa('una manzana', null, false, true), naranja: cosa('una naranja con piel', null, false, true), 'naranja-pelada': cosa('una naranja pelada', null, false, false), uva: cosa('una uva', null, false, false), patata: cosa('una patata', null, false, false), huevo: cosa('un huevo fresco', null, false, false),
  'bola-plastilina': cosa('una bola de plastilina', false, false, false), 'barco-plastilina': cosa('un barquito de plastilina', false, false, true), barco: cosa('un barquito de madera', false, false, true),
};
const conocida = (fam, params, k, propiedad, por) => { const c = uno(fam, params, k, COSAS, 'objeto'); if (c[propiedad] == null) fallo(fam, params, `«${k}» no se puede usar aquí: ${por}`); return c; };

// ---------- Circuitos ----------
export const PIEZAS_CIRCUITO = {
  bombilla: 'bombilla', motor: 'motor con hélice', timbre: 'timbre', fundida: 'bombilla fundida', abierto: 'interruptor abierto', cerrado: 'interruptor cerrado', corte: 'cable cortado', hueco: 'hueco con «?»', pila: 'otra pila, puesta igual', 'pila-al-reves': 'otra pila, puesta al revés',
};
const GASTA = new Set(['bombilla', 'motor', 'timbre']);
/** `electrico:bombilla+abierto`, `electrico:paralelo:bombilla,bombilla+abierto:cerrado`, con `:luz` al final. `como`: qué pasa si el hueco deja pasar la corriente (true) o no (false). */
export function electrico(params, como = null) {
  const mal = (m) => fallo('electrico', params, m); let [p, luz] = cola(params.split(':'), 'luz');
  const paralelo = p[0] === 'paralelo'; if (paralelo) p = p.slice(1);
  if (!p[0] || p.length > (paralelo ? 2 : 1)) mal('escribe `electrico:pieza+pieza…` o `electrico:paralelo:rama,rama:principal`');
  let l = 0, i = 0;
  const lee = (t, max) => varios('electrico', params, t, 1, max).map((k) => {
    if (!Object.hasOwn(PIEZAS_CIRCUITO, k)) conocida('electrico', params, k, 'conduce', 'según cuál sea, deja pasar la corriente o no');
    const pasa = k === 'hueco' ? como : Object.hasOwn(COSAS, k) ? COSAS[k].conduce : !['abierto', 'corte', 'fundida'].includes(k);
    return { k, pasa, gasta: GASTA.has(k), letra: GASTA.has(k) || k === 'fundida' ? LETRAS[l++] : '', num: k === 'abierto' || k === 'cerrado' ? ++i : 0 };
  });
  const ramas = varios('electrico', params, p[0], paralelo ? 2 : 1, paralelo ? 3 : 1, ',').map((r) => lee(r, paralelo ? 2 : 4)), principal = p[1] ? lee(p[1], 1) : [];
  const todo = [...ramas.flat(), ...principal], receptores = todo.filter((x) => x.letra);
  if (!receptores.length) mal('hace falta al menos una bombilla, un motor o un timbre');
  if (l === 1) receptores[0].letra = ''; if (i === 1) todo.forEach((x) => { x.num = 0; });
  // Una rama solo con cables e interruptores vale si la bombilla está en la parte común y ninguna rama tiene otra (dos interruptores en paralelo: basta con uno).
  const soloMandos = principal.some((x) => x.gasta) && !ramas.flat().some((x) => x.gasta || x.k === 'fundida');
  if (!soloMandos && ramas.some((r) => r.every((x) => ['abierto', 'cerrado', 'pila', 'pila-al-reves'].includes(x.k) || x.pasa) && !r.some((x) => x.gasta))) mal('esa rama es un cortocircuito (cables sin bombilla): no se dibuja');
  if (ramas.some((r) => paralelo && r.some((x) => x.k.startsWith('pila')))) mal('la segunda pila va en la parte principal');
  const pilas = 1 + suma(todo.map((x) => (x.k === 'pila' ? 1 : x.k === 'pila-al-reves' ? -1 : 0)));
  // Ley de Ohm con todas las bombillas iguales (resistencia 1) y pilas iguales (1): el brillo de una bombilla sola con una pila es 1.
  const cerrada = (r) => r.every((x) => x.pasa !== false), R = (r) => r.filter((x) => x.gasta).length, vivas = ramas.filter(cerrada);
  const incognita = todo.some((x) => x.pasa === null), conduce = cerrada(principal) && vivas.length > 0 && pilas !== 0;
  const par = vivas.length ? 1 / suma(vivas.map((r) => 1 / R(r))) : Infinity, I = conduce ? Math.abs(pilas) / (R(principal) + par) : 0;
  for (const r of ramas) { const ir = conduce && cerrada(r) ? (I * par) / R(r) : 0; for (const x of r) x.brillo = x.gasta ? ir ** 2 : 0; }
  for (const x of principal) x.brillo = x.gasta ? I ** 2 : 0;
  if (Math.max(...receptores.map((x) => x.brillo)) > 4.01) mal('con tantas pilas se fundiría: quita una');
  const verbo = { bombilla: ['luce', 'no luce'], motor: ['gira', 'no gira'], timbre: ['suena', 'no suena'], fundida: ['', 'está fundida'] };
  const di = (x) => { const v = verbo[x.k]; const q = x.k === 'bombilla' ? 'la bombilla' : x.k === 'motor' ? 'el motor' : x.k === 'timbre' ? 'el timbre' : 'la bombilla'; return `${q}${x.letra ? ` ${x.letra}` : ''} ${x.brillo > 0 ? `${v[0]}${Math.abs(x.brillo - 1) > 0.01 ? (x.brillo > 1 ? ' con más fuerza que una sola con una pila' : ' con menos fuerza que una sola con una pila') : ''}` : v[1]}`; };
  let texto;
  if (incognita) { const [si, no] = [true, false].map((v) => electrico(params, v).texto); texto = `Depende del hueco. Si se cierra con algo que conduce: ${si}. Si no conduce: ${no}`; } else {
    texto = receptores.map(di).join('; ');
    const on = receptores.filter((x) => x.brillo > 0 && x.k === 'bombilla'); if (on.length > 1) { const bs = on.map((x) => x.brillo); texto += Math.max(...bs) - Math.min(...bs) < 0.01 ? '. Lucen igual' : `. Más brillante: ${y(on.filter((x) => x.brillo > Math.max(...bs) - 0.01).map((x) => x.letra))}`; }
    const por = todo.filter((x) => x.pasa === false).map((x) => PIEZAS_CIRCUITO[x.k]?.replace(/^interruptor abierto$/, `interruptor${x.num ? ` ${x.num}` : ''} abierto`) ?? `${COSAS[x.k].nombre} no conduce`);
    if (por.length) texto += ` (${y(por)})`; if (pilas === 0) texto += ' (las dos pilas empujan una contra otra)';
  }
  return { paralelo, ramas, principal, receptores, pilas, luz, incognita, texto: texto[0].toUpperCase() + texto.slice(1) };
}

// ---------- Imanes ----------
const OTRO = { n: 's', s: 'n' };
/** Pares `ns`/`sn` y `xx` (tapado). `vistos`: lo que se ve en cada hueco (atraen/repelen) cuando hay imanes tapados. Devuelve los polos de verdad. */
function cadenaImanes(fam, params, xs, vistos) {
  const pares = xs.map((k) => (['ns', 'sn', 'xx'].includes(k) ? k : fallo(fam, params, `cada imán es ns, sn o xx (tapado), no «${k}»`)));
  if (!pares.some((k) => k !== 'xx')) fallo(fam, params, 'al menos un imán tiene que enseñar sus polos');
  const verdad = pares.map((k) => (k === 'xx' ? null : k)), tapados = pares.some((k) => k === 'xx');
  if (tapados && vistos.length !== xs.length - 1) fallo(fam, params, `hay imanes tapados: di lo que pasa en cada hueco (${xs.length - 1})`);
  for (let v = 0; v < xs.length; v++) for (let i = 0; i < xs.length - 1; i++) {
    const a = verdad[i], b = verdad[i + 1], s = vistos[i];
    if (tapados && a && !b) { const c = s === 'atraen' ? OTRO[a[1]] : a[1]; verdad[i + 1] = c + OTRO[c]; }
    if (tapados && !a && b) { const c = s === 'atraen' ? OTRO[b[0]] : b[0]; verdad[i] = OTRO[c] + c; }
  }
  const pasa = verdad.slice(1).map((b, i) => (verdad[i][1] === b[0] ? 'repelen' : 'atraen'));
  if (tapados && pasa.some((q, i) => q !== vistos[i])) fallo(fam, params, 'lo que se ve no cuadra con los polos dibujados');
  return { pares, verdad, tapados, pasa };
}
const VEN = { atraen: 'se atraen', repelen: 'se repelen' };
export function imanes(params) {
  const mal = (m) => fallo('imanes', params, m); const [modo] = params.split(':'); let [p, resuelto] = cola(params.split(':'), 'resuelto');
  if (modo === 'anillos') {
    const xs = varios('imanes', params, p[1], 2, 4), vistos = p[2] ? p[2].split('+').map((k) => ({ flota: 'repelen', pega: 'atraen' })[k] ?? mal('en anillos se dice `flota` o `pega` en cada hueco')) : [];
    const c = cadenaImanes('imanes', params, xs, vistos); // de arriba abajo: la primera letra es la cara de arriba
    return { modo, ...c, resuelto: true, texto: c.pasa.map((q, i) => `entre el ${i + 1}.º y el ${i + 2}.º (de arriba abajo) ${q === 'repelen' ? 'queda aire: se repelen' : 'se quedan pegados: se atraen'}`).join('; ') + (c.tapados ? `. Tapados: ${c.verdad.flatMap((v, i) => (c.pares[i] === 'xx' ? [`el ${i + 1}.º tiene la ${v[0].toUpperCase()} arriba y la ${v[1].toUpperCase()} abajo`] : [])).join('; ')}` : '') };
  }
  if (modo === 'cerca') {
    const xs = varios('imanes', params, p[1], 1, 5).map((k) => ({ k, ...conocida('imanes', params, k, 'iman', 'según de qué metal sea, el imán lo atrae o no') }));
    if (p.length > 2) mal('sobra algo'); const si = xs.flatMap((x, i) => (x.iman ? [LETRAS[i]] : []));
    return { modo, cosas: xs, resuelto, atrae: si, texto: xs.length === 1 ? `El imán ${xs[0].iman ? 'atrae' : 'no atrae'} ${xs[0].nombre}` : `El imán atrae ${si.length} (${y(si) || 'ninguno'}); ${xs.map((x, i) => `${LETRAS[i]}: ${x.nombre}`).join(', ')}` };
  }
  if (modo === 'clips') { const xs = varios('imanes', params, p[1], 1, 4).map((t) => num('imanes', params, t, 0, 8, 'clips')); return { modo, clips: xs, texto: xs.length > 1 ? `De menos a más fuerza: ${orden(xs)}` : `Sujeta ${xs[0]} clips` }; }
  if (modo === 'zonas') return { modo, resuelto, texto: 'Se pegan muchos clips en las puntas (A y C), que son los polos, y casi ninguno en el centro (B)' };
  if (modo === 'brujula') {
    // La punta roja de la brújula es un polo norte: apunta hacia el polo sur del imán y se aleja del norte.
    if (p[1] === 'xx') { const v = p[2]; if (v !== 'n' && v !== 's') mal('con el imán tapado, di qué punta de la aguja mira al imán: n o s'); return { modo, polo: OTRO[v], tapado: true, aguja: v, resuelto: true, texto: `Al imán lo mira la punta ${v === 'n' ? 'roja (N)' : 'azul (S)'} de la aguja: el polo cercano del imán es el ${OTRO[v].toUpperCase()}` }; }
    if (p[1] !== 'n' && p[1] !== 's') mal('di qué polo del imán está junto a la brújula: n, s o xx'); return { modo, polo: p[1], tapado: false, aguja: OTRO[p[1]], resuelto, texto: `La punta ${OTRO[p[1]] === 'n' ? 'roja (N)' : 'azul (S)'} de la aguja mira al imán` };
  }
  const xs = varios('imanes', params, p[0], 2, 4, '-'), vistos = p[1] ? p[1].split('+') : [];
  if (vistos.some((k) => !VEN[k]) || p.length > 2) mal('en cada hueco se dice `atraen` o `repelen`');
  const c = cadenaImanes('imanes', params, xs, vistos); if (!c.tapados && vistos.length) mal('con todos los polos a la vista no digas lo que pasa: usa `:resuelto`');
  return { modo: 'fila', ...c, resuelto: resuelto || c.tapados, texto: c.pasa.map((q, i) => `${xs.length > 2 ? `hueco ${i + 1}: ` : ''}${VEN[q]}`).join('; ') + (c.tapados ? `. Tapados (de izquierda a derecha): ${c.verdad.flatMap((v, i) => (c.pares[i] === 'xx' ? [v.toUpperCase()] : [])).join(', ')}` : '') };
}
/** `electroiman:20x1+20x2`: vueltas de cable × pilas. Con el mismo clavo, la fuerza crece con las vueltas y con la corriente. */
export function electroiman(params) {
  let [p, resuelto] = cola(params.split(':'), 'resuelto'); if (p.length !== 1) fallo('electroiman', params, 'escribe vueltas×pilas: `electroiman:10x1+20x1`');
  const xs = varios('electroiman', params, p[0], 1, 3).map((t) => { const m = /^(\d+)x([012])$/.exec(t); if (!m || m[1] < 5 || m[1] > 40) fallo('electroiman', params, 'cada electroimán es vueltas×pilas, de 5 a 40 vueltas y de 0 a 2 pilas (0 = desconectado)'); return { vueltas: +m[1], pilas: +m[2], fuerza: m[1] * m[2] }; });
  const clips = xs.map((x) => Math.round(x.fuerza / 5)); if (clips.some((c) => c > 8)) fallo('electroiman', params, 'demasiada fuerza para dibujar los clips: baja las vueltas o las pilas');
  return { xs, clips, resuelto, texto: xs.length > 1 ? `De menos a más fuerza: ${orden(xs.map((x) => x.fuerza))}` : xs[0].fuerza ? 'Atrae los clips mientras pasa la corriente' : 'Sin pila no pasa corriente: no atrae nada' };
}

// ---------- Engranajes y correas ----------
const SENTIDO = { h: 'como las agujas del reloj', a: 'al revés que las agujas del reloj' }, CONTRA = { h: 'a', a: 'h' };
/** `engranes:16-10-12:h` (dientes de cada rueda y hacia dónde gira la primera). `:cerrado`: 3, 4 o 5 iguales en corro. */
export function engranes(params) {
  const mal = (m) => fallo('engranes', params, m); let p = params.split(':'), resuelto, dientes, cerrado; [p, resuelto] = cola(p, 'resuelto'); [p, dientes] = cola(p, 'dientes'); [p, cerrado] = cola(p, 'cerrado');
  const ruedas = varios('engranes', params, p[0], 2, 5, '-').map((t) => num('engranes', params, t, 8, 30, 'dientes')), s = p[1];
  if (!SENTIDO[s] || p.length > 2) mal('di hacia dónde gira la primera: h (como el reloj) o a (al revés)');
  if (cerrado && (ruedas.length < 3 || new Set(ruedas).size > 1 || ruedas[0] !== 12)) mal('en corro van 3, 4 o 5 ruedas de 12 dientes');
  const bloqueado = cerrado && ruedas.length % 2 === 1; // en un corro impar, dos vecinas tendrían que girar igual: no se mueve nada
  const giran = ruedas.map((_, i) => (bloqueado ? null : i % 2 ? CONTRA[s] : s)), vueltas = ruedas.map((d) => (bloqueado ? 0 : ruedas[0] / d));
  const L = ruedas.map((_, i) => LETRAS[i]), igual = L.filter((_, i) => giran[i] === s && i);
  return { ruedas, sentido: s, cerrado, bloqueado, giran, vueltas, resuelto, dientes,
    texto: bloqueado ? 'No pueden girar: es un corro con un número impar de ruedas y se atascan' : `La última (${L.at(-1)}) gira ${SENTIDO[giran.at(-1)]}. Como la A: ${y(igual) || 'ninguna'}. Vueltas por cada vuelta de la A: ${vueltas.map((v, i) => `${L[i]} ${String(Math.round(v * 100) / 100).replace('.', ',')}`).join(', ')}` };
}
/** `correa:40-20:h` (tamaño de cada rueda), con `:cruzada`. La correa normal hace girar las dos igual; la cruzada, al revés. */
export function correa(params) {
  const mal = (m) => fallo('correa', params, m); let p = params.split(':'), resuelto, cruzada; [p, resuelto] = cola(p, 'resuelto'); [p, cruzada] = cola(p, 'cruzada');
  const [r1, r2] = varios('correa', params, p[0], 2, 2, '-').map((t) => num('correa', params, t, 20, 60, 'tamaño')), s = p[1]; if (!SENTIDO[s] || p.length > 2) mal('di hacia dónde gira la A: h o a');
  const g = cruzada ? CONTRA[s] : s;
  return { r1, r2, sentido: s, cruzada, resuelto, gira: g, vueltas: r1 / r2, texto: `La B gira ${SENTIDO[g]} y da ${r1 === r2 ? 'las mismas vueltas que' : r1 > r2 ? 'más vueltas que' : 'menos vueltas que'} la A${r1 === r2 ? '' : ` (${String(Math.round((r1 / r2) * 100) / 100).replace('.', ',')} por cada una)`}` };
}

// ---------- Poleas y palancas ----------
/** `poleas:1+2+4:12`: tramos de cuerda que sostienen la carga de cada montaje (1 a 4) y kilos. */
export function poleas(params) {
  let [p, resuelto] = cola(params.split(':'), 'resuelto'); const ns = varios('poleas', params, p[0], 1, 3).map((t) => num('poleas', params, t, 1, 4, 'tramos de cuerda')), kg = num('poleas', params, p[1], 1, 200, 'kilos'); if (p.length > 2) fallo('poleas', params, 'sobra algo');
  const fuerza = ns.map((k) => kg / k); if (resuelto && fuerza.some((f) => f % 1)) fallo('poleas', params, 'para enseñar el resultado, los kilos tienen que dividirse justo entre los tramos');
  const f = (v) => `${String(Math.round(v * 100) / 100).replace('.', ',')} kg`;
  return { ns, kg, fuerza, resuelto, texto: ns.length === 1 ? `Hay que tirar como para levantar ${f(fuerza[0])} (${ns[0]} ${ns[0] > 1 ? 'tramos de cuerda sostienen' : 'tramo de cuerda sostiene'} la carga); por cada metro que sube la carga hay que recoger ${ns[0]} m de cuerda` : `Fuerza: ${fuerza.map((v, i) => `${LETRAS[i]} ${f(v)}`).join(', ')}. Cuesta menos: ${y(mejores(fuerza, -1))}` };
}
const lado = (fam, params, t) => varios(fam, params, t, 1, 3).map((x) => { const m = /^(\d{1,2})x([1-5])$/.exec(x); if (!m || +m[1] < 1) fallo(fam, params, 'cada peso es peso×distancia, como 2x3 (distancia de 1 a 5)'); return { peso: +m[1], d: +m[2] }; });
/** `balancin:2x3:3x2`: peso × distancia al centro, a la izquierda y a la derecha. Gana el lado con más peso por distancia. */
export function balancin(params) {
  let [p, resuelto] = cola(params.split(':'), 'resuelto'); if (p.length !== 2) fallo('balancin', params, 'escribe `balancin:izquierda:derecha`, por ejemplo 2x3:3x2');
  const [izq, der] = p.map((t) => lado('balancin', params, t)); for (const l of [izq, der]) if (new Set(l.map((x) => x.d)).size !== l.length) fallo('balancin', params, 'dos pesos no caben en la misma marca: súmalos');
  const m = [izq, der].map((l) => suma(l.map((x) => x.peso * x.d))), baja = m[0] > m[1] ? 'izquierda' : m[1] > m[0] ? 'derecha' : null;
  return { izq, der, momentos: m, baja, resuelto, texto: baja ? `Baja el lado de la ${baja} (${m[0]} contra ${m[1]})` : `Se queda en equilibrio (${m[0]} a cada lado)` };
}
/** `palanca:2:4+5+6`: apoyo en la marca 2, piedra en la 0, ¿dónde empujar? `palanca:apoyos:1+3+5`: ¿dónde poner el apoyo si se empuja en la 6? */
export function palanca(params) {
  let [p, resuelto] = cola(params.split(':'), 'resuelto');
  if (p[0] === 'apoyos') { const xs = varios('palanca', params, p[1], 2, 3).map((t) => num('palanca', params, t, 1, 5, 'apoyo')); if (new Set(xs).size !== xs.length || p.length > 2) fallo('palanca', params, 'apoyos distintos'); const f = xs.map((a) => a / (6 - a)); return { modo: 'apoyos', apoyos: xs, fuerza: f, resuelto, texto: `Cuesta menos con el apoyo en ${y(mejores(f, -1))}, el más cercano a la piedra` }; }
  const apoyo = num('palanca', params, p[0], 1, 5, 'apoyo'), xs = varios('palanca', params, p[1], 1, 3).map((t) => num('palanca', params, t, apoyo + 1, 6, `punto donde se empuja (después del apoyo ${apoyo})`));
  if (new Set(xs).size !== xs.length || p.length > 2) fallo('palanca', params, 'puntos distintos'); const f = xs.map((x) => apoyo / (x - apoyo));
  return { modo: 'manos', apoyo, manos: xs, fuerza: f, resuelto, texto: xs.length > 1 ? `Cuesta menos empujando en ${y(mejores(f, -1))}, el punto más lejos del apoyo` : `Hace falta ${String(Math.round(f[0] * 100) / 100).replace('.', ',')} veces el peso de la piedra` };
}

// ---------- Rampas, torres y caídas ----------
export const SUELOS = { hielo: ['hielo', 1], madera: ['madera lisa', 3], carton: ['cartón', 5], alfombra: ['alfombra', 9], hierba: ['hierba', 10], arena: ['arena', 16] };
export const ALTURAS = { baja: 1, media: 2, alta: 3 }, RODANTES = { coche: 'un cochecito', camion: 'un camión pesado', pelota: 'una pelota' };
/** `rampa:alta-hielo,alta-arena`: el mismo coche en rampas de distinta altura o suelo. Llega más lejos cuanto más alta la rampa y cuanto menos roza el suelo. */
export function rampa(params) {
  const mal = (m) => fallo('rampa', params, m); let p = params.split(':'), resuelto, tapado; [p, tapado] = cola(p, 'tapado'); [p, resuelto] = cola(p, 'resuelto');
  if (p[0] === 'subir') { const xs = varios('rampa', params, p[1], 2, 3).map((t) => num('rampa', params, t, 2, 9, 'largo de la rampa')); if (p.length > 2 || new Set(xs).size !== xs.length) mal('largos distintos'); return { modo: 'subir', largos: xs, texto: `A la misma altura, cuesta menos empujar por ${y(mejores(xs))}, la más larga (y se recorre más camino)` }; }
  if (p.length !== 1) mal('escribe `rampa:altura-suelo,altura-suelo` o `rampa:subir:3+6`');
  const xs = varios('rampa', params, p[0], 1, 3, ',').map((t) => { const [a, s, v = 'coche', ...z] = t.split('-'); uno('rampa', params, a, ALTURAS, 'altura'); uno('rampa', params, s, SUELOS, 'suelo'); uno('rampa', params, v, RODANTES, 'juguete'); if (z.length) mal('sobra algo'); return { altura: a, suelo: s, movil: v, h: ALTURAS[a], roce: SUELOS[s][1] }; });
  // La energía de la altura se gasta rozando: distancia = altura / roce. Entre rampas que tiran en sentidos contrarios (más alta, pero más áspera) no se decide.
  const d = xs.map((x) => x.h / x.roce), distintos = ['altura', 'suelo', 'movil'].filter((k) => new Set(xs.map((x) => x[k])).size > 1);
  const claro = (a, b) => a.roce === b.roce || Math.max(a.roce, b.roce) / Math.min(a.roce, b.roce) >= 1.5; // alfombra y hierba frenan parecido
  const mejor = (a, b) => a.h >= b.h && a.roce <= b.roce && a.movil === b.movil && claro(a, b), seguro = xs.every((a) => xs.every((b) => mejor(a, b) || mejor(b, a)));
  if (resuelto && !seguro) mal('ahí no se sabe seguro cuál llega más lejos: cambia una sola cosa entre las rampas');
  if (tapado && !resuelto) mal('`:tapado` esconde los suelos cuando ya se ve el resultado: escribe `:resuelto:tapado`');
  const nom = { altura: 'la altura', suelo: 'el suelo', movil: 'el juguete' };
  return { modo: 'bajar', rampas: xs, distancia: d, seguro, distintos, resuelto, tapado, justo: distintos.length <= 1,
    texto: xs.length === 1 ? 'Una sola rampa: no hay con qué comparar' : `${seguro ? `De menos a más lejos: ${orden(d)}` : 'No se sabe seguro cuál llega más lejos'}. Cambia ${y(distintos.map((k) => nom[k])) || 'nada'}: ${distintos.length === 1 ? 'el experimento es justo' : distintos.length ? 'el experimento NO es justo' : 'son iguales'}` };
}
/** `equilibrio:0+30,40+40`: torres de bloques iguales; cada número es cuánto asoma ese bloque sobre el de debajo, en % de su ancho. */
export function equilibrio(params) {
  let [p, resuelto] = cola(params.split(':'), 'resuelto'); if (p.length !== 1) fallo('equilibrio', params, 'escribe lo que asoma cada bloque: `equilibrio:20+20,60`');
  const torres = varios('equilibrio', params, p[0], 1, 3, ',').map((t) => { const os = varios('equilibrio', params, t, 1, 4).map((x) => num('equilibrio', params, x, -90, 90, 'lo que asoma')), xs = os.reduce((a, o) => [...a, a.at(-1) + o], [0]); const c = xs.slice(0, -1).map((v, i) => Math.abs(suma(xs.slice(i + 1)) / (xs.length - 1 - i) - v));
    return { asoma: os, xs, cae: c.findIndex((v) => v > 50) + 1, justo: !c.some((v) => v >= 56) && c.some((v) => v > 44) }; }); // cae: el primer bloque (1 = el de abajo) que ya no sostiene lo de encima
  if (torres.some((t) => t.justo)) fallo('equilibrio', params, 'una torre queda en el límite y no se ve si cae: mueve un poco los bloques');
  const caen = torres.flatMap((t, i) => (t.cae ? [LETRAS[i]] : []));
  return { torres, resuelto, caen, texto: torres.length === 1 ? (caen.length ? 'Se cae: el centro de los bloques de arriba queda fuera del de abajo' : 'Se sostiene') : `Se cae${caen.length === 1 ? '' : 'n'}: ${y(caen) || 'ninguna'}; se sostiene${torres.length - caen.length === 1 ? '' : 'n'}: ${y(torres.flatMap((t, i) => (t.cae ? [] : [LETRAS[i]]))) || 'ninguna'}` };
}
export const CAEN = { 'hoja-lisa': ['una hoja de papel lisa', 1], 'hoja-doblada': ['la misma hoja doblada', 2.4], 'hoja-bola': ['la misma hoja hecha una bola', 4], 'paracaidas-grande': ['un muñeco con paracaídas grande', 0.8], 'paracaidas-pequeno': ['el mismo muñeco con paracaídas pequeño', 1.8], 'sin-paracaidas': ['el mismo muñeco sin paracaídas', 5] };
/** `cae:hoja-lisa+hoja-bola`: se sueltan a la vez desde la misma altura; el aire frena más a lo que tiene más superficie. */
export function cae(params) {
  let [p, resuelto] = cola(params.split(':'), 'resuelto'); const ks = varios('cae', params, p[0], 2, 3), xs = ks.map((k) => ({ k, nombre: uno('cae', params, k, CAEN, 'cosa')[0], v: CAEN[k][1] })); if (p.length > 1 || new Set(ks).size !== ks.length) fallo('cae', params, 'cosas distintas');
  if (new Set(ks.map((k) => k.startsWith('hoja'))).size > 1) fallo('cae', params, 'compara hojas con hojas o muñecos con muñecos: si no, cambian dos cosas');
  return { xs, resuelto, texto: `Llegan al suelo en este orden: ${orden(xs.map((x) => x.v), -1)}` };
}
/** `muelle:1+3+0`: pesas iguales colgadas de muelles iguales. Cada pesa estira lo mismo. */
export function muelle(params) { const [p, resuelto] = cola(params.split(':'), 'resuelto'), xs = varios('muelle', params, p[0], 2, 4).map((t) => (t === 'x' ? null : num('muelle', params, t, 0, 5, 'pesas'))); if (p.length > 1) fallo('muelle', params, 'sobra algo'); return { pesas: xs, resuelto, estira: xs.map((x) => (x ?? 0) * 2), texto: `Cada pesa estira el muelle 2 rayas: ${xs.map((x, i) => `${LETRAS[i]} ${x === null ? '?' : x * 2}`).join(', ')}` }; }

/** `pendulo:3+6+9` (largo de la cuerda) o `pendulo:5x1+5x3` (largo x pesas). Lo que tarda en ir y volver depende del largo, no de lo que pesa. */
export function pendulo(params) {
  const xs = varios('pendulo', params, params, 1, 3).map((t) => { const m = /^([2-9])(?:x([123]))?$/.exec(t); if (!m) fallo('pendulo', params, 'cada péndulo es el largo (2 a 9) y, si se quiere, x y las pesas (1 a 3): 5x2'); return { largo: +m[1], pesas: +(m[2] ?? 1) }; });
  const cambian = new Set(xs.map((x) => x.largo)).size > 1, dos = cambian && new Set(xs.map((x) => x.pesas)).size > 1; if (dos) fallo('pendulo', params, 'cambia solo una cosa: o el largo o las pesas');
  const t = xs.map((x) => Math.sqrt(x.largo)); return { xs, tarda: t, texto: xs.length < 2 ? 'Va y vuelve siempre en el mismo tiempo' : cambian ? `Del que va y viene más deprisa al más lento: ${orden(t)}` : 'Tardan todos lo mismo en ir y volver: el peso no cuenta, cuenta el largo' };
}

// ---------- Agua: flotar, medir, presión ----------
/** `tanque:corcho+piedra`: cosas que se van a soltar en agua del grifo. `tanque:bloques:20+60+100`: bloques iguales y qué parte (%) queda bajo el agua (100 = se hunde). */
export function tanque(params) {
  const mal = (m) => fallo('tanque', params, m); let [p, resuelto] = cola(params.split(':'), 'resuelto');
  if (p[0] === 'bloques') { const xs = varios('tanque', params, p[1], 2, 4).map((t) => num('tanque', params, t, 10, 100, 'parte bajo el agua')); if (p.length > 2 || xs.some((v) => v > 90 && v < 100)) mal('de 10 a 90, o 100 si se hunde'); return { modo: 'bloques', partes: xs, texto: `Del mismo tamaño, de menos a más peso: ${orden(xs)}` }; }
  if (p[0] === 'huevo-sal') { const xs = varios('tanque', params, p[1], 2, 3).map((k) => uno('tanque', params, k, { dulce: 0, poca: 0, mucha: 1 }, 'agua')); return { modo: 'huevo', aguas: p[1].split('+'), flota: xs, resuelto, texto: `El huevo flota en ${y(mejores(xs))}, donde el agua lleva mucha sal` }; }
  const xs = varios('tanque', params, p[0], 1, 4).map((k) => ({ k, ...conocida('tanque', params, k, 'flota', 'según cómo sea, flota o se hunde') })); if (p.length > 1) mal('sobra algo');
  const si = xs.flatMap((x, i) => (x.flota ? [LETRAS[i]] : [])), no = xs.flatMap((x, i) => (x.flota ? [] : [LETRAS[i]]));
  return { modo: 'cosas', cosas: xs, resuelto, texto: xs.length === 1 ? `${xs[0].nombre[0].toUpperCase()}${xs[0].nombre.slice(1)} ${xs[0].flota ? 'flota' : 'se hunde'}` : `Flotan: ${y(si) || 'nada'}. Se hunden: ${y(no) || 'nada'}` };
}
/** `barcos:1+4+2`: el mismo barco con distinta carga; se hunde un poco más cuanto más lleva. */
export function barcos(params) { const [p, tapado] = cola(params.split(':'), 'tapados'), xs = varios('barcos', params, p[0], 1, 3).map((t) => num('barcos', params, t, 0, 6, 'cajas')); if (p.length > 1) fallo('barcos', params, 'sobra algo'); return { cajas: xs, tapado, bajo: xs.map((c) => 14 + c * 7), texto: `De menos a más carga: ${orden(xs)}` }; }
export const LIQUIDOS = { miel: ['miel', 1.42], 'agua-salada': ['agua con mucha sal', 1.15], agua: ['agua', 1], aceite: ['aceite', 0.92] };
/** `capas:agua+aceite+miel`: líquidos que se echan despacio en el mismo vaso. El más denso queda debajo. */
export function capas(params) {
  let p = params.split(':'), letras, resuelto; [p, letras] = cola(p, 'letras'); [p, resuelto] = cola(p, 'resuelto'); const ks = varios('capas', params, p[0], 2, 4); if (p.length > 1 || new Set(ks).size !== ks.length) fallo('capas', params, 'líquidos distintos');
  if (ks.includes('agua') && ks.includes('agua-salada')) fallo('capas', params, 'el agua y el agua salada acaban mezclándose'); const xs = ks.map((k) => ({ k, nombre: uno('capas', params, k, LIQUIDOS, 'líquido')[0], d: LIQUIDOS[k][1] })), deArriba = [...xs].sort((a, b) => a.d - b.d);
  return { xs, deArriba, letras, resuelto: resuelto || letras, texto: `De arriba abajo: ${deArriba.map((x, i) => `${letras ? `${LETRAS[i]} ` : ''}${x.nombre}`).join(', ')}` };
}
export const RECIPIENTES = ['probeta', 'vaso', 'jarra', 'jeringa'];
/** `nivel:probeta:30:50:10/2`: 30 ml en una probeta de 50 con número cada 10 y dos espacios entre números. Varias: 20+35. `:piedra=45`: el nivel al meter la piedra. */
export function nivel(params) {
  const mal = (m) => fallo('nivel', params, m); const [rec, v, m, esc, extra, ...z] = params.split(':'); if (!RECIPIENTES.includes(rec) || z.length) mal(`recipientes: ${RECIPIENTES.join(', ')}`);
  const max = num('nivel', params, m, 5, 1000, 'lo que cabe'), e = /^(\d+)(?:\/(\d+))?$/.exec(esc ?? ''); if (!e) mal('la escala es paso/divisiones, como 10/2'); const paso = +e[1], div = +(e[2] ?? 1), raya = paso / div;
  if (max % paso || max / paso > 10 || div < 1 || div > 10 || (max / paso) * div > 50) mal('hasta 10 números y 50 rayas, y el último número tiene que ser lo que cabe');
  const lee = (t) => { const n = Number(t); if (!/^\d+(\.\d)?$/.test(t ?? '') || n > max || Math.abs(n / raya - Math.round(n / raya)) > 1e-9) mal(`«${t}» no cae en una raya (van de ${raya} en ${raya})`); return n; };
  const xs = varios('nivel', params, v, 1, 3).map(lee), piedra = extra === undefined ? null : /^piedra=/.test(extra) ? lee(extra.slice(7)) : mal('lo último solo puede ser `piedra=nivel`'); if (piedra !== null && (xs.length > 1 || piedra <= xs[0] || xs[0] < max * 0.3)) mal('con la piedra, un solo nivel, que la cubra (al menos un tercio) y que suba');
  const ml = (n) => `${String(n).replace('.', ',')} ml`;
  return { rec, xs, max, paso, div, raya, piedra, texto: piedra !== null ? `Antes ${ml(xs[0])} y después ${ml(piedra)}: la piedra ocupa ${ml(piedra - xs[0])}` : xs.length === 1 ? `Marca ${ml(xs[0])} (cada raya son ${ml(raya)})` : `${xs.map((n, i) => `${LETRAS[i]} ${ml(n)}`).join(', ')} (cada raya son ${ml(raya)})` };
}
export const VASOS = { ancho: 130, normal: 92, estrecho: 58 };
/** `vasos:ancho=300+estrecho=300`: la misma agua sube más en el vaso estrecho. */
export function vasos(params) {
  const xs = varios('vasos', params, params, 2, 4).map((t) => { const [k, ml] = t.split('='); return { k, w: uno('vasos', params, k, VASOS, 'vaso'), ml: num('vasos', params, ml, 50, 900, 'mililitros') }; }); xs.forEach((x) => { x.alto = (x.ml * 2540) / x.w ** 2; if (x.alto > 190) fallo('vasos', params, `${x.ml} ml no caben en el vaso ${x.k}`); if (x.alto < 14) fallo('vasos', params, `${x.ml} ml casi no se ven en el vaso ${x.k}`); });
  const iguales = new Set(xs.map((x) => x.ml)).size === 1; return { xs, iguales, texto: iguales ? 'Hay la misma agua en todos' : `De menos a más agua: ${orden(xs.map((x) => x.ml))}` };
}
/** `agujeros:3`: botella llena con agujeros a distinta altura, tapados. Más hondo, más presión: sale con más fuerza. */
export function agujeros(params) { const [p, resuelto] = cola(params.split(':'), 'resuelto'), k = num('agujeros', params, p[0], 2, 3, 'agujeros'); if (p.length > 1) fallo('agujeros', params, 'sobra algo'); return { k, resuelto, texto: `Sale con más fuerza por ${LETRAS[k - 1]}, el de más abajo: tiene más agua encima` }; }
/** `jeringas:aire+agua`: jeringas con la punta tapada. El aire se comprime; el agua, casi nada. */
export function jeringas(params) { const [p, resuelto] = cola(params.split(':'), 'resuelto'), xs = varios('jeringas', params, p[0], 1, 3).map((k) => { uno('jeringas', params, k, { aire: 1, agua: 1 }, 'contenido'); return k; }); if (p.length > 1) fallo('jeringas', params, 'sobra algo'); const si = xs.flatMap((k, i) => (k === 'aire' ? [LETRAS[i]] : [])); return { xs, resuelto, texto: xs.length === 1 ? (xs[0] === 'aire' ? 'El émbolo entra un poco: el aire se comprime' : 'El émbolo no entra') : `Solo se puede apretar: ${y(si) || 'ninguna'} (el aire se comprime)` }; }

/** `campana:recto+inclinado`: un vaso boca abajo con un papel pegado al fondo se mete en el agua. Recto, el aire no puede salir y el papel sigue seco. */
export function campana(params) { const [p, resuelto] = cola(params.split(':'), 'resuelto'), ks = varios('campana', params, p[0], 1, 2), T = { recto: 'el papel sale seco: el aire ocupa el vaso y no deja entrar el agua', inclinado: 'el papel se moja: el aire se escapa en burbujas y entra el agua' }; ks.forEach((k) => uno('campana', params, k, T, 'vaso')); if (p.length > 1 || new Set(ks).size !== ks.length) fallo('campana', params, 'recto, inclinado o los dos'); return { ks, resuelto, texto: ks.map((k, i) => `${ks.length > 1 ? `${LETRAS[i]}: ` : ''}${T[k]}`).join('; ') }; }
/** `comunicantes:4:2+4+6`: dos vasos unidos por abajo; en el ancho el agua llega a la raya 4 y el fino está tapado: ¿hasta cuál llega? A la misma altura. */
export function comunicantes(params) { const [p, resuelto] = cola(params.split(':'), 'resuelto'), h = num('comunicantes', params, p[0], 2, 7, 'altura del agua'), xs = varios('comunicantes', params, p[1], 2, 3).map((t) => num('comunicantes', params, t, 1, 8, 'raya')), i = xs.indexOf(h); if (p.length > 2 || i < 0 || new Set(xs).size !== xs.length) fallo('comunicantes', params, `una de las rayas tiene que ser ${h} y las demás distintas`); return { h, xs, resuelto, buena: LETRAS[i], texto: `Llega a ${LETRAS[i]}: en vasos unidos por abajo el agua queda a la misma altura` }; }

// ---------- Mezclas ----------
// tam: 3 grande (piedrecitas), 2 mediano (lentejas), 1 pequeño (arena), 0 disuelto. solo = nombre suelto.
export const SUSTANCIAS = {
  sal: { nombre: 'sal', disuelve: true, tam: 1 }, azucar: { nombre: 'azúcar', disuelve: true, tam: 1 }, colorante: { nombre: 'colorante azul', disuelve: true, tam: 1, tine: true }, arena: { nombre: 'arena', tam: 1 }, piedras: { nombre: 'piedrecitas', tam: 3 }, garbanzos: { nombre: 'garbanzos', tam: 3 }, lentejas: { nombre: 'lentejas', tam: 2 },
  limaduras: { nombre: 'limaduras de hierro', tam: 1, iman: true }, clips: { nombre: 'clips', tam: 3, iman: true }, corcho: { nombre: 'trocitos de corcho', tam: 2, flota: true }, aceite: { nombre: 'aceite', liquido: true, flota: true },
};
const mezclaDe = (fam, params, t, max = 3) => varios(fam, params, t, 1, max, '.').map((k) => ({ k, ...uno(fam, params, k, SUSTANCIAS, 'sustancia') }));
const donde = (x) => (x.disuelve ? (x.tine ? 'tiñe toda el agua' : 'se disuelve y no se ve') : x.flota ? 'queda arriba' : 'queda en el fondo');
/** `mezcla:sal+arena+aceite`: se echa cada cosa en un vaso de agua, se remueve y se espera. Varias en el mismo vaso con «.»: arena.sal */
export function mezcla(params) {
  let [p, resuelto] = cola(params.split(':'), 'resuelto'); if (p.length > 1) fallo('mezcla', params, 'sobra algo'); const xs = varios('mezcla', params, p[0], 1, 4).map((t) => mezclaDe('mezcla', params, t));
  return { vasos: xs, resuelto, texto: xs.map((v, i) => `${xs.length > 1 ? `${LETRAS[i]}: ` : ''}${v.map((x) => `${x.nombre} ${donde(x)}`).join(' y ')}`).join('; ') };
}
export const METODOS = { colador: 'un colador', filtro: 'un embudo con papel de filtro', iman: 'un imán', evaporar: 'dejarlo al sol hasta que se vaya el agua' };
/** `separar:filtro:agua.arena.sal`: qué se queda y qué pasa. `agua` es una sustancia más. */
export function separar(params) {
  const mal = (m) => fallo('separar', params, m); let [p, resuelto] = cola(params.split(':'), 'resuelto'); if (p.length !== 2) mal('escribe `separar:método:cosa.cosa`'); uno('separar', params, p[0], METODOS, 'método');
  const ks = varios('separar', params, p[1], 2, 4, '.'), agua = ks.includes('agua'), xs = ks.filter((k) => k !== 'agua').map((k) => ({ k, ...uno('separar', params, k, SUSTANCIAS, 'sustancia') })), m = p[0]; if (!xs.length || new Set(ks).size !== ks.length) mal('cosas distintas');
  if (xs.some((x) => x.liquido)) mal('el aceite no se separa bien con esto'); if (m === 'evaporar' && !agua) mal('para evaporar hace falta agua'); if (m === 'filtro' && !agua) mal('el papel de filtro se usa con agua'); if (!agua && xs.length < 2) mal('hacen falta dos cosas'); if (m === 'iman' && agua) mal('el imán se usa aquí con la mezcla seca');
  const queda = xs.filter((x) => (m === 'colador' ? x.tam >= 2 : m === 'filtro' ? !x.disuelve : m === 'iman' ? x.iman : true)), pasa = xs.filter((x) => !queda.includes(x)); const n = (l, a) => y([...(a ? ['agua'] : []), ...l.map((x) => x.nombre)]) || 'nada';
  const sirve = m === 'evaporar' ? true : queda.length > 0 && (pasa.length > 0 || agua);
  return { metodo: m, xs, agua, queda, pasa, resuelto, sirve, texto: m === 'evaporar' ? `El agua se va al aire y queda ${n(queda)}` : m === 'iman' ? `El imán se lleva ${n(queda)} y deja ${n(pasa)}` : `Arriba se queda ${n(queda)} y abajo cae ${n(pasa, agua)}` };
}
export const TINTAS = { amarillo: 0.84, rosa: 0.62, azul: 0.4, naranja: 0.18 };
/** `cromatografia:azul+rosa,azul,amarillo+azul`: tiras de papel con la tinta de cada rotulador separada en sus colores. */
export function cromatografia(params) { const xs = varios('cromatografia', params, params, 1, 4, ',').map((t) => varios('cromatografia', params, t, 1, 4).map((k) => { uno('cromatografia', params, k, TINTAS, 'color'); return k; })); return { xs, texto: xs.map((t, i) => `${LETRAS[i]}: ${y([...t].sort((a, b) => TINTAS[b] - TINTAS[a]))}`).join('; ') }; }

// ---------- Partículas, calor y aire ----------
export const MATERIA = { solido: 'sólido: juntas y ordenadas', liquido: 'líquido: juntas, pero desordenadas', gas: 'gas: muy separadas' };
/** `particulas:gas+solido`: el mismo número de bolitas en cada estado. `particulas:jeringa`, `:globo` y `:azucar`: antes y después, sin que cambie cuántas hay. */
export function particulas(params) {
  const CASOS = { jeringa: 'Al apretar, las partículas del aire se juntan: hay las mismas y no cambian de tamaño', globo: 'Con el calor las partículas se mueven más deprisa y el globo se hincha: hay las mismas y no cambian de tamaño', azucar: 'El azúcar se reparte entre el agua: sus partículas siguen ahí' };
  if (Object.hasOwn(CASOS, params)) return { modo: params, texto: CASOS[params] }; const ks = varios('particulas', params, params, 1, 3); ks.forEach((k) => uno('particulas', params, k, { ...MATERIA, ...CASOS }, 'estado')); return { modo: 'estados', ks, texto: ks.map((k, i) => `${ks.length > 1 ? `${LETRAS[i]}: ` : ''}${MATERIA[k]}`).join('; ') };
}
export const HIELOS = { sol: ['al sol', 1], plato: ['a la sombra, en un plato', 3], guante: ['a la sombra, dentro de un guante de lana', 7], congelador: ['en el congelador', 99] };
/** `hielos:plato+guante`: cubitos iguales; la lana no da calor: frena el que llega de fuera. */
export function hielos(params) { const [p, resuelto] = cola(params.split(':'), 'resuelto'), ks = varios('hielos', params, p[0], 2, 3), xs = ks.map((k) => uno('hielos', params, k, HIELOS, 'sitio')); if (p.length > 1 || new Set(ks).size !== ks.length) fallo('hielos', params, 'sitios distintos'); return { ks, dura: xs.map((x) => x[1]), resuelto, texto: `Se derriten en este orden: ${orden(xs.map((x) => x[1]))}${ks.includes('congelador') ? ' (el del congelador no se derrite)' : ''}` }; }
export const CHARCOS = { plato: 6, vaso: 2, botella: 1 };
/** `evapora:plato-sol+vaso-sol`: la misma agua en distinto recipiente o sitio. Más superficie y más sol, antes se seca. */
export function evapora(params) {
  const [p, resuelto] = cola(params.split(':'), 'resuelto'), ks = varios('evapora', params, p[0], 2, 3), xs = ks.map((t) => { const [k, l = 'sol', ...z] = t.split('-'); uno('evapora', params, k, CHARCOS, 'recipiente'); uno('evapora', params, l, { sol: 1, sombra: 1 }, 'sitio'); if (z.length) fallo('evapora', params, 'sobra algo'); return { k, sitio: l, s: CHARCOS[k], c: l === 'sol' ? 2 : 1 }; }); if (p.length > 1 || new Set(ks).size !== ks.length) fallo('evapora', params, 'montajes distintos');
  const gana = (a, b) => a.s >= b.s && a.c >= b.c, seguro = xs.every((a) => xs.every((b) => gana(a, b) || gana(b, a))), v = xs.map((x) => x.s * x.c), cambian = [new Set(xs.map((x) => x.k)).size > 1 && 'el recipiente', new Set(xs.map((x) => x.c)).size > 1 && 'el sitio'].filter(Boolean); if (resuelto && !seguro) fallo('evapora', params, 'ahí no se sabe seguro: cambia una sola cosa');
  return { xs, v, resuelto, seguro, justo: cambian.length === 1, texto: `${seguro ? `Se secan en este orden: ${orden(v, -1)}` : 'No se sabe seguro cuál se seca antes'}. Cambia ${y(cambian)}: ${cambian.length === 1 ? 'experimento justo' : 'experimento NO justo'}` };
}
export const GLOBOS = { caliente: ['botella en agua caliente', 1, 'El aire de la botella se calienta, ocupa más y el globo se hincha un poco'], fria: ['botella en agua con hielo', -1, 'El aire se enfría y ocupa menos: el globo se queda flojo'], bicarbonato: ['vinagre y bicarbonato', 2, 'Sale un gas que hincha el globo'], 'agua-bicarbonato': ['agua y bicarbonato', 0, 'No salen burbujas que lo hinchen: hace falta algo ácido, como el vinagre'] };
export function globoBotella(params) { const [p, resuelto] = cola(params.split(':'), 'resuelto'), ks = varios('globo-botella', params, p[0], 1, 3), xs = ks.map((k) => uno('globo-botella', params, k, GLOBOS, 'montaje')); if (p.length > 1) fallo('globo-botella', params, 'sobra algo'); return { ks, sopla: xs.map((x) => x[1]), resuelto, texto: xs.map((x, i) => `${xs.length > 1 ? `${LETRAS[i]}: ` : ''}${x[2]}`).join('; ') }; }
/** `velas:pequeno+grande`: velas iguales tapadas con frascos de distinto tamaño. Más aire, más dura. */
export function velas(params) { const T = { pequeno: 1, mediano: 2, grande: 3, 'sin-frasco': 9 }, ks = varios('velas', params, params, 2, 3), xs = ks.map((k) => uno('velas', params, k, T, 'frasco')); if (new Set(ks).size !== ks.length) fallo('velas', params, 'frascos distintos'); return { ks, aire: xs, texto: `Se apagan en este orden: ${orden(xs)}${ks.includes('sin-frasco') ? ' (la que no tiene frasco sigue encendida)' : ''}` }; }

// ---------- Luz ----------
const RAD = Math.PI / 180;
export const FIGURAS = { taza: 'una taza', pez: 'un pez', llave: 'una llave', arbol: 'un árbol', gato: 'un gato', cometa: 'una cometa', casa: 'una casa', tijeras: 'unas tijeras' };
export const LAMINAS = { cristal: ['un cristal', 1], 'plastico-transparente': ['un plástico transparente', 1], 'papel-vegetal': ['papel vegetal', 0.5], tela: ['una tela fina', 0.5], carton: ['un cartón', 0], madera: ['una tabla', 0], libro: ['un libro', 0] };
export function luz(params) {
  const mal = (m) => fallo('luz', params, m); let [p, resuelto] = cola(params.split(':'), 'resuelto'); const modo = p[0];
  if (modo === 'sombra') {
    uno('luz', params, p[1], FIGURAS, 'figura'); const ops = varios('luz', params, p[2], 2, 3).map((k) => (k === 'igual' || k === 'reves' || k === 'color' || (k !== p[1] && Object.hasOwn(FIGURAS, k)) ? k : mal(`cada sombra es igual, reves, color u otra figura (${Object.keys(FIGURAS).join(', ')}), no «${k}»`)));
    if (ops.filter((k) => k === 'igual').length !== 1 || p.length > 3) mal('una sola sombra tiene que ser `igual`'); return { modo, figura: p[1], ops, texto: `Su sombra es ${LETRAS[ops.indexOf('igual')]}: oscura y con la misma forma` };
  }
  if (modo === 'lado') { const s = uno('luz', params, p[1], { izquierda: 'derecha', derecha: 'izquierda' }, 'lado de la luz'); if (p.length > 2) mal('sobra algo'); return { modo, luz: p[1], sombra: s, resuelto, texto: `La sombra cae a la ${s} (${s === 'izquierda' ? 'A' : 'B'}), al otro lado de la luz` }; }
  if (modo === 'sol') { const xs = varios('luz', params, p[1], 1, 3).map((t) => num('luz', params, t, 15, 90, 'altura del Sol en grados')); if (p.length > 2) mal('sobra algo'); const L = xs.map((a) => 1 / Math.tan(a * RAD)); return { modo, sol: xs, largo: L, resuelto, texto: xs.length > 1 ? `Sombra de más corta a más larga: ${orden(L)}` : `La sombra mide ${String(Math.round(L[0] * 100) / 100).replace('.', ',')} veces el palo` }; }
  if (modo === 'cerca') { const xs = varios('luz', params, p[1], 2, 3).map((t) => num('luz', params, t, 1, 5, 'sitio entre la linterna (0) y la pared (6)')); if (p.length > 2 || new Set(xs).size !== xs.length) mal('sitios distintos'); const t = xs.map((x) => 6 / x); return { modo, sitios: xs, aumento: t, texto: `La sombra más grande sale en ${y(mejores(t))}, el sitio más cercano a la linterna` }; }
  if (modo === 'lamina') { const ks = varios('luz', params, p[1], 1, 3), xs = ks.map((k) => uno('luz', params, k, LAMINAS, 'material')); if (p.length > 2) mal('sobra algo'); return { modo, ks, pasa: xs.map((x) => x[1]), resuelto, texto: ks.map((k, i) => `${ks.length > 1 ? `${LETRAS[i]}: ` : ''}${xs[i][0]} ${xs[i][1] === 1 ? 'deja pasar la luz' : xs[i][1] ? 'deja pasar algo de luz' : 'no deja pasar la luz'}`).join('; ') }; }
  return mal('modos: sombra, lado, sol, cerca, lamina');
}
/** `espejo:40:20+40+65`: el rayo llega a 40° de la vertical y sale con el mismo ángulo por el otro lado. */
export function espejo(params) {
  let [p, resuelto] = cola(params.split(':'), 'resuelto'); const a = num('espejo', params, p[0], 15, 70, 'ángulo del rayo'), xs = varios('espejo', params, p[1], 2, 3).map((t) => num('espejo', params, t, 0, 75, 'ángulo de salida')); const i = xs.indexOf(a);
  if (p.length > 2 || i < 0 || xs.some((v, k) => k !== i && Math.abs(v - a) < 14) || xs.some((v, k) => xs.some((w, j) => j !== k && Math.abs(v - w) < 14))) fallo('espejo', params, `una salida tiene que ser ${a} y las demás estar al menos a 14°`); return { a, xs, resuelto, buena: LETRAS[i], texto: `Sale por ${LETRAS[i]}: rebota con la misma inclinación con la que llega` };
}
const COL = 'abcdef';
/** `espejos:4x3:i2:c2s+c1b:n4+d1`: cuadrícula de columnas×filas, entrada (i, d, n, u = izquierda, derecha, arriba, abajo, y su número), espejos (casilla + s «/» o b «\») y salidas A, B, C. */
export function espejos(params) {
  const mal = (m) => fallo('espejos', params, m); let [p, resuelto] = cola(params.split(':'), 'resuelto'); if (p.length !== 4) mal('escribe `espejos:4x3:i2:c2s+c1b:n4+d1`');
  const t = /^([3-6])x([2-5])$/.exec(p[0]) ?? mal('cuadrícula de 3x2 a 6x5'), nc = +t[1], nf = +t[2];
  const borde = (s) => { const m = /^([idnu])(\d)$/.exec(s), k = +m?.[2]; if (!m || k < 1 || k > ('id'.includes(m[1]) ? nf : nc)) mal(`«${s}» no es un borde: i, d (fila) o n, u (columna) y su número`); return s; };
  const mapa = new Map(varios('espejos', params, p[2], 1, 6).map((s) => { const m = /^([a-f])([1-5])([sb])$/.exec(s); if (!m || COL.indexOf(m[1]) >= nc || +m[2] > nf) mal(`«${s}» no es un espejo: casilla y s (/) o b (\\)`); return [`${COL.indexOf(m[1])},${m[2] - 1}`, m[3]]; }));
  const e = borde(p[1]), sal = varios('espejos', params, p[3], 2, 4).map(borde), k = e[1] - 1; let [c, f, dx, dy] = { i: [0, k, 1, 0], d: [nc - 1, k, -1, 0], n: [k, 0, 0, 1], u: [k, nf - 1, 0, -1] }[e[0]]; const pasos = [[c, f]]; let choques = 0;
  for (let q = 0; q < 99; q++) { const m = mapa.get(`${c},${f}`); if (m) { choques++; [dx, dy] = m === 's' ? [-dy, -dx] : [dy, dx]; } c += dx; f += dy; if (c < 0 || f < 0 || c >= nc || f >= nf) break; pasos.push([c, f]); }
  const fin = c < 0 ? `i${f + 1}` : c >= nc ? `d${f + 1}` : f < 0 ? `n${c + 1}` : `u${c + 1}`, i = sal.indexOf(fin); if (i < 0) mal(`el rayo sale por ${fin}, que no está entre las salidas`); if (!choques) mal('el rayo no toca ningún espejo'); if (new Set([...sal, e]).size !== sal.length + 1) mal('entrada y salidas distintas');
  return { nc, nf, entrada: e, espejos: [...mapa].map(([q, m]) => [...q.split(',').map(Number), m]), salidas: sal, pasos, fin, choques, resuelto, buena: LETRAS[i], texto: `El rayo sale por ${LETRAS[i]} después de rebotar en ${choques} ${choques > 1 ? 'espejos' : 'espejo'}` };
}
export const LUCES = { rojo: [1, 0, 0], verde: [0, 1, 0], azul: [0, 0, 1] }, MEZCLA_LUZ = { '110': 'amarillo', '101': 'rosa fuerte (magenta)', '011': 'azul claro (cian)', '111': 'blanco' };
/** `focos:rojo+verde`: focos de colores que se juntan en una pared blanca. Mezclar luces no es mezclar pinturas. */
export function focos(params) { const [p, resuelto] = cola(params.split(':'), 'resuelto'), ks = varios('focos', params, p[0], 2, 3), xs = ks.map((k) => uno('focos', params, k, LUCES, 'foco')); if (p.length > 1 || new Set(ks).size !== ks.length) fallo('focos', params, 'focos distintos'); const t = [0, 1, 2].map((i) => suma(xs.map((x) => x[i]))); return { ks, suma: t, resuelto, texto: `Donde se juntan todos se ve ${MEZCLA_LUZ[t.join('')]}` }; }

// ---------- Sonido ----------
/** `onda:3x1+6x2`: vibraciones que caben × altura (1 floja, 3 fuerte). Más juntas, más agudo; más altas, más fuerte. */
export function onda(params) {
  const xs = varios('onda', params, params, 1, 3).map((t) => { const m = /^([2-9])x([123])$/.exec(t); if (!m) fallo('onda', params, 'cada onda es vibraciones×fuerza: de 2x1 a 9x3'); return { ciclos: +m[1], fuerza: +m[2] }; });
  return { xs, texto: xs.length === 1 ? `${xs[0].ciclos >= 6 ? 'Aguda' : xs[0].ciclos <= 3 ? 'Grave' : 'Ni muy aguda ni muy grave'} y ${['floja', 'mediana', 'fuerte'][xs[0].fuerza - 1]}` : `De grave a agudo: ${orden(xs.map((x) => x.ciclos))}. De flojo a fuerte: ${orden(xs.map((x) => x.fuerza))}` };
}
export const SUENAN = { golpear: ['botellas con agua, dando con una cuchara', -1], soplar: ['botellas con agua, soplando por la boca', 1], cuerdas: ['cuerdas iguales de distinto largo', -1], tubos: ['tubos de distinto largo, soplando', -1], regla: ['reglas que asoman de la mesa', -1] };
/** `suena:golpear:20+50+80` (agua en %) o `suena:cuerdas:3+5+8` (largo). Lo que vibra más deprisa suena más agudo. */
export function suena(params) {
  let [k, v, ...z] = params.split(':'); const [, s] = uno('suena', params, k, SUENAN, 'instrumento'); const xs = varios('suena', params, v, 1, 4).map((t) => num('suena', params, t, k === 'golpear' || k === 'soplar' ? 0 : 2, k === 'golpear' || k === 'soplar' ? 90 : 9, k === 'golpear' || k === 'soplar' ? 'agua en %' : 'largo')); if (z.length || new Set(xs).size !== xs.length) fallo('suena', params, 'medidas distintas');
  return { modo: k, xs, texto: xs.length > 1 ? `De más grave a más agudo: ${orden(xs, s)}` : `Suelta, para ordenar con otras: ${s > 0 ? 'cuanto más' : 'cuanto menos'} número, más agudo` };
}
export function telefono(params) { const T = { tenso: 'Se oye: la cuerda tirante lleva la vibración', flojo: 'No se oye bien: la cuerda floja no lleva la vibración', pillado: 'No se oye: la mano para la vibración de la cuerda' }; const ks = varios('telefono', params, params, 1, 3); ks.forEach((k) => uno('telefono', params, k, T, 'cuerda')); return { ks, texto: ks.map((k, i) => `${ks.length > 1 ? `${LETRAS[i]}: ` : ''}${T[k]}`).join('; ') }; }

// ---------- Plantas y experimento justo ----------
/** `macetas:sol-agua+oscuro-agua`: luz (sol, oscuro), riego (agua, seca) y, si se quiere, suelo (tierra o arena). `:resuelto` = a las tres semanas. */
export function macetas(params) {
  const mal = (m) => fallo('macetas', params, m); let [p, resuelto] = cola(params.split(':'), 'resuelto'); if (p.length > 1) mal('sobra algo');
  const xs = varios('macetas', params, p[0], 1, 4).map((t) => { const [l, r, s = 'tierra', ...z] = t.split('-'); uno('macetas', params, l, { sol: 1, oscuro: 1 }, 'luz'); uno('macetas', params, r, { agua: 1, seca: 1 }, 'riego'); uno('macetas', params, s, { tierra: 1, arena: 1 }, 'suelo'); if (z.length) mal('sobra algo'); return { luz: l, riego: r, suelo: s, fin: r === 'seca' ? 'mustia' : l === 'oscuro' ? 'palida' : s === 'arena' ? 'pequena' : 'sana' }; });
  const K = { luz: 'la luz', riego: 'el riego', suelo: 'el suelo' }, justas = []; xs.forEach((a, i) => xs.slice(i + 1).forEach((b, j) => { const d = Object.keys(K).filter((k) => a[k] !== b[k]); if (d.length === 1) justas.push({ i, j: i + 1 + j, que: d[0], texto: `${LETRAS[i]} y ${LETRAS[i + 1 + j]} para ${K[d[0]]}` }); }));
  const FIN = { mustia: 'se seca', palida: 'crece larga, floja y amarillenta', pequena: 'crece poco', sana: 'crece verde y fuerte' };
  return { xs, justas, resuelto, texto: `${xs.length > 1 ? `Parejas justas (cambia una sola cosa): ${justas.map((q) => q.texto).join('; ') || 'ninguna'}. ` : ''}A las tres semanas: ${xs.map((x, i) => `${xs.length > 1 ? `${LETRAS[i]} ` : ''}${FIN[x.fin]}`).join(', ')}` };
}

/** `objeto:clavo`: todo lo que se sabe seguro de una cosa; de lo demás dice que depende. */
export function objeto(params) {
  const c = uno('objeto', params, params, COSAS, 'cosa'), di = (v, si, no, que) => (v == null ? `${que}: depende, no se pregunta` : v ? si : no);
  return { ...c, texto: `${c.nombre[0].toUpperCase()}${c.nombre.slice(1)}. ${di(c.flota, 'Flota en agua del grifo', 'Se hunde en agua del grifo', '¿Flota?')}; ${di(c.iman, 'el imán lo atrae', 'el imán no lo atrae', '¿lo atrae el imán?')}; ${di(c.conduce, 'deja pasar la corriente de una pila', 'no deja pasar la corriente', '¿conduce?')}` };
}

/** Todas, por el nombre de su familia. */
export const FISICA = {
  electrico, imanes, electroiman, engranes, correa, poleas, balancin, palanca, rampa, equilibrio, cae, muelle, pendulo, tanque, barcos, capas, nivel, vasos, agujeros, jeringas, campana, comunicantes, mezcla, separar, cromatografia, particulas, hielos, evapora, 'globo-botella': globoBotella, velas, luz, espejo, espejos, focos, onda, suena, telefono, macetas, objeto,
};
/** La respuesta de una referencia entera: `respuesta('tanque:corcho')` → «Un tapón de corcho flota». Null si su familia no tiene física. */
export function respuesta(ref) { const i = ref.indexOf(':'), f = FISICA[ref.slice(0, i)]; return f ? f(ref.slice(i + 1)).texto : null; }
