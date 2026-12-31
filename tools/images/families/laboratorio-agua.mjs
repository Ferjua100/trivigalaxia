// Planeta Probeta, agua, mezclas, calor y aire: flotar, medir, separar, evaporar, partículas. Lo que pasa lo calcula _fisica.mjs.
import { GLOBOS, HIELOS, LETRAS, METODOS, y } from './_fisica.mjs';
import { AGUA, C, L, METAL, P, chapa, circ, duda, elip, familia, letra, linea, mesa, mover, p, pon, recta, rect, sol, vapor } from './_laboratorio.mjs';
import { usa } from './_fino.mjs';
import { azar, n } from './_trazo.mjs';

const HONDO = '#5CC3F2';
/** Agua por delante de lo que está metido: se ve a través. */
const delante = (d) => P(d, { fill: HONDO, fillOpacity: 0.38 });
/** Recipiente recto con agua hasta `alto`: x, y del fondo, ancho y alto del vaso. `dentro` va entre el agua del fondo y la de delante. */
const pecera = (x, yf, w, h, alto, dentro = '', color = AGUA) => [rect(x, yf - alto, w, alto, { fill: color }), dentro, delante(`M${n(x)} ${n(yf - alto)}h${n(w)}v${n(alto)}h${n(-w)}Z`), L(`M${n(x)} ${n(yf - alto)}q${n(w / 8)}-7 ${n(w / 4)} 0t${n(w / 4)} 0t${n(w / 4)} 0t${n(w / 4)} 0`, C.azul, 5), L(`M${n(x)} ${n(yf - h)}V${n(yf)}h${n(w)}V${n(yf - h)}`, C.tinta, 7)];

// ---------- Flotar ----------
/** Cuánto asoma cada cosa que flota (0 a 1): solo para que el dibujo parezca de verdad. */
const ASOMA = { corcho: 0.75, palo: 0.5, tronco: 0.4, lapiz: 0.45, tapon: 0.4, pluma: 0.8, hoja: 0.8, pelota: 0.8, globo: 0.9, vela: 0.2, hielo: 0.12, manzana: 0.2, naranja: 0.18, 'barco-plastilina': 0.5, barco: 0.7 };
const tanque = familia({
  id: 'tanque',
  help: 'Flotar o hundirse en agua del grifo. `tanque:corcho+piedra+llave`: de 1 a 4 cosas encima del agua, a punto de soltarse (A, B, C, D). Flotan: `corcho`, `palo`, `tronco`, `lapiz`, `tapon`, `pluma`, `hoja`, `pelota`, `globo`, `vela`, `hielo`, `manzana`, `naranja` (con piel), `barco-plastilina`, `barco`. Se hunden: `clavo`, `clip`, `tuerca`, `tornillo`, `llave`, `moneda`, `cuchara`, `anillo`, `cobre`, `canica`, `piedra`, `ladrillo`, `naranja-pelada`, `uva`, `patata`, `huevo`, `bola-plastilina`. Con `:resuelto`, ya dentro. `tanque:bloques:20+60+100`: bloques del mismo tamaño y qué parte (%) queda bajo el agua (100 = se hunde): el que más se mete es el que más pesa. `tanque:huevo-sal:dulce+mucha`: un huevo en vasos con sal `dulce` (nada), `poca` o `mucha`.',
  ejemplos: ['corcho', 'piedra', 'corcho+llave', 'tronco+moneda', 'manzana+uva+vela', 'naranja+naranja-pelada', 'bola-plastilina+barco-plastilina', 'pelota+ladrillo+hoja+canica', 'corcho+piedra+manzana:resuelto', 'bola-plastilina+barco-plastilina:resuelto', 'bloques:20+50+80', 'bloques:40+100+15', 'huevo-sal:dulce+mucha', 'huevo-sal:dulce+mucha:resuelto'],
  di: (d) => (d.modo === 'bloques' ? `${d.partes.length} bloques del mismo tamaño en el agua, unos más metidos que otros` : d.modo === 'huevo' ? `Un huevo en cada vaso: ${d.aguas.map((k) => ({ dulce: 'agua del grifo', poca: 'agua con un poco de sal', mucha: 'agua con mucha sal' })[k]).join(', ')}` : `${y(d.cosas.map((c) => c.nombre))} ${d.resuelto ? 'en un tanque de agua' : 'encima de un tanque de agua'}`),
  pinta(d) {
    if (d.modo === 'huevo') { const k = d.aguas.length, W = k * 190 + 14, sacos = { dulce: 0, poca: 1, mucha: 3 }; return [W, 300, d.aguas.map((a, i) => { const x = 25 + i * 190, f = d.flota[i]; return [pecera(x, 250, 150, 180, 150, d.resuelto ? pon('huevo', x + 75, f ? 118 : 206, 92) : ''), !d.resuelto && [pon('huevo', x + 75, 50, 84), duda(x + 75, 178, 26)], Array.from({ length: sacos[a] }, (_, j) => usa('cuchara-sal', () => mover(cucharada('sal', 0, 0), 0, 0, 0.52), x + 22 + j * 50 + (a === 'poca' ? 50 : 0), 278)), chapa(LETRAS[i], x + 132, 28, 18)]; })]; }
    if (d.modo === 'bloques') { const k = d.partes.length, u = 112, W = k * u + 56, h = 72; return [W, 262, [pecera(14, 248, W - 28, 200, 150, d.partes.map((q, i) => { const x = 28 + u * (i + 0.5), yy = q === 100 ? 248 - h - 4 : 98 - h * (1 - q / 100); return [rect(x - 38, yy, 76, h, p(C.naranja), 5), L(`M${x - 26} ${n(yy + 12)}h22`, '#FFC58A', 6)]; })), d.partes.map((q, i) => { const x = 28 + u * (i + 0.5), yy = q === 100 ? 248 - h - 4 : 98 - h * (1 - q / 100); return letra(LETRAS[i], x, yy + h / 2 + 4, 40, { color: '#fff', peso: 18, borde: C.tinta }); })]]; }
    const k = d.cosas.length, u = k > 3 ? 116 : 132, W = Math.max(250, k * u + 56), x = (i) => W / 2 + (i - (k - 1) / 2) * u, H = 330, sup = 170;
    if (!d.resuelto) return [W, H, [pecera(14, H - 12, W - 28, 176, H - 12 - sup), d.cosas.map((c, i) => [pon(c.k, x(i), 62, 96), recta(x(i), 122, x(i), 158, C.senal, 8, 18), k > 1 ? chapa(LETRAS[i], x(i), 224, 21) : duda(x(i), 240, 30)])]];
    return [W, H - 60, mover(pecera(14, H - 12, W - 28, 200, H - 12 - sup, d.cosas.map((c, i) => pon(c.k, x(i), c.flota ? sup + 45 - 90 * (ASOMA[c.k] ?? 0.3) : H - 64, 90))), 0, -60)];
  },
});
const barcos = familia({
  id: 'barcos',
  help: '`barcos:1+4+2`: de 1 a 3 barcos iguales A, B, C con 0 a 6 cajas; cuantas más llevan, más se hunden. Con `:tapados`, la carga va debajo de una lona y hay que deducirla por lo hundido que está el barco.',
  ejemplos: ['0+3', '1+4+2', '5+0+3:tapados', '2+6:tapados'],
  di: (d) => `${d.cajas.length} barcos iguales ${d.tapado ? 'con la carga tapada por una lona' : `con ${y(d.cajas.map(String))} cajas`}`,
  pinta(d) {
    const u = 176, k = d.cajas.length, W = k * u + 16, sup = 156;
    return [W, 262, [rect(0, sup, W, 106, { fill: AGUA }), d.cajas.map((q, i) => { const x = 8 + u * (i + 0.5), yy = sup - 66 + d.bajo[i]; return mover([d.tapado ? P('M-42 0C-44-52 44-52 42 0Z', p(C.lila)) : Array.from({ length: q }, (_, j) => { const f = Math.floor(j / 3); return rect(-41 + (j % 3) * 28, -26 - f * 26, 26, 26, p(C.marron, 4), 2); }), P('M-74 0H74L56 66H-56Z', p(C.rojo)), P('M-68 22H68L62 42H-62Z', p('#fff', 4))], x, yy); }), delante(`M0 ${sup}H${W}V262H0Z`), d.cajas.map((_, i) => chapa(LETRAS[i], 8 + u * (i + 0.5), 240, 18)), L(`M0 ${sup}${'q22-10 44 0'.repeat(Math.ceil(W / 44))}`, C.azul, 5)]];
  },
});
const LIQ = { miel: '#F2A93B', 'agua-salada': '#7FD0EE', agua: '#BDE6FB', aceite: '#F8E36B' };
const capas = familia({
  id: 'capas',
  help: '`capas:agua+aceite+miel`: de 2 a 4 líquidos (`miel`, `agua-salada`, `agua`, `aceite`; las dos aguas no van juntas) en sus vasos y un tubo vacío con «?». `:resuelto`: el tubo con las capas ya puestas. `:letras`: el tubo con las capas en colores que no dicen nada y letras de arriba abajo.',
  ejemplos: ['agua+aceite', 'agua+aceite+miel', 'agua+aceite:resuelto', 'agua+aceite+miel:resuelto', 'agua+aceite+miel:letras'],
  di: (d) => (d.letras ? `Un tubo con ${d.xs.length} líquidos en capas, con letras` : d.resuelto ? `Un tubo con ${d.xs.length} líquidos en capas` : `Vasos con ${y(d.xs.map((q) => q.nombre))} y un tubo vacío`),
  pinta(d) {
    const tubo = (x, capasDe) => { const h = capasDe ? 192 / capasDe.length : 0; return [capasDe && capasDe.map((q, i) => rect(x - 40, 40 + i * h, 80, h, { fill: d.letras ? ['#D9D3EE', '#B9AEE0', '#EDE8FA', '#CBC2EA'][i] : LIQ[q.k] })), capasDe && capasDe.slice(1).map((_, i) => linea(x - 40, 40 + (i + 1) * h, x + 40, 40 + (i + 1) * h, 4)), capasDe && linea(x - 40, 40, x + 40, 40, 4), L(`M${x - 40} 12V226Q${x - 40} 232 ${x - 34} 232H${x + 34}Q${x + 40} 232 ${x + 40} 226V12`, C.tinta, 7), rect(x - 58, 232, 116, 14, p(METAL), 4), d.letras ? capasDe.map((q, i) => letra(LETRAS[i], x, 40 + (i + 0.5) * h, 38, { peso: 17 })) : '']; };
    if (d.resuelto) return [230, 256, tubo(115, d.deArriba)];
    const k = d.xs.length, W = k * 118 + 200; return [W, 256, [d.xs.map((q, i) => { const x = 62 + i * 118; return [P(`M${x - 38} 120H${x + 38}L${x + 32} 206H${x - 32}Z`, { fill: LIQ[q.k] }), L(`M${x - 38} 120H${x + 38}`, C.tinta, 4), L(`M${x - 43} 92L${x - 32} 206H${x + 32}L${x + 43} 92`, C.tinta, 7), letra(q.k === 'agua-salada' ? 'agua+sal' : q.nombre, x, 230, 25, { max: 112, peso: 14 })]; }), tubo(W - 74), duda(W - 74, 136, 30)]];
  },
});

