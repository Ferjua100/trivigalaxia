// Cómo se llaman las partes de los monumentos (con flecha) y las formas de arcos y columnas, para Planeta Maravilla. El castillo por partes está en construcciones.mjs.
import { fallo, lista, svg as lienzo, diagrama as conFlechas } from './_trazo.mjs';
import { C, MARMOL, MARMOL2, P, PIEDRA2, SOMBRA, agua, caja, circ, espejo, g, hueco, junta, linea, n, ojiva, pinta, poli, pon, rayas, recorta, rect, serie, suelo } from './_piedra.mjs';

// Todo va dentro de un grupo: al optimizar, los atributos repetidos suben a él y el dibujo pesa una cuarta parte menos.
const svg = (w, h, cuerpo) => lienzo(w, h, g(cuerpo));
const diagrama = (d) => conFlechas({ ...d, dibuja: (ks) => g(d.dibuja(ks)) });
/** Un diagrama con flechas que además tiene formas sueltas (`arco:herradura`): [nombre, dibujo]. */
const conFormas = (diag, formas, ayuda) => ({
  ...diag, list: () => [...Object.keys(formas), ...diag.list().filter((p) => p !== 'entero')], names: (p) => formas[p]?.[0] ?? diag.names(p),
  help: `Formas: ${lista(formas)}. ${ayuda} Además, ${diag.help}`.replace(/, o `[a-z-]+:entero` sin flechas/, ''),
  render: (p) => (Object.hasOwn(formas, p) ? svg(...formas[p][1]()) : diag.render(p)),
});

// ---------- Arcos: el mismo muro de piedra con otra forma de hueco ----------
const G = Math.PI / 180;
const en = (cx, cy, r, a) => [cx + r * Math.cos(a * G), cy - r * Math.sin(a * G)];
const pt = ([x, y]) => `${n(x)} ${n(y)}`;
/** Arco de un solo centro, de `desde` a 180 − desde grados: medio punto (0), herradura (menos de 0) o rebajado (más de 0). */
const deUnCentro = (cy, r, desde, k) => {
  const [a, b] = [en(180, cy, r, 180 - desde), en(180, cy, r, desde)]; const [e, f] = [en(180, cy, r + 46, 180 - desde), en(180, cy, r + 46, desde)]; const largo = desde < 0 ? 1 : 0;
  return { hueco: `M${n(a[0])} 392V${n(a[1])}A${r} ${r} 0 ${largo} 1 ${pt(b)}V392Z`, aro: `M${pt(e)}A${r + 46} ${r + 46} 0 ${largo} 1 ${pt(f)}L${pt(b)}A${r} ${r} 0 ${largo} 0 ${pt(a)}Z`,
    juntas: serie(k - 1, (i) => { const an = desde + ((180 - 2 * desde) * (i + 1)) / k; return `M${pt(en(180, cy, r, an))}L${pt(en(180, cy, r + 46, an))}`; }).join('') };
};
const FORMAS = {
  medio: () => deUnCentro(206, 82, 0, 9), herradura: () => deUnCentro(186, 88, -34, 11), rebajado: () => deUnCentro(254, 104, 38, 7),
  apuntado: () => { // dos arcos, cada uno con el centro en el arranque del otro
    const R = 164; const juntas = serie(8, (i) => { const a = 180 - ((i % 4) + 1) * 12.6; const [q, w] = [en(262, 212, R, a), en(262, 212, R + 46, a)]; return i < 4 ? `M${pt(q)}L${pt(w)}` : `M${n(360 - q[0])} ${n(q[1])}L${n(360 - w[0])} ${n(w[1])}`; }).join('');
    return { hueco: `M98 392V212A${R} ${R} 0 0 1 180 70A${R} ${R} 0 0 1 262 212V392Z`, aro: `M52 212A${R + 46} ${R + 46} 0 0 1 180 19A${R + 46} ${R + 46} 0 0 1 308 212H262A${R} ${R} 0 0 0 180 70A${R} ${R} 0 0 0 98 212Z`, juntas };
  },
  lobulado: () => { // cinco lóbulos sobre medio punto
    const p = serie(6, (i) => en(180, 206, 82, 180 - i * 36)); const d = p.slice(1).map((q) => `A29 29 0 0 1 ${pt(q)}`).join('');
    return { hueco: `M${n(p[0][0])} 392V206${d}V392Z`, aro: `M44 206A136 136 0 0 1 316 206H262${p.slice(0, 5).reverse().map((q) => `A29 29 0 0 0 ${pt(q)}`).join('')}Z`, juntas: serie(8, (i) => { const a = 20 * (i + 1); return `M${pt(en(180, 206, 112, a))}L${pt(en(180, 206, 136, a))}`; }).join('') };
  },
  dintel: () => ({ hueco: 'M98 392V156H262V392Z', aro: 'M52 102H308V156H52Z', juntas: '' }),
};
const dibujaArco = (tipo, ks = []) => { const { hueco: h, aro, juntas } = FORMAS[tipo](); return [
  rect(14, 14, 332, 378, pinta('#E3D6BA', 7), 6), rayas('M34 60h34M290 50h36M30 300h30M34 350h34M300 270h30M292 330h36M296 372h30M30 250h26M312 210h20M26 130h20M314 130h20', '#C3B48F', 6), P(aro, pinta('#C9A86B', 6)), juntas && P(juntas, pinta('none', 5)),
  ks.includes('clave') ? P('M166 125L158 80Q180 76 202 80L194 125Z', pinta('#FFD03A', 6)) : '', ks.includes('dovela') ? P(`M${pt(en(180, 206, 82, 40))}L${pt(en(180, 206, 128, 40))}A128 128 0 0 1 ${pt(en(180, 206, 128, 20))}L${pt(en(180, 206, 82, 20))}A82 82 0 0 0 ${pt(en(180, 206, 82, 40))}Z`, pinta('#FFD03A', 6)) : '', P(h, pinta('#fff', 7)), P('M8 392H352', pinta('none', 14)), P('M8 392H352', pinta('none', 5, '#F4EFE2'))]; };
const lamina = (tipo) => () => [360, 406, dibujaArco(tipo)];
const arco = conFormas(diagrama({
  id: 'arco', w: 360, h: 406, nombre: 'Arco de medio punto',
  extra: 'Preguntar: la clave es la última piedra que se pone y la que cierra el arco; las dovelas tienen forma de cuña y por eso se sujetan unas a otras; dónde se ve cada forma: medio punto, en un acueducto o en una iglesia románica; herradura, en la Mezquita de Córdoba; apuntado, en una catedral gótica; lobulado, en la Aljafería de Zaragoza; dintel, en un templo griego. Ojo: ya están el de medio punto (arte-musica-4-080), el de herradura (arte-musica-4-081) y los estilos con su arco (arte-musica-3-205).',
  partes: { clave: ['la clave (la piedra del centro)', 180, 112, 180, 110], dovela: ['una dovela', 276, 156, 60, 110], pilar: ['el pilar', 58, 330, 270, 80] }, dibuja: (ks) => dibujaArco('medio', ks),
}), { 'medio-punto': ['Arco de medio punto', lamina('medio')], herradura: ['Arco de herradura', lamina('herradura')], apuntado: ['Arco apuntado u ojival', lamina('apuntado')], lobulado: ['Arco lobulado', lamina('lobulado')], rebajado: ['Arco rebajado', lamina('rebajado')], dintel: ['Dintel (puerta recta, sin arco)', lamina('dintel')] },
'Todas son el mismo muro: solo cambia la forma del hueco.');

// ---------- Columnas ----------
const FUSTE = (y, pie, col = '#FBF6E9') => [P(`M84 ${pie}L92 ${y}H188L196 ${pie}Z`, pinta(col, 7)), rayas(`M106 ${y + 14}L101 ${pie - 14}M123 ${y + 14}L121 ${pie - 14}M140 ${y + 14}V${pie - 14}M157 ${y + 14}L159 ${pie - 14}M174 ${y + 14}L179 ${pie - 14}`, '#C9BC97', 6)];
const BASA = [rect(72, 368, 136, 18, pinta(MARMOL2, 6), 9), rect(62, 386, 156, 22, pinta(MARMOL, 6), 10), rect(50, 408, 180, 24, pinta(MARMOL2, 6))];
const hoja = [P('M0 0C-20-10-24-40-12-58-6-68 8-68 12-58 24-40 20-10 0 0Z', pinta('#DCE8C6', 5)), P('M0-6V-44', pinta('none', 4))];
const COL = {
  dorica: ['Columna dórica', () => [280, 440, [P('M20 408H260V432H20Z', pinta(MARMOL2, 6)), FUSTE(92, 408), P('M92 92Q84 72 62 62H218Q196 72 188 92Z', pinta('#FBF6E9', 6)), rect(48, 30, 184, 32, pinta(MARMOL, 6))]]],
  jonica: ['Columna jónica', () => [280, 440, [FUSTE(100, 370), BASA, P('M52 46H228V78Q184 96 140 96T52 78Z', pinta('#FBF6E9', 6)), [[56, 82], [224, 82]].map(([x, y]) => [circ(x, y, 33, pinta('#FBF6E9', 7)), P(`M${x - 19} ${y + 2}a19 19 0 1 1 20 18a12 12 0 1 1 11-13`, pinta('none', 6))]), rect(36, 24, 208, 24, pinta(MARMOL, 6))]]],
  corintia: ['Columna corintia', () => [280, 440, [FUSTE(138, 370), BASA, P('M88 138Q90 80 58 48H222Q190 80 192 138Z', pinta('#FBF6E9', 6)), P('M62 66a14 14 0 1 0 14-14M218 66a14 14 0 1 1-14-14', pinta('none', 6)), pon('p1', hoja, [[116, 112, 0.92], [164, 112, 0.92], [140, 108, 1], [98, 138], [182, 138], [140, 138, 1.05]]), rect(38, 24, 204, 24, pinta(MARMOL, 6))]]],
  salomonica: ['Columna salomónica', () => { const d = `M90 98${serie(4, (i) => `Q${i % 2 ? 62 : 74} ${116 + i * 68} 92 ${132 + i * 68}T90 ${166 + i * 68}`).join('')}V370H190V${98 + 272}${serie(4, (i) => `Q${i % 2 ? 222 : 210} ${352 - i * 68} 190 ${336 - i * 68}T190 ${302 - i * 68}`).join('')}Z`;
    return [280, 440, [P(d, pinta('#E9B24A', 7)), recorta('c1', d, rayas(serie(5, (i) => `M86 ${150 + i * 54}Q140 ${150 + i * 54} 194 ${104 + i * 54}`).join(''), '#A8741E', 9)), P(d, pinta('none', 7)), P(serie(4, (i) => `M${110 + (i % 2) * 44} ${168 + i * 54}h.1`).join(''), pinta('none', 20)), P(serie(4, (i) => `M${110 + (i % 2) * 44} ${168 + i * 54}h.1`).join(''), pinta('none', 12, C.verde)), BASA, P('M90 98Q88 66 60 48H220Q192 66 190 98Z', pinta('#E9B24A', 6)), rect(42, 24, 196, 24, pinta(MARMOL, 6))]]; }],
};
const columna = conFormas(diagrama({
  id: 'columna', w: 280, h: 440, nombre: 'Columna',
  extra: 'Preguntar: en qué se distinguen mirando solo la parte de arriba; cuál no tiene basa y se apoya en el suelo (la dórica); la salomónica se retuerce como una trenza y las más famosas están en la basílica de San Pedro, en Roma. Ojo: ya se une cada orden con su capitel (arte-musica-4-204) y está el corintio (arte-musica-4-078).',
  partes: { capitel: ['el capitel', 140, 70, 60, 150], fuste: ['el fuste', 150, 240, 90, 130], basa: ['la basa', 170, 398, 90, 110] }, dibuja: () => COL.jonica[1]()[2],
}), COL, 'Se distinguen por lo de arriba: lisa, con dos caracoles, con hojas o retorcida entera.');