// ---------- Medir ----------
const ANCHO = { probeta: 74, vaso: 150, jarra: 158 };
/** Recipiente con rayas. `n` = nivel; `hay` = piedra dentro. */
function medidor(d, v, t, hay) {
  const alto = 226, y0 = 268, w = ANCHO[d.rec], x = d.rec === 'probeta' ? 60 : 30, yy = (q) => y0 - (q / d.max) * alto, marcas = Math.round(d.max / d.raya);
  const rayas = Array.from({ length: marcas }, (_, i) => { const q = (i + 1) * d.raya, gorda = (i + 1) % d.div === 0; return `M${x + w - 6} ${n(yy(q))}h${gorda ? -30 : -17}`; }).join('');
  return [rect(x, yy(v), w, y0 - yy(v), { fill: AGUA }), hay && pon('piedra', x + w / 2, y0 - 30, d.rec === 'probeta' ? 62 : 74), delante(`M${x} ${n(yy(v))}h${w}V${y0}h${-w}Z`), linea(x, yy(v), x + w, yy(v), 6, C.azul), L(rayas, C.tinta, 4), Array.from({ length: d.max / d.paso }, (_, i) => letra(String((i + 1) * d.paso), x + w + 9, yy((i + 1) * d.paso), 27, { ancla: 'i', peso: 14 })),
    d.rec === 'probeta' ? [L(`M${x - 8} ${y0 - alto - 28}H${x}V${y0}H${x + w}V${y0 - alto - 22}`, C.tinta, 7), P(`M${x - 20} ${y0}H${x + w + 20}V${y0 + 17}H${x - 20}Z`, p(C.morado))] : [L(`M${x - 9} ${y0 - alto - 26}L${x} ${y0 - alto - 14}V${y0 - 8}Q${x} ${y0} ${x + 9} ${y0}H${x + w - 9}Q${x + w} ${y0} ${x + w} ${y0 - 8}V${y0 - alto - 22}`, C.tinta, 7), d.rec === 'jarra' && L(`M${x} ${y0 - alto + 34}H${x - 14}Q${x - 24} ${y0 - alto + 34} ${x - 24} ${y0 - alto + 46}V${y0 - 74}Q${x - 24} ${y0 - 62} ${x} ${y0 - 58}`, C.tinta, 9)],
    letra('ml', x + w + 10, y0 - alto - 25, 21, { ancla: 'i', peso: 15, color: C.grisOsc }), t ? chapa(t, x + w / 2, y0 - alto - 14, 19) : ''];
}
const nivel = familia({
  id: 'nivel',
  help: '`nivel:probeta:30:50:10/2`: recipiente (`probeta`, `vaso`, `jarra` o `jeringa`), lo que marca, lo que cabe y la escala: un número cada 10 y 2 espacios entre número y número (aquí, una raya cada 5). Todo en mililitros. Para comparar, `nivel:probeta:20+35:50:10/2` (hasta 3, con letras). Con `:piedra=45` se dibuja antes y después de meter una piedra, y cuánto sube el agua es lo que ocupa.',
  ejemplos: ['probeta:30:50:10', 'probeta:35:50:10/2', 'probeta:64:100:20/5', 'vaso:300:500:100', 'vaso:150:400:100/2', 'jarra:700:1000:200/2', 'jeringa:6:10:2/2', 'probeta:20+35+45:50:10/2', 'probeta:40:100:20/2:piedra=70'],
  di: (d) => `${{ probeta: 'Probeta', vaso: 'Vaso medidor', jarra: 'Jarra medidora', jeringa: 'Jeringa' }[d.rec]} de ${d.max} mililitros con agua${d.xs.length > 1 ? ` (${d.xs.length} iguales, con distinto nivel)` : d.piedra !== null ? ', antes y después de meter una piedra' : ''}`,
  pinta(d) {
    if (d.rec === 'jeringa') { // tumbada: la punta a la izquierda y el émbolo a la derecha
      const una = (v, t) => { const x0 = 66, w = 270, x = x0 + (v / d.max) * w, marcas = Math.round(d.max / d.raya); return [rect(x0, 40, x - x0, 62, { fill: HONDO, fillOpacity: 0.55 }), rect(x + 14, 64, 372 - x + (x - x0) * 0.35, 14, p(METAL)), rect(x + 6 + 372 - x + (x - x0) * 0.35, 40, 14, 62, p(METAL), 4), rect(x, 40, 16, 62, p(C.negro)), P(`M${x0} 40H${x0 + w + 8}M${x0} 102H${x0 + w + 8}M${x0} 40V60L36 66H12V76H36L${x0} 82V102M${x0 + w + 8} 28V114`, p('none', 6)), L(Array.from({ length: marcas }, (_, i) => `M${n(x0 + ((i + 1) / marcas) * w)} 102v${(i + 1) % d.div === 0 ? -24 : -13}`).join(''), C.tinta, 4), Array.from({ length: d.max / d.paso }, (_, i) => letra(String((i + 1) * d.paso), x0 + (((i + 1) * d.paso) / d.max) * w, 126, 27, { peso: 14 })), letra('ml', 34, 126, 21, { peso: 15, color: C.grisOsc }), t ? chapa(t, 28, 26, 18) : '']; };
      return [500, d.xs.length * 146 + 4, d.xs.map((v, i) => mover(una(v, d.xs.length > 1 ? LETRAS[i] : ''), 0, i * 146))];
    }
    const w = d.rec === 'probeta' ? 206 : 252, W = Math.max(d.piedra !== null ? w * 2 + 46 : w * d.xs.length, 240), m = (W - (d.piedra !== null ? w * 2 + 46 : w * d.xs.length)) / 2;
    if (d.piedra !== null) return [W, 292, [mover(medidor(d, d.xs[0]), m, 0), recta(w + 4, 150, w + 44, 150, C.senal, 9, 20), mover(medidor(d, d.piedra, '', true), m + w + 46, 0)]];
    return [W, 292, d.xs.map((v, i) => mover(medidor(d, v, d.xs.length > 1 ? LETRAS[i] : ''), m + i * w, 0))];
  },
});
const vasos = familia({
  id: 'vasos',
  help: '`vasos:ancho=200+estrecho=200`: de 2 a 4 vasos A, B, C, D (`ancho`, `normal`, `estrecho`) con esos mililitros; el agua sube de verdad según el ancho del vaso. Los mililitros no se escriben.',
  ejemplos: ['ancho=200+estrecho=200', 'normal=200+normal=100+normal=300', 'ancho=400+estrecho=80', 'normal=200+estrecho=100', 'ancho=300+normal=300'],
  di: (d) => `${d.xs.length} vasos con agua: ${d.xs.map((q) => ({ ancho: 'uno ancho', normal: 'uno normal', estrecho: 'uno alto y estrecho' })[q.k]).join(', ')}`,
  pinta(d) { const ws = d.xs.map((q) => q.w + 40), W = Math.max(ws.reduce((a, b) => a + b, 0) + 10, 230); let x = 5 + (W - 10 - ws.reduce((a, b) => a + b, 0)) / 2; return [W, 292, [mesa(6, 244, W - 12), d.xs.map((q, i) => { const a = x + 20; x += ws[i]; return [pecera(a, 240, q.w, 212, q.alto), chapa(LETRAS[i], a + q.w / 2, 274, 17)]; })]]; },
});
const agujeros = familia({
  id: 'agujeros',
  help: '`agujeros:3`: una botella llena con 2 o 3 agujeros A, B, C a distinta altura, tapados con un tapón. ¿Por cuál saldrá el agua con más fuerza? `:resuelto`: los chorros de verdad (la botella está en alto).',
  ejemplos: ['2', '3', '3:resuelto'],
  di: (d) => `Botella llena de agua con ${d.k} agujeros a distinta altura${d.resuelto ? '' : ', tapados'}`,
  pinta(d) {
    const x = 40, w = 110, sup = 66, fondo = 236, H = d.resuelto ? 440 : 350, hs = Array.from({ length: d.k }, (_, i) => sup + 34 + (i * (fondo - sup - 52)) / (d.k - 1)), W = d.resuelto ? 520 : 270;
    // Torricelli: v² = 2·g·profundidad. Con y hacia abajo, la parábola es y = x² / (4·profundidad); la mesa es lo bastante alta para que el de abajo llegue más lejos.
    const chorro = (q) => { const prof = q - sup, cae = H - 14 - q, lejos = 2 * Math.sqrt(prof * cae); return L(`M${x + w} ${n(q)}Q${n(x + w + lejos / 2)} ${n(q)} ${n(x + w + lejos)} ${n(H - 14)}`, HONDO, 9); };
    return [W, H, [linea(4, H - 10, W - 4, H - 10, 7), rect(x - 26, fondo + 6, w + 30, 14, p('#E8B878'), 4), L(`M${x - 10} ${fondo + 20}V${H - 14}M${x + w - 12} ${fondo + 20}V${H - 14}`, C.tinta, 7), d.resuelto && hs.map(chorro), P(`M${x} ${sup}H${x + w}V${fondo}Q${x + w} ${fondo + 6} ${x + w - 6} ${fondo + 6}H${x + 6}Q${x} ${fondo + 6} ${x} ${fondo}Z`, { fill: AGUA }), linea(x, sup, x + w, sup, 5, C.azul), P(`M${x + 38} 10H${x + w - 38}V26Q${x + w} 40 ${x + w} 62V${fondo}Q${x + w} ${fondo + 6} ${x + w - 6} ${fondo + 6}H${x + 6}Q${x} ${fondo + 6} ${x} ${fondo}V62Q${x} 40 ${x + 38} 26Z`, p('none', 7)), hs.map((q, i) => [d.resuelto ? circ(x + w, q, 5, { fill: C.tinta }) : rect(x + w - 6, q - 9, 22, 18, p(C.marron, 4), 3), chapa(LETRAS[i], d.resuelto ? x + w - 28 : x + w + 44, q, 18)])]];
  },
});
const jeringas = familia({
  id: 'jeringas',
  help: '`jeringas:aire+agua`: jeringas sin aguja, con la punta tapada con un dedo, llenas de `aire` o de `agua` (1 a 3). ¿Se podrá apretar? `:resuelto`: después de apretar.',
  ejemplos: ['aire', 'agua', 'aire+agua', 'aire+agua:resuelto'],
  di: (d) => `${d.xs.length > 1 ? 'Jeringas' : 'Jeringa'} con la punta tapada, ${d.xs.length > 1 ? 'llenas' : 'llena'} de ${y(d.xs)}`,
  pinta(d) {
    const una = (k, t) => { const x0 = 84, x = x0 + (d.resuelto && k === 'aire' ? 104 : 190), r = azar(7); return [k === 'agua' ? rect(x0, 34, x - x0, 70, { fill: HONDO, fillOpacity: 0.6 }) : Array.from({ length: 16 }, (_, i) => circ(x0 + 14 + ((i % 8) + 0.3 * r()) * ((x - x0 - 24) / 7.4), 50 + Math.floor(i / 8) * 32 + 8 * r(), 5, { fill: C.lila })), P(`M22 50Q36 40 50 56L56 69L50 82Q36 98 22 88Z`, p('#D99A6C')), rect(x + 14, 62, 150, 14, p(METAL)), rect(x + 160, 34, 15, 70, p(METAL), 4), rect(x, 34, 17, 70, p(C.negro)), P(`M${x0} 34H300M${x0} 104H300M${x0} 34V58L56 63V75L${x0} 80V104M300 20V118`, p('none', 6)), recta(x + 226, 69, x + 184, 69, C.senal, 10, 22), t ? chapa(t, 26, 24, 18) : '']; };
    return [510, d.xs.length * 128 + 4, d.xs.map((k, i) => mover(una(k, d.xs.length > 1 ? LETRAS[i] : ''), 0, i * 128))];
  },
});

const campana = familia({
  id: 'campana',
  help: '`campana:recto` o `campana:inclinado` (o los dos, con letras: `campana:recto+inclinado`): un vaso boca abajo, con un papel pegado al fondo, que se mete en el agua. ¿Se moja el papel? `:resuelto`: ya dentro.',
  ejemplos: ['recto', 'inclinado', 'recto+inclinado', 'recto+inclinado:resuelto'],
  di: (d) => `Vaso boca abajo con un papel pegado al fondo, ${d.ks.map((k) => (k === 'recto' ? 'bien recto' : 'inclinado')).join(' / ')}${d.resuelto ? ', dentro del agua' : ', encima del agua'}`,
  pinta(d) {
    const u = 210, k = d.ks.length, W = Math.max(k * u + 10, 240), m = (W - k * u) / 2, sup = d.resuelto ? 60 : 176, H = d.resuelto ? 262 : 300, vaso = (dentro) => [dentro, P('M-26-44Q-14-58 0-48T26-44L20-26Q6-16-4-24T-22-28Z', p('#fff', 4)), L('M-40 52L-34-46Q-33-52-27-52H27Q33-52 34-46L40 52', C.tinta, 7)];
    return [W, H + (k > 1 ? 34 : 0), d.ks.map((q, i) => {
      const x = m + u * (i + 0.5), giro = q === 'inclinado' ? 38 : 0, yy = d.resuelto ? 150 : 70;
      const aire = P('M-37 40L-32-49H32L37 40Z', { fill: '#fff' });
      return [pecera(x - 92, H - 8, 184, H - sup + 18, H - 8 - sup, d.resuelto ? mover(vaso(giro ? '' : aire), x, yy, 1, giro) : ''), d.resuelto && giro ? [[-52, 96, 9], [-40, 76, 7], [-62, 72, 6], [-70, 108, 7], [-50, 122, 6]].map(([a, b, r]) => circ(x + a, b, r, p('#fff', 4))) : '', !d.resuelto && [mover(vaso(''), x, yy, 1, giro), recta(x, giro ? 122 : 130, x, 166, C.senal, 8, 18), duda(x, 236, 27)], k > 1 ? chapa(LETRAS[i], x, H + 14, 18) : ''];
    })];
  },
});
const comunicantes = familia({
  id: 'comunicantes',
  help: '`comunicantes:4:2+4+6`: dos vasos unidos por abajo. En el ancho, el agua llega a la raya 4 (de 2 a 7); el fino está tapado y tiene 2 o 3 rayas A, B, C a esas alturas (una tiene que ser la misma). `:resuelto` lo destapa.',
  ejemplos: ['4:2+4+6', '6:3+6', '3:5+1+3', '4:2+4+6:resuelto'],
  di: (d) => `Dos vasos unidos por abajo, uno ancho con agua y otro fino ${d.resuelto ? 'también con agua' : 'tapado'}, con ${d.xs.length} rayas con letras`,
  pinta(d) {
    const yy = (q) => 226 - q * 24, fondo = 226;
    return [380, 270, [P(`M30 ${yy(d.h)}H170V${fondo}H250V${d.resuelto ? yy(d.h) : fondo}H290V${fondo + 28}H30Z`, { fill: AGUA }), linea(30, yy(d.h), 170, yy(d.h), 5, C.azul), d.resuelto && linea(250, yy(d.h), 290, yy(d.h), 5, C.azul), L(`M30 16V${fondo + 28}H290V16M170 16V${fondo}H250V16`, C.tinta, 7), !d.resuelto && [rect(240, 28, 60, 192, p('#C98F55'), 4), L('M252 44V204M270 44V204M288 44V204', '#A9713C', 3)], d.xs.map((q, i) => [L(`M302 ${yy(q)}h16`, C.senal, 6), chapa(LETRAS[i], 342, yy(q), 18)])]];
  },
});