// ---------- Catedral gótica por fuera ----------
const piedra = '#EFE4CC'; const piedra2 = '#D6C7A4';
const catedral = diagrama({
  id: 'catedral', nombre: 'Catedral gótica por fuera', w: 640, h: 560,
  extra: 'Preguntar para qué sirve cada parte: el arbotante es un arco que lleva el empuje del techo hasta el contrafuerte, y así los muros pueden tener ventanas grandes; la gárgola echa lejos el agua de la lluvia; el pináculo pesa y ayuda a sujetar el contrafuerte; las figuras de la portada cuentan historias. Ojo: ya está el nombre del rosetón (arte-musica-4-219).',
  partes: {
    aguja: ['la aguja', 224, 96, 290, 100], torre: ['la torre (el campanario)', 224, 262, 250, 200], roseton: ['el rosetón', 320, 300, 40, 210], portada: ['la portada', 320, 462, 150, 110], arbotante: ['un arbotante', 128, 300, 300, 90], contrafuerte: ['un contrafuerte', 60, 430, 270, 70],
    pinaculo: ['un pináculo', 580, 226, 40, 76], gargola: ['una gárgola', 498, 190, 45, 96], vidriera: ['una vidriera', 416, 386, 90, 190],
  },
  dibuja: (ks) => [
    espejo(640, [P('M82 330Q92 250 176 226V262Q112 280 104 330ZM82 420Q92 350 176 330V364Q112 378 104 420Z', pinta(piedra, 6)), rect(34, 268, 52, 256, pinta(piedra2, 6)), rect(26, 380, 68, 144, pinta(piedra2, 6)), P('M32 270L60 216L88 270Z', pinta(piedra, 6)), circ(60, 214, 6, pinta(piedra2, 4)), P('M176 190L140 192Q128 186 132 200L142 208 176 206Z', pinta('#8E94AE', 5)),
      P('M190 178L224 30L258 178Z', pinta('#C9CCDA', 6)), rayas('M208 104L246 134M240 104L202 134M198 146L252 172M250 146L196 172', PIEDRA2, 5), P('M224 30V8M216 15h16', pinta('none', 5)), rect(176, 178, 96, 346, pinta(piedra, 6)), P('M171 178L182 130 193 178ZM255 178L266 130 277 178Z', pinta(piedra, 5)), junta([[192, 204, 26, 92], [230, 204, 26, 92]], ojiva, SOMBRA, 5), rect(170, 312, 108, 12, pinta(piedra2, 5))]),
    rect(272, 206, 96, 318, pinta(piedra, 6)), poli([[262, 210], [320, 156], [378, 210]], pinta(piedra2, 6)), circ(320, 286, 44, pinta('#fff', 6)), pon('p3', [P('M0-10C-9-18-9-34 0-38 9-34 9-18 0-10Z', pinta('#3D83F5', 3))], serie(8, (i) => [320, 286, 1, i * 45])), circ(320, 286, 9, pinta(C.rojo, 4)), rect(266, 342, 108, 12, pinta(piedra2, 5)),
    pon('p2', [P(ojiva(-25, 340, 50, 92), pinta(C.azul, 6)), rayas('M0 346v84M-22 380h44M-22 406h44', C.tinta, 4), P('M-12 368v.1M12 394v.1', pinta('none', 13, C.amarillo)), P('M12 368v.1M-12 394v.1M-12 420v.1M12 420v.1', pinta('none', 13, C.rojo)), P(ojiva(-26, 448, 52, 76), pinta('#5B4636', 5))], [[224, 0], [416, 0]]),
    P('M262 524V424Q264 378 320 356 376 378 378 424V524Z', pinta(piedra2, 6)), P('M276 524V430Q278 392 320 374 362 392 364 430V524Z', pinta('#C9B78F', 5)), P(ojiva(292, 402, 56, 122), pinta('#5B4636', 6)), rayas('M320 410V520', '#8A6A4C', 5),
    P('M464 190L500 192Q512 186 508 200L498 208 464 206Z', pinta(ks.includes('gargola') ? '#FFD03A' : '#8E94AE', 5)), P('M494 187l4-10 6 11', pinta('#8E94AE', 4)), P('M508 204Q522 214 522 250', pinta('none', 7, C.agua)), suelo(640, 532),
  ],
});

// ---------- Templo clásico y puente romano ----------
const templo = diagrama({
  id: 'templo', nombre: 'Templo griego', w: 560, h: 420, extra: 'Preguntar: el friso es la banda con relieves que hay encima de las columnas; el capitel, lo de arriba de cada columna. Ojo: ya está el nombre del frontón (arte-musica-4-104): pregunta por otra parte o por su forma.',
  partes: { fronton: ['el frontón', 280, 92, 0, 80], friso: ['el friso', 280, 154, 330, 140], capitel: ['un capitel', 151, 190, 290, 130], columna: ['una columna', 473, 280, 80, 90], escalinata: ['la escalinata', 280, 382, 180, 60] },
  dibuja: (ks) => [
    poli([[280, 30], [530, 126], [30, 126]], pinta('#F4EFE2', 7)), poli([[280, 58], [434, 114], [126, 114]], pinta(ks.includes('fronton') ? '#FFE08A' : '#DDD3BA', 5)), rect(38, 126, 484, 18, pinta('#F4EFE2', 6)), rect(44, 144, 472, 30, pinta(ks.includes('friso') ? '#FFE08A' : '#DDD3BA', 6)), rayas(serie(12, (i) => `M${62 + i * 38} 150v18M${70 + i * 38} 150v18M${78 + i * 38} 150v18`).join(''), '#A8986F', 4),
    serie(6, (i) => { const x = 58 + i * 80.6; return [P(`M${n(x)} 350L${n(x + 4)} 202H${n(x + 38)}L${n(x + 42)} 350Z`, pinta('#FFFBF0', 6)), rayas(`M${n(x + 14)} 212V340M${n(x + 28)} 212V340`, '#CFC4A6', 5), P(`M${n(x - 6)} 176h54v12h-54zM${n(x - 2)} 188h46l-6 14h-34z`, pinta(ks.includes('capitel') ? '#FFE08A' : '#F4EFE2', 5))]; }), [[40, 350, 480], [24, 368, 512], [8, 386, 544]].map(([x, y, w]) => rect(x, y, w, 18, pinta('#F4EFE2', 6))),
  ],
});
const puente = diagrama({
  id: 'puente', nombre: 'Puente romano de piedra', w: 640, h: 380, extra: 'Preguntar: el tajamar es una cuña que corta el agua para que empuje menos al pilar; a cada hueco se le llama «ojo», y este es un puente de tres ojos; el pretil evita que alguien se caiga.',
  partes: { arco: ['un arco (un ojo)', 320, 214, 200, 110], pilar: ['un pilar', 214, 244, 230, 130], tajamar: ['un tajamar', 444, 290, 110, 96], pretil: ['el pretil (la barandilla de piedra)', 320, 82, 0, 70] },
  dibuja: (ks) => [
    P('M8 160Q320 40 632 160V322H8Z', pinta('#E3D6BA', 7)), P('M8 160Q320 40 632 160V126Q320 6 8 126Z', pinta('#F4EFE2', 7)), rayas(serie(15, (i) => { const x = 48 + i * 38.900; const y = 143 - 60 * (1 - ((x - 320) / 312) ** 2); return `M${n(x)} ${n(y - 11)}v22`; }).join(''), '#B9A98A', 6), P('M8 160Q320 40 632 160', pinta('none', 7)),
    P('M52 322V262A52 52 0 0 1 156 262V322ZM236 322V214A84 84 0 0 1 404 214V322ZM484 322V262A52 52 0 0 1 588 262V322Z', pinta('#E2F4FF', 7)), rayas('M30 200h28M96 184h28M176 168h30M214 130h30M400 130h30M440 168h30M520 184h28M584 200h28M184 220h28M430 220h28M300 104h40M176 290h12M450 290h12', '#B9A98A', 6),
    agua(640, 308, 64, [[70, 338], [280, 342], [350, 330], [530, 338]]), P('M184 328V262L210 238 236 262V328Q210 342 184 328ZM404 328V262L430 238 456 262V328Q430 342 404 328Z', pinta(ks.includes('tajamar') ? '#FFD03A' : '#D6C7A4', 6)), P('M210 238V334M430 238V334', pinta('none', 4)),
  ],
});
const mezquita = diagrama({
  id: 'mezquita', nombre: 'Mezquita por fuera', w: 560, h: 470, extra: 'Preguntar: desde el minarete se llama a rezar; en el patio hay agua para lavarse antes. Ojo: ya están el alminar (historia-3-114) y qué edificio es (cultura-2-124).',
  partes: { minarete: ['el minarete o alminar', 468, 250, 110, 80], cupula: ['la cúpula', 214, 170, 320, 120], patio: ['el patio, con una fuente para lavarse', 214, 408, 200, 60], puerta: ['la puerta', 214, 330, 250, 170] },
  dibuja: () => [
    rect(440, 110, 56, 270, pinta('#FDF3DC', 6)), rect(428, 190, 80, 18, pinta(C.dorado, 5)), P('M436 112C434 74 462 68 468 42 474 68 502 74 500 112Z', pinta('#2F9E8F', 6)), linea(468, 44, 468, 16, 6), junta([[458, 134, 20, 38], [458, 236, 20, 38], [458, 304, 20, 38]], hueco, SOMBRA, 4),
    rect(50, 214, 330, 166, pinta('#FDF3DC', 7)), P('M112 216C80 130 184 108 214 52 244 108 348 130 316 216Z', pinta('#2F9E8F', 7)), rayas('M150 200C140 150 190 120 206 92M278 200C288 150 238 120 222 92', '#1F7A6E', 6), linea(214, 54, 214, 30, 7), P('M222 6a16 16 0 1 0 6 24a18 18 0 0 1-6-24z', pinta(C.dorado, 4)),
    P('M176 380V306C162 276 200 268 214 246 228 268 266 276 252 306V380Z', pinta(SOMBRA, 6)), [90, 300].map((x) => P(`M${x} 330V290C${x - 6} 272 ${x + 18} 266 ${x + 24} 252C${x + 30} 266 ${x + 54} 272 ${x + 48} 290V330Z`, pinta('#9AD9CF', 5))), P('M8 454L50 380H510L552 454Z', pinta('#F0DDB4', 6)), P('M176 420a38 14 0 0 1 76 0v12a38 14 0 0 1-76 0z', pinta('#E4E7F1', 6)), P('M176 420a38 14 0 0 1 76 0a38 14 0 0 1-76 0z', pinta(C.agua, 5)), rayas('M214 418v-22M206 402q-12 0-14 12M222 402q12 0 14 12', '#5CC3F2', 5),
  ],
});