// ---------- Mezclas ----------
const GRANO = {
  sal: ['#fff', 3.4], azucar: ['#FFF7E6', 3.4], colorante: [C.azul, 3.4], arena: ['#E9C46A', 3.6], limaduras: [C.grisOsc, 3.6], piedras: ['#9EA5BF', 9], garbanzos: ['#EBC08A', 9], lentejas: ['#A3683C', 6.5], corcho: ['#D9A566', 7],
};
/** Montoncito de una sustancia: ancho `w` y base en (0, 0). */
function monton(k, w, filas = 3) {
  if (k === 'clips') return [-0.3, 0, 0.3].map((f, i) => pon('clip', f * w, -10 - (i % 2) * 9, 46, i * 35 - 30)); if (k === 'aceite') return P(`M${-w / 2} 0Q${-w / 2}-16 0-16T${w / 2} 0Z`, p(LIQ.aceite, 4));
  const [c, r] = GRANO[k], cols = Math.max(2, Math.floor(w / (r * 2.1))), fina = r < 5;
  if (fina) return [P(`M${-w / 2} 0Q${-w / 4}-${filas * 8} 0-${filas * 9}T${w / 2} 0Z`, p(c, 4)), L(Array.from({ length: Math.floor(w / 13) }, (_, i) => `M${n(-w / 2 + 10 + i * 13)} ${-4 - (i % 3) * 5}v.5`).join(''), k === 'limaduras' ? C.negro : k === 'colorante' ? C.azulOsc : k === 'arena' ? '#B98A2E' : C.gris, 5)];
  return Array.from({ length: filas }, (_, f) => Array.from({ length: cols - f }, (_, i) => circ((i - (cols - f - 1) / 2) * r * 2.1, -r - f * r * 1.7, r, p(c, 3.5)))).flat().reverse();
}
/** Vaso de agua con cosas ya reposadas. */
function vasoMezcla(v, x, yf, w = 128, h = 168, nivelA = 118) {
  const tinte = v.find((q) => q.tine), aceite = v.some((q) => q.liquido), fondo = v.filter((q) => !q.disuelve && !q.flota), arriba = v.filter((q) => q.flota && !q.liquido), a = tinte ? '#7FB4F7' : AGUA;
  return [rect(x - w / 2, yf - nivelA, w, nivelA, { fill: a }), fondo.map((q, i) => mover(monton(q.k, w - 14 - i * 16, GRANO[q.k]?.[1] > 5 ? 2 : 3), x, yf - 4 - i * (GRANO[fondo[0].k]?.[1] > 5 ? 30 : 20))), delante(`M${x - w / 2} ${yf - nivelA}h${w}v${nivelA}h${-w}Z`), aceite && [rect(x - w / 2, yf - nivelA - 4, w, 30, { fill: LIQ.aceite }), linea(x - w / 2, yf - nivelA + 26, x + w / 2, yf - nivelA + 26, 4)], linea(x - w / 2, yf - nivelA - (aceite ? 4 : 0), x + w / 2, yf - nivelA - (aceite ? 4 : 0), 5, aceite ? C.dorado : C.azul), arriba.map((q) => Array.from({ length: 5 }, (_, i) => circ(x - w / 2 + 16 + i * ((w - 32) / 4), yf - nivelA - 3 + (i % 2) * 4, 8, p(GRANO[q.k][0], 3.5)))), L(`M${x - w / 2} ${yf - h}V${yf - 6}Q${x - w / 2} ${yf} ${x - w / 2 + 6} ${yf}H${x + w / 2 - 6}Q${x + w / 2} ${yf} ${x + w / 2} ${yf - 6}V${yf - h}`, C.tinta, 7)];
}
const cucharada = (k, x, yy) => mover([L('M34-2L74-22', C.tinta, 13), L('M34-2L74-22', METAL, 5), P('M-38-6H38Q34 16 0 16T-38-6Z', p(METAL)), k === 'aceite' ? P('M-34-6Q0-18 34-6Z', p(LIQ.aceite, 4)) : mover(monton(k, 60, 2), 0, -6)], x, yy);
const mezcla = familia({
  id: 'mezcla',
  help: '`mezcla:sal+arena+aceite`: de 1 a 4 vasos de agua (A, B, C, D) y lo que se va a echar en cada uno, en una cuchara. Dos o tres cosas en el mismo vaso, con punto: `mezcla:arena.sal`. Sustancias: `sal`, `azucar` y `colorante` se disuelven; `arena`, `piedras`, `garbanzos`, `lentejas`, `limaduras` y `clips` van al fondo; `aceite` y `corcho` quedan arriba. `:resuelto`: después de remover y esperar (sirve para deducir qué se echó).',
  ejemplos: ['sal', 'arena', 'aceite', 'sal+arena', 'azucar+piedras+aceite', 'arena.sal', 'sal+arena+aceite:resuelto', 'corcho+colorante+azucar:resuelto', 'arena.aceite:resuelto', 'arena.corcho+sal+piedras.aceite:resuelto'],
  di: (d) => (d.resuelto ? `${d.vasos.length > 1 ? `${d.vasos.length} vasos` : 'Un vaso'} de agua después de echar algo, remover y esperar` : `${d.vasos.length > 1 ? 'Vasos' : 'Vaso'} de agua y, en la cuchara, ${d.vasos.map((v) => y(v.map((q) => q.nombre))).join(' / ')}`),
  pinta(d) {
    const k = d.vasos.length, u = 164, W = Math.max(k * u + 8, 220), m = (W - k * u) / 2, top = d.resuelto ? 0 : 86, H = 196 + top + (k > 1 ? 46 : 14), yf = 196 + top;
    return [W, H, d.vasos.map((v, i) => { const x = m + u * (i + 0.5); return [vasoMezcla(d.resuelto ? v : [], x, yf), !d.resuelto && [v.map((q, j) => cucharada(q.k, x - 14 + (j % 2 ? 10 : 0), 44 + j * 46)), v.length === 1 && recta(x - 14, 70, x - 14, 112, C.senal, 7, 16)], k > 1 ? chapa(LETRAS[i], x, yf + 26, 18) : ''].flat(); })];
  },
});
/** Vaso que se vuelca encima del colador con la mezcla de agua. */
const jarro = (d, tinte) => [L('M112 24Q150 24 150 82', tinte, 20), d.xs.map((q, i) => mover(monton(q.k, 40, 1), 150, 74 - i * 22)), mover([rect(-34, -48, 68, 74, { fill: tinte }), d.xs.map((q, i) => mover(monton(q.k, 54, 2), 0, 24 - i * 18)), L('M-34-62V26H34V-62', C.tinta, 7)], 66, 44, 1, 62)];
const separar = familia({
  id: 'separar',
  help: '`separar:método:cosa.cosa`: un montaje para separar una mezcla, con «?» en el resultado. Métodos: `colador` (deja pasar lo pequeño y los líquidos), `filtro` (embudo con papel: solo pasan el agua y lo disuelto), `iman` (en seco), `evaporar` (al sol). Cosas: `agua`, `sal`, `azucar`, `colorante`, `arena`, `piedras`, `garbanzos`, `lentejas`, `corcho`, `limaduras`, `clips`. `:resuelto`: qué queda y qué pasa.',
  ejemplos: ['colador:garbanzos.arena', 'colador:agua.lentejas', 'filtro:agua.arena', 'filtro:agua.arena.sal', 'filtro:agua.sal', 'iman:arena.limaduras', 'iman:lentejas.clips', 'evaporar:agua.sal', 'colador:garbanzos.arena:resuelto', 'filtro:agua.arena:resuelto', 'iman:arena.limaduras:resuelto', 'evaporar:agua.sal:resuelto'],
  di: (d) => `Una mezcla de ${y([...(d.agua ? ['agua'] : []), ...d.xs.map((q) => q.nombre)])} y ${METODOS[d.metodo]}`,
  pinta(d) {
    const tinte = d.xs.some((q) => q.tine) ? '#7FB4F7' : AGUA, bandeja = (ks, x, yy, w = 150) => [ks.map((q, i) => mover(monton(q.k, 74, 2), x - (ks.length - 1) * 34 + i * 68, yy)), P(`M${x - w / 2} ${yy - 14}L${x - w / 2 + 14} ${yy + 6}H${x + w / 2 - 14}L${x + w / 2} ${yy - 14}`, p('none', 7)), linea(x - w / 2 + 14, yy + 6, x + w / 2 - 14, yy + 6, 7)];
    const mezclada = (x, yy, w) => { const a = d.xs; return [d.agua && P(`M${x - w / 2} ${yy - 34}H${x + w / 2}L${x + w / 2 - 22} ${yy + 8}H${x - w / 2 + 22}Z`, { fill: tinte }), a.filter((q) => !(d.agua && q.disuelve)).map((q, i, l) => mover(monton(q.k, 66, 2), x + (i - (l.length - 1) / 2) * 52, yy + 4))]; };
    if (d.metodo === 'evaporar') { const x = 150; const plato = (cosa) => [cosa, L(`M20 190Q26 236 60 236H240Q274 236 280 190`, C.tinta, 7)]; return d.resuelto ? [300, 262, [sol(238, 52), plato(mover(monton(d.xs[0].k, 190, 2), x, 232))]] : [300, 262, [sol(238, 52), plato([P('M22 200Q28 234 60 234H240Q272 234 278 200Z', { fill: tinte }), linea(24, 200, 276, 200, 5, C.azul)]), duda(120, 130, 30)]]; }
    if (d.metodo === 'iman') { const m = (x, yy) => mover([P('M-44 50V0A44 44 0 0 1 44 0V50H18V0A18 18 0 0 0-18 0V50Z', p(C.rojo)), P('M-44 30H-18V50H-44ZM18 30H44V50H18Z', p(METAL))], x, yy); return d.resuelto ? [360, 280, [m(110, 60), d.queda.map((q) => [-31, 31].map((s) => mover(monton(q.k, 52, 2), 110 + s, 112, 1, 180))), recta(186, 118, 186, 66, C.senal, 8, 18), bandeja(d.pasa, 190, 250, 190)]] : [360, 280, [m(180, 60), recta(180, 128, 180, 168, C.senal, 8, 18), bandeja(d.xs, 180, 250, 200)]]; }
    const x = 150, abajo = (cosa) => [cosa, L(`M84 222V312Q84 320 92 320H208Q216 320 216 312V222`, C.tinta, 7)], filtro = d.metodo === 'filtro';
    const caldo = [d.agua && [rect(84, 262, 132, 58, { fill: tinte }), linea(84, 262, 216, 262, 5, C.azul)], d.pasa.filter((q) => !(d.agua && q.disuelve)).map((q, i, l) => mover(monton(q.k, 90 / l.length, 2), x + (i - (l.length - 1) / 2) * 50, 316))];
    const criba = filtro ? [P('M70 74H230L166 160V214H134V160Z', p('#E3E7F2')), P('M84 74H216L150 158Z', p('#fff', 4))] : [P('M64 84A86 86 0 0 0 236 84Z', p(METAL)), L('M90 108h.5M118 108h.5M146 108h.5M174 108h.5M202 108h.5M104 126h.5M132 126h.5M160 126h.5M188 126h.5M130 146h.5M158 146h.5', C.tinta, 9), linea(52, 84, 248, 84, 9), L('M248 84h46', C.tinta, 13)];
    const arriba = (ks, agua) => { const base = filtro ? 128 : 84, solidos = ks.filter((q) => !(agua && q.disuelve)); return [agua && (filtro ? P('M92 82H208L150 156Z', { fill: tinte }) : ''), mover(solidos.map((q, i, l) => mover(monton(q.k, filtro ? 46 : 78, 2), (i - (l.length - 1) / 2) * (filtro ? 30 : 62), 0)), x, base)]; };
    const alza = !d.resuelto && !filtro && d.agua ? 40 : 0; return [304, 330 + alza, mover(d.resuelto ? [criba, arriba(d.queda, false), abajo(caldo), d.agua && L('M150 218v26', HONDO, 9)] : [criba, filtro ? arriba(d.xs, d.agua) : d.agua ? jarro(d, tinte) : arriba(d.xs, false), abajo(duda(x, 274, 27))], 0, alza)];
  },
});
const COLT = { amarillo: C.amarillo, rosa: C.rosa, azul: C.azul, naranja: C.naranja };
const cromatografia = familia({
  id: 'cromatografia',
  help: '`cromatografia:azul+rosa,azul,amarillo+azul`: de 1 a 4 tiras de papel A, B, C, D mojadas por abajo; el agua ha subido y ha separado los colores que llevaba la tinta de cada rotulador. Colores: `amarillo`, `rosa`, `azul`, `naranja` (cada uno sube siempre hasta la misma altura).',
  ejemplos: ['azul+rosa', 'azul+rosa,amarillo+azul', 'azul+amarillo,rosa,azul+amarillo', 'azul+rosa+amarillo,naranja+rosa,azul,rosa+amarillo'],
  di: (d) => `${d.xs.length > 1 ? `${d.xs.length} tiras` : 'Una tira'} de papel con manchas de colores a distinta altura`,
  pinta(d) { const u = 92, k = d.xs.length, W = Math.max(k * u + 30, 200), m = (W - k * u) / 2, alto = 200; return [W, k > 1 ? 292 : 268, [rect(10, 216, W - 20, 46, { fill: AGUA }), d.xs.map((t, i) => { const x = m + u * (i + 0.5); return [P(`M${x - 26} 14H${x + 26}V244H${x - 26}Z`, p('#fff')), t.map((c) => elip(x, 210 - ({ amarillo: 0.84, rosa: 0.62, azul: 0.4, naranja: 0.18 })[c] * alto, 19, 14, { fill: COLT[c] })), L(`M${x - 14} 204h28`, C.gris, 3), k > 1 && chapa(LETRAS[i], x, 276, 15)]; }), delante(`M10 216H${W - 10}V262H10Z`), linea(12, 14, W - 12, 14, 7, C.marron), L(`M10 200V256Q10 262 16 262H${W - 16}Q${W - 10} 262 ${W - 10} 256V200`, C.tinta, 6)]]; },
});