// ---------- Un castillo por dentro: lo que no se ve en `castillo:` ----------
const tierra = '#C9A071'; const muro = '#C9CCDA';
const persona = (x, y, ropa, pelo) => [P(`M${x - 9} ${y}V${y - 26}Q${x} ${y - 36} ${x + 9} ${y - 26}V${y}Z`, pinta(ropa, 4)), circ(x, y - 38, 9, pinta(C.piel, 4)), P(`M${x - 9} ${y - 40}a9 9 0 0 1 18 0z`, pinta(pelo, 4))];
const interior = diagrama({
  id: 'castillo-dentro', nombre: 'Castillo medieval por dentro', w: 680, h: 512,
  extra: 'Es un corte, como una casa de muñecas. Preguntar para qué servía cada sitio: por el adarve andaban los guardias, en lo alto de la muralla; el aljibe guardaba el agua de la lluvia por si los rodeaba el enemigo y no podían salir; el patio de armas era para reunirse y entrenar; la despensa estaba abajo, en lo más fresco y seguro. Las partes de fuera están en `castillo:`.',
  partes: {
    adarve: ['el adarve (el camino de los guardias)', 142, 204, 50, 100], establo: ['el establo', 196, 330, 40, 120], patio: ['el patio de armas', 268, 366, 0, 150], pozo: ['el pozo', 340, 338, 35, 100], aljibe: ['el aljibe (el depósito de agua)', 284, 462, 270, 120],
    salon: ['el salón', 520, 262, 275, 170], despensa: ['la despensa', 592, 352, 90, 110], dormitorio: ['el dormitorio', 520, 166, 280, 170],
  },
  dibuja: () => [
    P('M6 384H674V492Q674 504 662 504H18Q6 504 6 492Z', pinta(tierra, 6)), rayas('M40 420h34M96 466h40M560 430h40M470 474h34M610 480h30', '#A67C50', 6),
    P('M248 484V440Q328 392 408 440V484Z', pinta('#EFE4CC', 6)), P('M248 484V450H408V484Z', pinta(C.agua, 6)), P('M316 416V384H340V416', pinta('#5B4636', 5)), rayas('M264 467q10-8 20 0t20 0M340 467q10-8 20 0t20 0', '#fff', 5),
    P('M22 384V176H50V208H112V384Z', pinta(muro, 7)), rayas('M36 240h30M70 270h28M36 304h30M72 338h28M306 364h18', PIEDRA2, 5), P('M112 208H178V222H112ZM168 222L114 262', pinta(C.marron, 6)), persona(84, 206, C.rojo, '#8E94AE'), P('M102 208V140', pinta('none', 5)), P('M102 122l6 11-6 11-6-11z', pinta('#fff', 4)),
    P('M114 384V300H226V384Z', pinta('#7A5A40', 6)), P('M138 384Q136 322 164 308L166 292 178 304Q194 308 210 330 212 344 200 344L182 340Q178 352 184 384Z', pinta('#D08F55', 5)), P('M160 308Q142 320 140 348', pinta('none', 9)), P('M180 320h.1', pinta('none', 8)), P('M114 354H226V384H114ZM150 354V384M188 354V384', pinta(C.marron, 5)), P('M112 266L242 296V310H112Z', pinta(C.dorado, 6)),
    P('M294 384V344H362V384Z', pinta(muro, 6)), P('M302 344V290M354 344V290M328 290V320', pinta('none', 6)), P('M288 290L328 262 368 290Z', pinta('#C96A3E', 6)), P('M318 320h20l-3 18h-14z', pinta(C.marron, 5)),
    P('M560 74V24', pinta('none', 6)), P('M562 26L604 40 562 54Z', pinta(C.rojo, 5)), P('M430 384V72H462V94H494V72H526V94H562V72H594V94H626V72H658V384Z', pinta(muro, 7)), P('M454 116H634V192H454ZM454 206H634V284H454ZM454 298H634V384H454Z', pinta('#FFF3D6', 5)),
    P('M548 192V166H626V192Z', pinta('#CDB8FF', 5)), P('M556 156h22v12h-22z', pinta('#fff', 5)), P('M540 130H634V148Q610 158 587 146 562 158 540 148Z', pinta(C.morado, 5)), P(hueco(474, 134, 24, 36), pinta(C.agua, 5)),
    P('M590 284V232H630V284Z', pinta('#D6C7A4', 5)), P('M600 284Q596 266 610 252 624 266 620 284Z', pinta(C.naranja, 5)), persona(486, 284, C.azul, C.marronOsc), P('M508 262H578M518 262V284M568 262V284', pinta('none', 8)), rayas('M530 253h12M552 253h12', C.verde, 8),
    junta([[466, 344], [502, 344]], (x, y) => `M${x} ${y}q15-6 30 0q6 20 0 40h-30q-6-20 0-40z`, C.marron, 5), P('M464 364h70', pinta('none', 5)), P('M552 384Q544 350 562 346L558 336H574L570 346Q590 350 582 384ZM594 384Q588 360 602 356L600 348H614L611 356Q626 360 620 384Z', pinta('#F0DDB4', 5)),
    P('M8 384H672', pinta('none', 7)),
  ],
});

// ---------- La Gran Pirámide, por dentro ----------
const dentro = diagrama({
  id: 'piramide-dentro', nombre: 'La Gran Pirámide por dentro', w: 680, h: 460, extra: 'Es un corte: así están de verdad los pasillos y las cámaras de la pirámide de Keops. Preguntar: ¿estaba llena de habitaciones? No, casi todo es piedra maciza; cómo se llega a la cámara del rey: subiendo por la gran galería; la de la reina se llama así, pero allí no se enterró a ninguna reina; la subterránea se quedó sin terminar.',
  partes: { 'camara-rey': ['la cámara del rey', 384, 232, 60, 130], 'camara-reina': ['la cámara de la reina', 346, 298, 90, 180], 'gran-galeria': ['la gran galería', 292, 270, 330, 120], 'camara-subterranea': ['la cámara subterránea', 372, 414, 90, 150], entrada: ['la entrada', 82, 308, 290, 70] },
  dibuja: () => [
    P('M6 346H674V440Q674 452 662 452H18Q6 452 6 440Z', pinta('#D9B47A', 6)), poli([[40, 348], [340, 30], [640, 348]], pinta('#F0D08E', 8)), rayas('M130 256H300M420 256H550M200 182H480M264 112H416M64 326H110M400 326H616', '#D9A95A', 5), P('M76 312L322 412M140 338L236 298H330', pinta('none', 22)), P('M76 312L322 412M140 338L236 298H330', pinta('none', 11, '#6B4A3A')),
    P('M226 296L350 238V262L240 312Z', pinta('#B5813C', 6)), rect(352, 214, 56, 40, pinta('#FFE08A', 6)), P('M352 204h56M352 192h56M350 182L380 164 410 182Z', pinta('#E9BD74', 5)), P('M326 314V290L346 274 366 290V314Z', pinta('#FFE08A', 6)), rect(322, 396, 74, 34, pinta('#FFE08A', 6)), P('M66 318L86 294 98 306 80 326Z', pinta('#6B4A3A', 5)), circ(616, 64, 32, pinta(C.amarillo, 6)),
  ],
});