// ---------- Partículas ----------
const bola = (x, yy, c = C.azul, r = 11) => circ(x, yy, r, p(c, 3.5));
/** Dieciocho bolitas en una caja de 170 × 170: el mismo número en los tres estados. */
const POS = {
  solido: Array.from({ length: 18 }, (_, i) => [30 + (i % 6) * 22, 156 - Math.floor(i / 6) * 22]),
  liquido: [[14, 156], [38, 158], [61, 154], [85, 158], [108, 155], [132, 158], [156, 154], [25, 135], [50, 134], [74, 136], [97, 133], [120, 136], [145, 133], [15, 115], [62, 113], [86, 114], [133, 113], [157, 132]],
  gas: [[18, 20], [70, 14], [122, 30], [156, 12], [42, 52], [94, 58], [146, 66], [14, 86], [64, 92], [116, 98], [158, 108], [36, 122], [84, 130], [130, 140], [18, 156], [62, 160], [104, 158], [156, 156]],
};
const cola = (x, yy, a, l = 18) => { const dx = Math.cos(a) * l, dy = Math.sin(a) * l; return L(`M${n(x + dx * 0.75)} ${n(yy + dy * 0.75)}L${n(x + dx * 1.5)} ${n(yy + dy * 1.5)}`, C.grisOsc, 3.5); };
/** La estela de una bolita pegada a la pared apunta hacia dentro. */
const hacia = (a, b, giro) => { const lado = (v) => (v < 34 ? 1 : v > 138 ? -1 : 0), dx = lado(a), dy = lado(b); return dx || dy ? Math.atan2(dy || 0.35 * Math.sin(giro), dx || 0.35 * Math.cos(giro)) : giro; };
const particulas = familia({
  id: 'particulas',
  help: '`particulas:solido+liquido+gas`: de 1 a 3 cajas A, B, C con el mismo número de bolitas en cada estado. `particulas:jeringa` (el aire de una jeringa tapada, antes y después de apretar), `particulas:globo` (un globo frío y el mismo globo caliente) y `particulas:azucar` (un terrón en agua, al echarlo y después de un rato). Nunca cambia cuántas hay ni su tamaño.',
  ejemplos: ['solido', 'gas', 'liquido+solido', 'gas+solido+liquido', 'jeringa', 'globo', 'azucar'],
  di: (d) => ({ jeringa: 'Bolitas de aire en una jeringa tapada, antes y después de apretar', globo: 'Un globo frío y el mismo globo caliente, con sus bolitas de aire', azucar: 'Un terrón de azúcar en agua, al echarlo y después de un rato, visto por partículas' })[d.modo] ?? `${d.ks.length > 1 ? `${d.ks.length} cajas` : 'Una caja'} con bolitas que son partículas`,
  pinta(d) {
    const caja = (x, cont, t) => [rect(x, 8, 172, 172, p('#fff', 6), 6), mover(cont, x, 8), t ? chapa(t, x + 86, 204, 19) : ''];
    if (d.modo === 'estados') { const k = d.ks.length; return [k * 196 + 8, k > 1 ? 230 : 190, d.ks.map((e, i) => caja(16 + i * 196, POS[e].map(([a, b], j) => [e === 'gas' && cola(a, b, hacia(a, b, j * 2.1)), usa('bola', () => bola(0, 0), a, b)]), k > 1 ? LETRAS[i] : ''))]; }
    if (d.modo === 'azucar') { const agua = Array.from({ length: 36 }, (_, i) => [16 + (i % 6) * 28 + (Math.floor(i / 6) % 2) * 6, 15 + Math.floor(i / 6) * 28]), t = new Set([14, 15, 20, 21, 26, 27]), s = new Set([1, 9, 17, 24, 28, 34]), hoja = (z) => agua.map(([a, b], i) => (z.has(i) ? usa('dulce', () => rect(-10, -10, 20, 20, p(C.amarillo, 3.5), 4), a, b) : usa('agua', () => bola(0, 0, C.agua, 10), a, b))); return [430, 232, [caja(16, hoja(t)), recta(196, 94, 232, 94, C.senal, 9, 20), caja(242, hoja(s)), usa('agua', () => bola(0, 0, C.agua, 10), 86, 208), letra('agua', 104, 208, 24, { ancla: 'i' }), usa('dulce', () => rect(-10, -10, 20, 20, p(C.amarillo, 3.5), 4), 236, 208), letra('azúcar', 254, 208, 24, { ancla: 'i' })]]; }
    if (d.modo === 'jeringa') { const una = (w) => { const r = azar(5); return [Array.from({ length: 12 }, (_, i) => bola(74 + 16 + (i % 6) * ((w - 32) / 5) + (w > 150 ? 8 * r() : 0), 40 + Math.floor(i / 6) * 34 + (w > 150 ? 14 * r() - 7 : 0), C.lila, 9)), rect(74 + w + 14, 50, 330 - w - 74 - 14 + w * 0.42, 14, p(METAL)), rect(74 + w, 20, 16, 74, p(C.negro)), rect(330 + w * 0.42, 24, 14, 66, p(METAL), 4), P('M74 20H300M74 94H300M74 20V46L48 50V64L74 68V94M300 8V106', p('none', 6)), rect(30, 44, 20, 26, p(C.marron), 4)]; }; return [440, 250, [una(196), recta(200, 112, 200, 134, C.senal, 8, 16), mover(una(100), 0, 138)]]; }
    const g = (x, yy, r, k) => { const z = azar(3); return [circ(x, yy, r, p(C.rosaClaro, 6)), P(`M${x - 9} ${yy + r + 14}H${x + 9}L${x} ${yy + r - 1}Z`, p(C.rosa)), Array.from({ length: 12 }, (_, i) => { const a = i * 2.4 + 0.3, q = r * 0.86 * Math.sqrt((i + 0.6) / 12), bx = x + Math.cos(a) * q, by = yy + Math.sin(a) * q; return [cola(bx, by, a * 3.1, k), usa('aire', () => bola(0, 0, C.azul, 8), bx, by)]; })]; };
    return [430, 250, [g(98, 128, 72, 9), pon('hielo', 34, 214, 56), pon('hielo', 164, 214, 56), recta(188, 118, 224, 118, C.senal, 9, 20), g(320, 112, 98, 20), sol(226, 222, 15)]];
  },
});