// ---------- Vistos desde arriba, como los vería un dron: para pensar la forma, no el nombre ----------
const cesped = rect(8, 8, 304, 304, pinta('#A9DB8C', 6), 22);
const cruzada = (a, l, x = 160, y = 160) => `M${x - a} ${y - l}H${x + a}V${y - a}H${x + l}V${y + a}H${x + a}V${y + l}H${x - a}V${y + a}H${x - l}V${y - a}H${x - a}Z`;
const puntos = (l, grueso, col) => { const d = l.map(([x, y]) => `M${n(x)} ${n(y)}h.1`).join(''); return [P(d, pinta('none', grueso + 7)), P(d, pinta('none', grueso, col))]; };
const elipse = (rx, ry, prop) => P(`M${160 - rx} 160a${rx} ${ry} 0 0 1 ${2 * rx} 0a${rx} ${ry} 0 0 1 ${-2 * rx} 0z`, prop);
const ARRIBA = {
  piramide: ['Una pirámide', () => [rect(8, 8, 304, 304, pinta('#F3DCA2', 6), 22), poli([[50, 50], [270, 50], [160, 160]], pinta('#F0D08E', 6)), poli([[270, 50], [270, 270], [160, 160]], pinta('#C99A55', 6)), poli([[50, 270], [270, 270], [160, 160]], pinta('#D9B06A', 6)), poli([[50, 50], [50, 270], [160, 160]], pinta('#E3BE86', 6))]],
  anfiteatro: ['Un anfiteatro romano', () => [cesped, elipse(134, 108, pinta('#E9CE98', 7)), elipse(108, 82, pinta('#F5DDAE', 5)), elipse(82, 56, pinta('#E9CE98', 5)), P(serie(20, (i) => { const a = (i * Math.PI) / 10; return `M${n(160 + 60 * Math.cos(a))} ${n(160 + 36 * Math.sin(a))}L${n(160 + 130 * Math.cos(a))} ${n(160 + 104 * Math.sin(a))}`; }).join(''), pinta('none', 4)), elipse(58, 34, pinta('#FFF3DA', 6))]],
  'templo-griego': ['Un templo griego', () => [rect(8, 8, 304, 304, pinta('#E9DCC0', 6), 22), rect(88, 28, 144, 264, pinta('#F4EFE2', 6)), rect(98, 38, 124, 244, pinta('#fff', 5)), rect(130, 82, 60, 156, pinta('#DDD3BA', 6)), puntos([...serie(6, (i) => [110 + i * 20, 52]), ...serie(6, (i) => [110 + i * 20, 268]), ...serie(11, (i) => [110, 70 + i * 18]), ...serie(11, (i) => [210, 70 + i * 18])], 5, '#F7EACB')]],
  catedral: ['Una catedral con planta de cruz', () => [cesped, P('M124 292V206H52V130H124V76Q128 30 160 28 192 30 196 76V130H268V206H196V292Z', pinta('#D9713F', 7)), rect(100, 252, 44, 44, pinta('#EFE4CC', 6)), rect(176, 252, 44, 44, pinta('#EFE4CC', 6)), P('M160 40V286M58 168H262', pinta('none', 5)), circ(160, 168, 30, pinta('#C9CCDA', 6)), circ(160, 168, 7, pinta('#fff', 5)), rayas('M136 92h48M136 116h48M136 222h48M136 244h48M76 146v44M100 146v44M220 146v44M244 146v44', '#A84E27', 4)]],
  'cruz-griega': ['Una iglesia con los cuatro brazos iguales', () => [rect(8, 8, 304, 304, pinta('#E3A070', 6), 22), rect(38, 38, 244, 244, pinta('#8E4A34', 6)), P(cruzada(38, 106), pinta('#F0B48A', 7)), P(cruzada(25, 82), pinta('none', 5)), P(cruzada(12, 56), pinta('#D9835E', 5))]],
  'castillo-redondo': ['Un castillo redondo con la torre aparte', () => [cesped, P('M196 128L238 88', pinta('none', 26)), P('M196 128L238 88', pinta('none', 14, '#EBCB90')), circ(140, 176, 96, pinta('#EBCB90', 7)), [[62, 118], [62, 234], [214, 238]].map(([x, y]) => circ(x, y, 24, pinta('#F5DDAE', 6))), circ(140, 176, 78, pinta('#F5DDAE', 5)), circ(140, 176, 46, pinta('#D9B06A', 6)), circ(252, 74, 34, pinta('#F5DDAE', 7)), circ(252, 74, 18, pinta('#EBCB90', 5)), circ(140, 176, 9, pinta('#8E94AE', 5))]],
  cromlech: ['Un círculo de piedras de la Prehistoria', () => [cesped, circ(160, 160, 122, { fill: '#93CC74' }), serie(12, (i) => `<rect x="-20" y="-126" width="40" height="26" rx="8" fill="${i % 2 ? '#C9CCDA' : '#AEB3C8'}" stroke="${C.tinta}" stroke-width="6" transform="translate(160 160) rotate(${i * 30})"/>`), serie(5, (i) => `<rect x="-24" y="-64" width="48" height="22" rx="7" fill="#DADCE8" stroke="${C.tinta}" stroke-width="6" transform="translate(160 160) rotate(${i * 56 - 112})"/>`)]],
  monasterio: ['Un monasterio con muchos patios', () => [rect(8, 8, 304, 304, pinta('#E9DCC0', 6), 22), rect(120, 14, 80, 40, pinta('#5B6B94', 6)), rect(42, 48, 236, 232, pinta('#5B6B94', 7)), junta([[60, 66, 40, 40], [60, 124, 40, 40], [60, 182, 40, 40], [220, 66, 40, 40], [220, 124, 40, 40], [220, 182, 40, 40], [60, 236, 40, 28], [220, 236, 40, 28], [128, 206, 64, 58]], caja, '#8BD06B', 5), rect(124, 82, 72, 96, pinta('#7F8BB0', 6)), circ(160, 126, 27, pinta('#C9CCDA', 6)), circ(160, 126, 6, pinta('#fff', 4)), junta([[34, 40], [256, 40], [34, 258], [256, 258]], (x, y) => caja(x, y, 30, 30), '#C9CCDA', 6)]],
};
const arriba = {
  id: 'desde-arriba', help: `\`desde-arriba:<cual>\`: un edificio visto desde el cielo, como en una foto de dron. Hay: ${lista(ARRIBA)}. Para «¿De qué es este plano?» o «¿Qué forma tiene por arriba?»: emparejan bien con \`monumento:piramide\`, \`monumento:anfiteatro\`, \`monumento:templo-griego\`, \`catedral:entero\`, \`monumento:lalibela\` (cruz-griega), \`monumento:castillo-de-bellver\` (castillo-redondo), \`monumento:cromlech\` y \`monumento:monasterio-del-escorial\`. En el texto alternativo describe la forma («un cuadrado con dos rayas cruzadas»), no el edificio.`,
  list: () => Object.keys(ARRIBA), names: (p) => ARRIBA[p]?.[0], render(p) { if (!Object.hasOwn(ARRIBA, p)) fallo('desde-arriba', p, `hay: ${lista(ARRIBA)}`); return svg(320, 320, ARRIBA[p][1]()); },
};

// ---------- Cómo se construye un arco: cuatro pasos para ordenar ----------
const PASOS = { 'arco-1': 'Dos pilares de piedra', 'arco-2': 'La cimbra: un arco de madera entre los pilares', 'arco-3': 'Las dovelas se apoyan en la madera; falta la clave', 'arco-4': 'El arco terminado, ya sin la madera' };
const paso = (k) => {
  const c = [200, 214]; const r = 74; const R = 122; const an = 180 / 9; const p = (rr, a) => pt(en(...c, rr, a));
  const dovela = (i) => `M${p(r, 180 - i * an)}L${p(R, 180 - i * an)}A${R} ${R} 0 0 1 ${p(R, 180 - (i + 1) * an)}L${p(r, 180 - (i + 1) * an)}A${r} ${r} 0 0 0 ${p(r, 180 - i * an)}Z`;
  const pilar = (x) => [214, 254, 294].map((y) => rect(x, y, 48, 40, pinta(y === 254 ? '#D6C7A4' : '#E3D6BA', 6)));
  const madera = [P('M132 214V330M268 214V330', pinta('none', 17)), P('M132 214V330M268 214V330', pinta('none', 7, C.marron)), P(`M126 214A74 74 0 0 1 274 214Z`, pinta('#D9A46F', 6)), P('M200 142V212M200 212L150 162M200 212L250 162', pinta('none', 6)), P('M126 222H274', pinta('none', 17)), P('M126 222H274', pinta('none', 7, C.marron))];
  return [k === 2 || k === 3 ? madera : '', pilar(78), pilar(274), k >= 3 ? P(serie(9, (i) => (k === 3 && i === 4 ? '' : dovela(i))).join(''), pinta('#C9A86B', 6)) : '', k === 4 ? P(dovela(4), pinta('#FFD03A', 6)) : '',
    k === 3 ? [P('M200 10V44', pinta('none', 6)), P('M186 46L178 88Q200 84 222 88L214 46Z', pinta('#FFD03A', 6)), P('M200 44L186 48M200 44L214 48', pinta('none', 5))] : '', k === 1 ? [P('M150 334L158 304H196L204 334ZM206 334L212 310H244L252 334Z', pinta('#C9A86B', 6))] : '', suelo(400, 340)];
};
const obra = {
  id: 'obra', help: `\`obra:arco-1\` a \`obra:arco-4\`: los cuatro pasos para hacer un arco de piedra, en su orden (${Object.values(PASOS).join('; ')}). Para ordenar con dibujos y para «¿para qué sirve la madera?» (sujeta las piedras hasta que se pone la última).`,
  list: () => Object.keys(PASOS), names: (p) => PASOS[p], render(p) { if (!Object.hasOwn(PASOS, p)) fallo('obra', p, `hay: ${lista(PASOS)}`); return svg(400, 352, paso(Number(p.slice(5)))); },
};
export const familias = [interior, arco, columna, catedral, templo, puente, mezquita, dentro, arriba, obra];