// ---------- Calor y aire ----------
const PLATO = (x, yy, w = 120) => P(`M${x - w / 2} ${yy}H${x + w / 2}Q${x + w / 2 - 10} ${yy + 18} ${x + w / 2 - 26} ${yy + 18}H${x - w / 2 + 26}Q${x - w / 2 + 10} ${yy + 18} ${x - w / 2} ${yy}Z`, p('#fff'));
const GUANTE = (x, yy) => mover([P('M-34 40V-8C-34-30-26-52-6-54C16-56 26-38 26-18V-10C32-22 48-26 50-14C50 0 36 14 26 20V40Z', p(C.naranja)), rect(-40, 34, 72, 22, p(C.amarillo), 6), L('M-20-10l8 8l8-8l8 8l8-8M-20 12l8 8l8-8l8 8l8-8', '#fff', 5)], x, yy);
const hielos = familia({
  id: 'hielos',
  help: '`hielos:plato+guante+sol`: 2 o 3 cubitos de hielo iguales A, B, C en sitios distintos: `sol`, `plato` (a la sombra), `guante` (a la sombra, dentro de un guante de lana), `congelador`. ¿Cuál se derrite antes? `:resuelto`: pasado un rato.',
  ejemplos: ['plato+guante', 'sol+plato', 'plato+sol+guante', 'sol+congelador+plato', 'plato+guante:resuelto'],
  di: (d) => `Cubitos de hielo iguales: ${d.ks.map((k) => HIELOS[k][0]).join('; ')}`,
  pinta(d) {
    const u = 158, k = d.ks.length, W = k * u + 8, m = Math.max(...d.dura.filter((v) => v < 50));
    return [W, 254, d.ks.map((q, i) => { const x = 4 + u * (i + 0.5), derr = d.resuelto && q !== 'congelador' && d.dura[i] < m, h = (yy) => (derr ? [elip(x, yy + 26, 44, 9, p(C.agua, 4)), pon('hielo', x, yy + 6, 46)] : pon('hielo', x, yy, 92)); return [q === 'congelador' ? [rect(x - 62, 48, 124, 150, p('#E3E7F2'), 10), rect(x - 48, 62, 96, 122, p('#fff', 5), 6), L(`M${x - 48} 156H${x + 48}`, C.tinta, 5), h(118), L(`M${x + 34} 74v22M${x + 25} 79l18 12M${x + 43} 79l-18 12`, C.azul, 4)] : [mesa(x - 70, 196, 140, 12), q === 'guante' ? [GUANTE(x, 140), mover([circ(0, 0, 24, p('#fff', 4)), pon('hielo', 0, 0, 40)], x + 46, 74)] : [h(148), PLATO(x, 176)], q === 'sol' ? sol(x + 34, 54, 24) : ''], chapa(LETRAS[i], x, 232, 18)]; })];
  },
});
const evapora = familia({
  id: 'evapora',
  help: '`evapora:plato+vaso+botella`: la misma cantidad de agua en 2 o 3 recipientes A, B, C (`plato`, `vaso`, `botella`), al `sol` si no se dice nada o a la `sombra`: `evapora:plato-sol+plato-sombra`. ¿Cuál se seca antes? Sirve para el experimento justo.',
  ejemplos: ['plato+vaso', 'plato+vaso+botella', 'plato-sol+plato-sombra', 'plato-sombra+vaso-sol', 'plato-sol+plato-sombra+vaso-sol'],
  di: (d) => `La misma agua en ${d.xs.map((q) => `${{ plato: 'un plato', vaso: 'un vaso', botella: 'una botella' }[q.k]} ${q.sitio === 'sol' ? 'al sol' : 'a la sombra'}`).join(' / ')}`,
  pinta(d) {
    const u = 166, k = d.xs.length, W = k * u + 8;
    return [W, 280, d.xs.map((q, i) => { const x = 4 + u * (i + 0.5), yf = 214; return [q.sitio === 'sol' ? sol(x, 46, 22) : [P(`M${x - 66} 70Q${x} -8 ${x + 66} 70Q${x + 44} 58 ${x + 22} 70Q${x} 58 ${x - 22} 70Q${x - 44} 58 ${x - 66} 70Z`, p(C.morado)), L(`M${x} 64V96`, C.tinta, 6)], mesa(x - 74, yf + 2, 148, 12),
      q.k === 'plato' ? [P(`M${x - 64} ${yf - 16}H${x + 64}L${x + 50} ${yf - 3}H${x - 50}Z`, { fill: AGUA }), L(`M${x - 62} ${yf - 15}H${x + 62}`, C.azul, 5), L(`M${x - 70} ${yf - 24}Q${x - 58} ${yf - 1} ${x - 46} ${yf - 1}H${x + 46}Q${x + 58} ${yf - 1} ${x + 70} ${yf - 24}`, C.tinta, 7)] : q.k === 'vaso' ? pecera(x - 32, yf, 64, 92, 40) : [rect(x - 30, yf - 50, 60, 50, { fill: AGUA }), L(`M${x - 30} ${yf - 50}h60`, C.azul, 5), L(`M${x - 10} ${yf - 112}V${yf - 88}Q${x - 30} ${yf - 78} ${x - 30} ${yf - 60}V${yf - 6}Q${x - 30} ${yf} ${x - 24} ${yf}H${x + 24}Q${x + 30} ${yf} ${x + 30} ${yf - 6}V${yf - 60}Q${x + 30} ${yf - 78} ${x + 10} ${yf - 88}V${yf - 112}`, C.tinta, 7)], chapa(LETRAS[i], x, 256, 18)]; })];
  },
});
const globoBotella = familia({
  id: 'globo-botella',
  help: '`globo-botella:caliente`: una botella con un globo en la boca (de 1 a 3, con letras si son varias): `caliente` (metida en agua caliente), `fria` (en agua con hielo), `bicarbonato` (con vinagre y el bicarbonato dentro del globo), `agua-bicarbonato` (con agua en vez de vinagre). El globo sale sin hinchar; `:resuelto` enseña cómo acaba.',
  ejemplos: ['caliente', 'fria', 'bicarbonato', 'caliente+fria', 'bicarbonato+agua-bicarbonato', 'caliente+fria:resuelto', 'bicarbonato+agua-bicarbonato:resuelto'],
  di: (d) => d.ks.map((k) => `${GLOBOS[k][0]}, con un globo en la boca`).join(' / '),
  pinta(d) {
    const u = 176, k = d.ks.length, W = Math.max(k * u + 8, 220), m = (W - k * u) / 2;
    return [W, k > 1 ? 336 : 300, d.ks.map((q, i) => {
      const x = m + u * (i + 0.5), yf = 268, s = d.resuelto ? d.sopla[i] : 0, r = s === 2 ? 48 : s === 1 ? 32 : 0, dentro = q.endsWith('bicarbonato'), blanco = '#fff';
      const globo = r ? [circ(x, 116 - r, r, p(C.rosa)), P(`M${x - 13} 118H${x + 13}L${x + 9} ${112 - 2}H${x - 9}Z`, p(C.rosa)), L(`M${x - r * 0.5} ${116 - r * 1.2}q${r * 0.1}-${r * 0.3} ${r * 0.35}-${r * 0.4}`, '#fff', 6)] : [P(`M${x - 14} 122V104Q${x - 14} 96 ${x - 6} 94Q${x + 36} 84 ${x + 44} 108Q${x + 50} 134 ${x + 34} 136Q${x + 22} 132 ${x + 26} 118Q${x + 24} 106 ${x + 14} 108V122Z`, p(C.rosa)), dentro && s === 0 && !d.resuelto ? L(`M${x + 30} 122h.5M${x + 38} 128h.5M${x + 34} 114h.5`, blanco, 6) : ''];
      const botella = [dentro && [rect(x - 34, 212, 68, 52, { fill: q === 'bicarbonato' ? '#F7E7B0' : AGUA }), linea(x - 34, 212, x + 34, 212, 4)], d.resuelto && q === 'bicarbonato' && [[-18, 206], [4, 198], [20, 208], [-6, 226], [14, 232], [-20, 238]].map(([a, b]) => circ(x + a, b, 6, p('#fff', 3))), L(`M${x - 13} 114V146Q${x - 34} 158 ${x - 34} 180V260Q${x - 34} 268 ${x - 26} 268H${x + 26}Q${x + 34} 268 ${x + 34} 260V180Q${x + 34} 158 ${x + 13} 146V114`, C.tinta, 7)];
      const bano = !dentro && [rect(x - 72, 226, 144, 58, { fill: q === 'caliente' ? '#FFC9C2' : AGUA, fillOpacity: 0.75 }), L(`M${x - 72} 204V276Q${x - 72} 284 ${x - 64} 284H${x + 64}Q${x + 72} 284 ${x + 72} 276V204`, C.tinta, 7), q === 'caliente' ? [vapor(x - 56, 196, 0.8), vapor(x + 48, 196, 0.8)] : [pon('hielo', x - 52, 232, 40), pon('hielo', x + 52, 234, 40)]];
      return [botella, bano, globo, k > 1 ? chapa(LETRAS[i], x, 314, 18) : ''];
    })];
  },
});
const velas = familia({
  id: 'velas',
  help: '`velas:pequeno+grande`: 2 o 3 velas iguales A, B, C tapadas a la vez con frascos de distinto tamaño (`pequeno`, `mediano`, `grande`) o `sin-frasco`. ¿Cuál se apaga antes? En la pregunta, que lo haga una persona adulta.',
  ejemplos: ['pequeno+grande', 'grande+pequeno+mediano', 'mediano+sin-frasco', 'sin-frasco+pequeno+grande'],
  di: (d) => `Velas iguales encendidas: ${d.ks.map((k) => (k === 'sin-frasco' ? 'una sin tapar' : `una bajo un frasco ${{ pequeno: 'pequeño', mediano: 'mediano', grande: 'grande' }[k]}`)).join(', ')}`,
  pinta(d) {
    const T = { pequeno: [66, 112], mediano: [104, 148], grande: [150, 196], 'sin-frasco': [60, 100] }, k = d.ks.length, ws = d.ks.map((q) => T[q][0] + 34), W = Math.max(ws.reduce((a, b) => a + b, 0) + 12, 250); let x0 = 6 + (W - 12 - ws.reduce((a, b) => a + b, 0)) / 2;
    return [W, 268, [mesa(4, 214, W - 8, 12), d.ks.map((q, i) => { const x = x0 + ws[i] / 2, [w, h] = T[q]; x0 += ws[i]; return [rect(x - 11, 160, 22, 52, p(C.lila)), L(`M${x} 160V150`, C.tinta, 5), P(`M${x} 122q17 19 0 29q-17-10 0-29Z`, p(C.amarillo, 4)), q !== 'sin-frasco' && [P(`M${x - w / 2} 212V${212 - h + 26}Q${x - w / 2} ${212 - h} ${x - w / 2 + 26} ${212 - h}H${x + w / 2 - 26}Q${x + w / 2} ${212 - h} ${x + w / 2} ${212 - h + 26}V212Z`, { ...p(C.celeste, 6), fillOpacity: 0.22 }), L(`M${x - w / 2 + 13} ${212 - h + 34}v${h * 0.3}`, '#fff', 6)], chapa(LETRAS[i], x, 246, 17)]; })]];
  },
});

export const familias = [tanque, barcos, capas, nivel, vasos, agujeros, jeringas, campana, comunicantes, mezcla, separar, cromatografia, particulas, hielos, evapora, globoBotella, velas];
