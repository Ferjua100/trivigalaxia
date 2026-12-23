// Diagramas del cuerpo humano, para primaria: partes por fuera, esqueleto, órganos y sentidos.
import { C, P, circ, diagrama, elip, fallo, g, linea, lista, mover, n, pinta, rect, svg } from './_trazo.mjs';

const PIEL = C.piel; const SOMBRA = C.pielOsc; const PELO = '#5B3524';
const doble = (d, ancho, color, borde = 6) => [P(d, pinta('none', ancho + borde * 2)), P(d, pinta('none', ancho, color))];
const espejo = (cosas, W) => [cosas, g(cosas, { transform: `translate(${W} 0) scale(-1 1)` })];

// ---------- Por fuera ----------
const cuerpo = diagrama({
  id: 'cuerpo', nombre: 'Cuerpo humano', w: 380, h: 580,
  partes: {
    cabeza: ['cabeza', 272, 66, 65, 90], cuello: ['cuello', 200, 174, 90, 140], hombro: ['hombro', 258, 204, 50, 100], brazo: ['brazo', 281, 262, 62, 96], codo: ['codo', 301, 298, 80, 90], antebrazo: ['antebrazo', 306, 324, 85, 90],
    muneca: ['muñeca', 318, 346, 85, 90], mano: ['mano', 328, 372, 100, 90], pecho: ['pecho', 180, 232, 265, 180], barriga: ['barriga', 180, 306, 265, 180], muslo: ['muslo', 224, 434, 95, 104], rodilla: ['rodilla', 222, 460, 90, 110], pierna: ['pierna', 222, 502, 90, 110],
    tobillo: ['tobillo', 220, 536, 85, 110], pie: ['pie', 240, 555, 100, 104],
  },
  // La cabeza es todo (pelo, frente, cara): se rodea entera en vez de señalar un punto.
  dibuja: (ks) => [
    espejo([
      doble('M136 206C116 236 92 264 82 296C74 320 66 334 58 352', 30, PIEL), circ(50, 370, 22, pinta(PIEL, 6)), P('M66 352Q80 360 80 376', pinta('none', 14)), P('M66 354Q78 360 79 374', pinta('none', 5, PIEL)), doble('M136 206C116 236 92 264 82 296C74 320 66 334 58 352', 30, PIEL, 0),
      ks.includes('brazo') ? P('M121 229C108 247 96 266 88 283', { ...pinta('none', 24, '#FF8A66'), strokeLinecap: 'butt' }) : '', P('M42 380v9M51 383v9M60 380v8', pinta('none', 4)), P('M80 276q-8 8-6 20', pinta('none', 4, SOMBRA)),
      doble('M160 400C158 440 156 490 156 540', 38, PIEL), P('M176 532V566H118Q112 548 138 540Z', pinta(PIEL, 6)), rect(140, 520, 33, 26, { fill: PIEL }), P('M142 452q14 14 28 0', pinta('none', 5, SOMBRA)), P('M126 556v10M136 554v12', pinta('none', 4)),
    ], 380),
    rect(170, 150, 40, 48, pinta(ks.includes('cuello') ? MARCA : PIEL, 6)), P('M132 352H248L252 414H198L190 386L182 414H128Z', pinta(C.azul, 6)),
    P('M168 184C140 186 116 192 106 214L136 250L134 362H246L244 250L274 214C264 192 240 186 212 184Q190 206 168 184Z', pinta(C.amarillo, 6)), P('M136 250L140 226M244 250L240 226', pinta('none', 5)),
    circ(116, 100, 15, pinta(PIEL, 6)), circ(264, 100, 15, pinta(PIEL, 6)), circ(190, 92, 72, pinta(PIEL, 6)),
    P('M120 100C104 20 160 2 196 10C250 8 276 48 260 100C252 78 240 66 226 62C200 76 150 74 138 64C126 74 122 86 120 100Z', pinta(PELO, 6)),
    circ(164, 102, 7, { fill: C.tinta }), circ(216, 102, 7, { fill: C.tinta }), P('M190 110q6 8-3 10', pinta('none', 4, SOMBRA)), P('M170 130q20 18 40 0', pinta('none', 5)), circ(148, 120, 9, { fill: '#F5A28C' }), circ(232, 120, 9, { fill: '#F5A28C' }),
    ks.includes('cabeza') ? elip(190, 87, 99, 86, { ...pinta('none', 7, C.senal), strokeDasharray: '16 14' }) : '',
  ],
});

const cara = diagrama({
  id: 'cara', nombre: 'Cara', w: 420, h: 460,
  partes: {
    pelo: ['pelo', 272, 84, 45, 104], frente: ['frente', 210, 164, 40, 160], ceja: ['ceja', 292, 166, 50, 130], ojo: ['ojo', 304, 223, 105, 122], pestanas: ['pestañas', 100, 196, 300, 100], nariz: ['nariz', 214, 272, 110, 160],
    mejilla: ['mejilla', 118, 292, 265, 100], boca: ['boca', 228, 341, 110, 158], barbilla: ['barbilla', 210, 396, 150, 90], oreja: ['oreja', 374, 248, 90, 80],
  },
  dibuja: () => [
    espejo([P('M66 210C30 196 20 240 34 268C44 292 62 296 74 288Z', pinta(PIEL, 7)), P('M58 232q-16 4-8 28', pinta('none', 5, SOMBRA))], 420),
    P('M210 60C320 60 356 140 350 240C346 340 280 420 210 420C140 420 74 340 70 240C64 140 100 60 210 60Z', pinta(PIEL, 7)),
    P('M66 226C30 100 96 22 210 22C324 22 390 100 354 226C346 176 326 140 296 122C240 142 170 138 128 116C96 140 76 180 66 226Z', pinta(PELO, 7)),
    espejo([P('M106 180Q138 156 172 176', pinta('none', 13, PELO)), P('M102 224Q138 184 176 224Q138 254 102 224Z', pinta('#fff', 6)), circ(140, 222, 17, { fill: '#5A8F3C' }), circ(140, 222, 9, { fill: C.tinta }), circ(145, 217, 4, { fill: '#fff' }), P('M104 218l-12-8M116 208l-9-13M132 202l-4-14', pinta('none', 5)), elip(112, 290, 24, 16, { fill: '#F5A28C' })], 420),
    P('M206 220C200 250 184 268 188 282Q208 300 230 284', pinta('none', 6, '#C77F50')), P('M158 330Q184 320 210 330Q236 320 262 330Q240 374 210 374Q180 374 158 330Z', pinta('#E8574F', 6)), P('M166 334Q210 346 254 334Q210 356 166 334Z', { fill: '#fff' }), P('M196 398q14 8 28 0', pinta('none', 5, SOMBRA)),
  ],
});

const MARCA = '#FFB020'; // color de la parte señalada cuando la flecha sola no basta
const dedo = (x, y, largo, ancho, giro, color, una) => mover([rect(-ancho / 2, -largo, ancho, largo + 40, pinta(color, 7), ancho / 2), rect(-ancho * 0.28, -largo + 9, ancho * 0.56, 24, pinta(una, 4), 9), P(`M${-ancho * 0.2} ${-largo * 0.45}h${ancho * 0.4}`, pinta('none', 4, SOMBRA))], x, y, 1, giro);
const mano = diagrama({
  id: 'mano', nombre: 'Mano vista por el dorso', w: 420, h: 480,
  partes: { pulgar: ['pulgar', 54, 233, 330, 94], indice: ['dedo índice', 121, 103, 300, 96], corazon: ['dedo corazón', 194, 63, 35, 80], anular: ['dedo anular', 272, 96, 45, 96], menique: ['dedo meñique', 338, 169, 60, 80], dorso: ['dorso', 200, 318, 90, 200], muneca: ['muñeca', 218, 440, 90, 144], una: ['uña', 193, 84, 325, 116] },
  dibuja: (ks) => [
    P('M150 372V474H262V372Z', pinta(PIEL, 7)), [['indice', 132, 230, 118, 48, -8], ['corazon', 190, 214, 150, 50, -1], ['anular', 248, 222, 128, 48, 6], ['menique', 300, 252, 92, 42, 16]].map(([k, ...d]) => dedo(...d, ks.includes(k) ? MARCA : PIEL, ks.includes('una') ? MARCA : '#FFE3DA')),
    P('M110 236C106 210 130 214 160 212H270C300 212 326 232 322 262C320 330 300 392 256 408H156C120 390 60 330 40 262C30 224 66 206 82 234C94 256 104 276 112 290Z', { fill: PIEL }), ks.includes('pulgar') ? P('M40 262C30 224 66 206 82 234C94 256 104 276 112 290Q104 320 74 330Q48 296 40 262Z', { fill: MARCA }) : '',
    P('M322 254C322 330 300 392 262 410M150 410C118 390 60 330 40 262C30 222 68 206 82 234C94 258 104 278 114 290C108 270 108 250 109 232', pinta('none', 7)),
    P('M60 236q10-8 14 4l4 12q-14 6-18-4z', pinta(ks.includes('una') ? MARCA : '#FFE3DA', 4)), P('M124 262q10-8 20 0M182 252q10-8 20 0M238 256q10-8 20 0M284 274q8-7 16 0', pinta('none', 5, SOMBRA)), P('M164 446q40 8 84 0', pinta('none', 4, SOMBRA)),
  ],
});

// ---------- Esqueleto ----------
const H = C.hueso;
function hueso(x1, y1, x2, y2, a = 11, col = H) {
  const l = Math.hypot(x2 - x1, y2 - y1); const [ux, uy] = [(x2 - x1) / l, (y2 - y1) / l]; const [px, py] = [-uy * a * 0.5, ux * a * 0.5]; const r = a * 0.62;
  const bolas = (extra, col) => [[x1, y1], [x2, y2]].flatMap(([x, y]) => [circ(x + px, y + py, r + extra, { fill: col }), circ(x - px, y - py, r + extra, { fill: col })]);
  return [linea(x1, y1, x2, y2, a + 8), bolas(4, C.tinta), linea(x1, y1, x2, y2, a, col), bolas(0, col)];
}
const costilla = (i) => { const y = 168 + i * 15; const w = [34, 46, 53, 57, 58, 55, 50][i]; return `M184 ${y - 8}C${184 - w} ${y - 16} ${184 - w - 12} ${y + 12} ${184 - w + 8} ${y + 18}Q${184 - 26} ${y + 20} ${i < 6 ? 182 : 168} ${y + (i < 5 ? 10 : 4)}`; };
const esqueleto = diagrama({
  id: 'esqueleto', nombre: 'Esqueleto humano', w: 380, h: 620,
  partes: {
    craneo: ['cráneo', 210, 47, 55, 112], mandibula: ['mandíbula', 202, 110, 100, 122], clavicula: ['clavícula', 232, 151, 40, 96], omoplato: ['omóplato', 257, 170, 72, 104], esternon: ['esternón', 190, 196, 270, 180], costillas: ['costillas', 246, 232, 80, 120],
    columna: ['columna vertebral', 194, 293, 80, 156], humero: ['húmero', 270, 219, 75, 92], radio: ['radio', 304, 307, 75, 70], cubito: ['cúbito', 287, 316, 200, 94], pelvis: ['pelvis', 244, 321, 85, 120], femur: ['fémur', 224, 392, 90, 118], rotula: ['rótula', 232, 456, 80, 104], tibia: ['tibia', 222, 510, 268, 124], perone: ['peroné', 242, 520, 90, 94],
    mano: ['huesos de la mano', 331, 383, 160, 84], pie: ['huesos del pie', 243, 591, 70, 100],
  },
  dibuja: (ks) => {
    const tono = (k, normal = H) => (ks.includes(k) ? MARCA : normal); // el hueso señalado va en color
    return [
    // Silueta suave de fondo
    g([circ(190, 68, 60, { fill: '#D9EDFF' }), P('M190 120V170M190 176H132M190 176H248M150 190H230V330H150Z', { stroke: '#D9EDFF', strokeWidth: 46, strokeLinejoin: 'round', strokeLinecap: 'round', fill: '#D9EDFF' }), P('M122 180L98 262L64 392M258 180L282 262L316 392', pinta('none', 46, '#D9EDFF')), P('M158 340L154 450L148 590M222 340L226 450L232 590', pinta('none', 60, '#D9EDFF'))]),
    // Omóplatos, detrás de las costillas
    espejo(P('M118 156L158 168L146 226Q126 210 118 156Z', pinta(tono('omoplato', '#EFDDB8'), 5)), 380),
    Array.from({ length: 4 }, (_, i) => rect(180, 112 + i * 12, 20, 10, pinta(tono('columna'), 4), 3)), Array.from({ length: 12 }, (_, i) => rect(179, 160 + i * 12, 22, 11, pinta(tono('columna'), 4), 3)), Array.from({ length: 5 }, (_, i) => rect(176, 262 + i * 14, 28, 12, pinta(tono('columna'), 4), 4)),
    espejo(g([P([0, 1, 2, 3, 4, 5, 6].map(costilla).join(''), pinta('none', 12)), P([0, 1, 2, 3, 4, 5, 6].map(costilla).join(''), pinta('none', 5, tono('costillas')))]), 380),
    P('M181 156H199L196 172L198 222L190 236L182 222L184 172Z', pinta(tono('esternon'), 5)),
    espejo([doble('M182 158Q150 140 122 156', 7, tono('clavicula'), 4), hueso(114, 170, 98, 254, 12, tono('humero')), hueso(94, 272, 72, 354, 8, tono('radio')), hueso(106, 272, 88, 354, 7, tono('cubito')),
      [[60, 398], [68, 408], [78, 410], [88, 406]].map(([x, y]) => doble(`M${n(74 + (x - 74) * 0.35)} 374L${x} ${y}`, 5, tono('mano'), 3)), doble('M68 372L52 388', 5, tono('mano'), 3), elip(78, 368, 13, 8, pinta(tono('mano'), 4)),
      hueso(160, 352, 152, 442, 14, tono('femur')), circ(166, 346, 10, pinta(tono('femur'), 4)), hueso(156, 474, 154, 566, 13, tono('tibia')), hueso(136, 480, 138, 562, 6, tono('perone')), circ(150, 458, 11, pinta(tono('rotula'), 5)),
      [[116, 602], [126, 606], [136, 608], [147, 608]].map(([x, y]) => doble(`M${n(146 + (x - 146) * 0.4)} 586L${x} ${y}`, 5, tono('pie'), 3)), elip(148, 582, 15, 10, pinta(tono('pie'), 4))], 380),
    P('M190 330C176 316 140 296 122 312C116 334 134 350 150 356C160 372 176 380 186 376L190 368L194 376C204 380 220 372 230 356C246 350 264 334 258 312C240 296 204 316 190 330Z', pinta(tono('pelvis'), 5)), P('M178 332H202L196 360L190 366L184 360Z', pinta(tono('columna', '#EFDDB8'), 4)), elip(166, 358, 7, 8, { fill: C.tinta }), elip(214, 358, 7, 8, { fill: C.tinta }),
    // Cabeza
    P('M156 88C158 112 170 122 190 122C210 122 222 112 224 88Z', pinta(tono('mandibula'), 5)), P('M190 12C236 12 246 48 238 76C234 88 224 88 220 98C206 104 174 104 160 98C156 88 146 88 142 76C134 48 144 12 190 12Z', pinta(tono('craneo'), 5)),
    elip(171, 66, 13, 14, { fill: C.tinta }), elip(209, 66, 13, 14, { fill: C.tinta }), P('M190 76l7 13h-14z', pinta(C.tinta, 2)), P('M168 100H212M176 95v10M185 96v10M195 96v10M204 95v10', pinta('none', 3)),
    ];
  },
});

// ---------- Órganos ----------
// Cada uno, en su sitio dentro de un torso de 380×560; `e` es el grosor del borde.
const O = {
  cerebro: (e = 5) => [P('M190 34C160 26 134 44 136 72C126 88 140 108 160 106C172 118 208 118 220 106C240 108 254 88 244 72C246 44 220 26 190 34Z', pinta('#FF9EBB', e)), P('M190 36V110M160 48Q170 58 160 68T164 90M146 74Q154 80 150 90M220 48Q210 58 220 68T216 90M234 74Q226 80 230 90M176 44Q182 54 176 64M204 44Q198 54 204 64', pinta('none', e * 0.75, '#C2436F'))],
  traquea: (e = 5) => [doble('M190 168V228M190 226Q178 236 164 246M190 226Q202 236 216 246', 13, '#BFE3F5', e * 0.8), P('M184 178h12M184 190h12M184 202h12M184 214h12', pinta('none', e * 0.6, '#5B9DBD'))],
  pulmones: (e = 5) => [P('M176 214C160 186 136 190 122 220C104 256 98 300 106 328C126 334 160 326 172 314C178 290 180 240 176 214Z', pinta('#FF9DA8', e)), P('M204 214C220 186 244 190 258 220C276 256 282 300 274 328C254 334 222 326 212 312C216 296 196 290 204 270C206 250 202 230 204 214Z', pinta('#FF9DA8', e)), P('M108 292Q140 280 174 262M130 226Q150 236 176 232M214 252Q240 262 274 286', pinta('none', e * 0.7, '#D9596C'))],
  corazon: (e = 5) => [P('M196 250C196 230 202 226 210 230M212 250C214 230 226 226 230 236', pinta('none', e * 3)), P('M196 250C196 230 202 226 210 230', pinta('none', e * 1.4, C.azul)), P('M212 250C214 230 226 226 230 236', pinta('none', e * 1.4, C.rojo)), P('M206 254C190 240 176 252 178 272C180 296 206 316 226 324C238 308 246 280 240 262C232 244 214 244 206 254Z', pinta('#D9323C', e)), P('M190 268q0-10 8-10', pinta('none', e, '#FF9A94'))],
  higado: (e = 5) => [P('M112 344C126 326 180 322 224 336C222 352 196 356 180 370C160 390 122 404 112 390C104 376 106 356 112 344Z', pinta('#9C4A35', e)), P('M176 338Q180 352 172 368', pinta('none', e * 0.7, '#6C2C1E'))],
  estomago: (e = 5) => [P('M212 324C214 344 212 350 222 346C234 334 268 334 270 362C272 398 236 412 208 402C198 398 194 392 184 394L182 382C194 376 206 382 216 380C222 376 206 362 202 326Z', pinta('#F5A05A', e)), P('M232 356q14-10 26 6', pinta('none', e, '#FFD3A6'))],
  delgado: (e = 5) => doble('M172 412C150 416 146 432 164 434H214C232 434 232 450 214 450H166C148 450 148 466 166 466H214C230 468 228 482 212 482H176C166 482 162 488 158 490', 11, '#FFB3A0', e * 0.8),
  grueso: (e = 5) => [doble('M142 494C132 500 126 490 128 478V420C128 404 140 402 152 404C180 412 206 414 232 404C246 400 254 408 252 424V476C252 496 230 498 210 498C196 498 190 502 190 520', 17, '#E57F86', e * 0.8), P('M120 440h16M120 458h16M244 440h16M244 458h16M170 399v16M208 400v16', pinta('none', e * 0.6, '#A8434F'))],
  rinon: (e = 5) => espejo([P('M118 372C98 366 88 392 94 412C100 430 122 428 122 414C122 404 112 404 114 394C116 386 126 380 118 372Z', pinta('#B4404C', e))], 380),
  vejiga: (e = 5) => [P('M190 500C170 494 160 512 168 526C176 538 204 538 212 526C220 512 210 494 190 500Z', pinta('#FFD75E', e))],
  esofago: (e = 5) => doble('M196 150C198 200 200 280 208 332', 9, '#E88C6A', e * 0.8),
  pancreas: (e = 5) => [P('M180 398C190 388 220 392 254 384C264 382 266 394 256 398C230 408 204 414 186 412C176 410 174 402 180 398Z', pinta('#FFE08A', e))],
};
const torso = P('M190 12C240 12 262 48 254 90C250 118 236 134 222 142V164C230 176 300 176 322 204C340 232 344 300 350 380L318 388L300 286C300 340 294 380 296 420C298 470 306 520 306 554H74C74 520 82 470 84 420C86 380 80 340 80 286L62 388L30 380C36 300 40 232 58 204C80 176 150 176 158 164V142C144 134 130 118 126 90C118 48 140 12 190 12Z', pinta('#FFE6CF', 6));
const ojitos = P('M172 128q18 12 36 0', pinta('none', 4, SOMBRA));

const organos = diagrama({
  id: 'organos', nombre: 'Órganos del cuerpo humano', w: 380, h: 560,
  partes: { cerebro: ['cerebro', 216, 68, 60, 120], pulmon: ['pulmón', 146, 256, 265, 136], corazon: ['corazón', 214, 286, 262, 190], higado: ['hígado', 146, 362, 262, 136], estomago: ['estómago', 244, 374, 78, 130], 'intestino-grueso': ['intestino grueso', 258, 446, 78, 110], 'intestino-delgado': ['intestino delgado', 180, 446, 262, 170] },
  dibuja: () => [torso, ojitos, O.cerebro(), O.traquea(), O.pulmones(), O.corazon(), O.grueso(), O.delgado(), O.estomago(), O.higado()],
});
const digestivo = diagrama({
  id: 'digestivo', nombre: 'Aparato digestivo', w: 380, h: 560,
  partes: { boca: ['boca', 200, 112, 70, 140], esofago: ['esófago', 203, 242, 75, 140], higado: ['hígado', 146, 362, 262, 136], estomago: ['estómago', 244, 374, 78, 130], 'intestino-grueso': ['intestino grueso', 258, 446, 78, 110], 'intestino-delgado': ['intestino delgado', 180, 446, 262, 170] },
  dibuja: () => [torso, circ(168, 70, 6, { fill: C.tinta }), circ(212, 70, 6, { fill: C.tinta }), P('M166 104Q190 98 214 104Q206 128 190 128Q174 128 166 104Z', pinta('#E8574F', 5)), P('M192 128C194 140 195 146 196 152', pinta('none', 17)), P('M192 126C194 140 195 146 196 152', pinta('none', 9, '#E88C6A')), O.esofago(), O.grueso(), O.delgado(), O.pancreas(), O.estomago(), O.higado()],
});
const respiratorio = diagrama({
  id: 'respiratorio', nombre: 'Aparato respiratorio', w: 380, h: 420,
  partes: { nariz: ['nariz', 198, 88, 62, 130], traquea: ['tráquea', 198, 184, 65, 130], bronquios: ['bronquios', 218, 248, 40, 190], pulmones: ['pulmones', 270, 300, 75, 116], diafragma: ['diafragma', 233, 339, 108, 130] },
  dibuja: () => [P('M190 12C240 12 262 48 254 90C250 118 236 134 222 142V164C230 176 300 176 322 204C336 230 342 300 346 380V414H34V380C38 300 44 230 58 204C80 176 150 176 158 164V142C144 134 130 118 126 90C118 48 140 12 190 12Z', pinta('#FFE6CF', 6)),
    circ(164, 64, 6, { fill: C.tinta }), circ(216, 64, 6, { fill: C.tinta }), P('M190 66C188 80 176 86 180 94Q190 102 200 94C204 86 192 80 190 66Z', pinta('#BFE3F5', 5)), P('M174 116q16 8 32 0', pinta('none', 5)), O.pulmones(),
    P('M190 226Q174 236 162 252L144 264M162 252L156 280M190 226Q206 236 222 252L240 262M222 252L228 280', pinta('none', 17)), P('M190 226Q174 236 162 252L144 264M162 252L156 280M190 226Q206 236 222 252L240 262M222 252L228 280', pinta('none', 8, '#BFE3F5')),
    doble('M190 150V228', 13, '#BFE3F5', 4), P('M184 162h12M184 174h12M184 186h12M184 198h12M184 210h12', pinta('none', 3, '#5B9DBD')), doble('M88 366Q190 304 292 366', 9, '#D9596C', 4)],
});
const urinario = diagrama({
  id: 'urinario', nombre: 'Aparato urinario', w: 380, h: 400,
  partes: { rinon: ['riñón', 268, 122, 65, 110], ureter: ['uréter', 229, 216, 75, 130], vejiga: ['vejiga', 208, 318, 80, 140] },
  dibuja: () => [P('M58 10H322C312 80 304 130 306 190C308 250 320 320 322 390H58C60 320 72 250 74 190C76 130 68 80 58 10Z', pinta('#FFE6CF', 6)),
    espejo([doble('M144 130C160 150 158 230 176 292', 7, '#FFD75E', 4), P('M136 70C98 60 82 100 90 138C98 176 142 178 146 152C148 136 132 134 134 120C136 106 152 86 136 70Z', pinta('#B4404C', 6)), P('M104 98q4-14 16-16', pinta('none', 5, '#E58A92'))], 380),
    P('M190 282C154 272 138 300 150 326C162 352 218 352 230 326C242 300 226 272 190 282Z', pinta('#FFD75E', 6)), doble('M190 346V372', 8, '#FFD75E', 4), P('M162 306q4-10 14-12', pinta('none', 5, '#fff'))],
});
// Órganos sueltos: el recorte de cada uno en el torso.
const SUELTOS = { cerebro: ['Cerebro', [126, 24, 128, 98]], corazon: ['Corazón', [168, 218, 84, 112]], pulmones: ['Pulmones', [94, 160, 192, 176]], estomago: ['Estómago', [172, 316, 108, 96]], higado: ['Hígado', [98, 322, 134, 84]], rinones: ['Riñones', [80, 360, 220, 72]], intestinos: ['Intestinos', [106, 392, 168, 140]] };
const organo = {
  id: 'organo', help: `\`organo:<cual>\`, un órgano suelto. Hay: ${lista(SUELTOS)}.`, list: () => Object.keys(SUELTOS), names: (p) => SUELTOS[p]?.[0],
  render(p) {
    if (!Object.hasOwn(SUELTOS, p)) fallo('organo', p, `hay: ${lista(SUELTOS)}`);
    const [x, y, w, h] = SUELTOS[p][1]; const k = 380 / Math.max(w, h); const e = 7 / k;
    if (p === 'rinones') return svg(400, 300, espejo([P('M158 40C100 20 40 70 44 150C48 240 150 280 172 226C184 190 138 180 142 146C146 118 196 70 158 40Z', pinta('#B4404C', 7)), P('M76 110q8-34 40-42', pinta('none', 8, '#E58A92'))], 400));
    return svg(w * k + 16, h * k + 16, mover({ cerebro: () => O.cerebro(e), corazon: () => O.corazon(e), pulmones: () => [O.traquea(e), O.pulmones(e)], estomago: () => O.estomago(e), higado: () => O.higado(e), intestinos: () => [O.grueso(e), O.delgado(e)] }[p](), 8 - x * k, 8 - y * k, k));
  },
};

// ---------- Sentidos ----------
const ojo = diagrama({
  id: 'ojo', nombre: 'Ojo visto de frente', w: 460, h: 320,
  partes: { ceja: ['ceja', 297, 45, 40, 64], pestanas: ['pestañas', 366, 123, 60, 94], parpado: ['párpado', 132, 143, 285, 112], pupila: ['pupila', 232, 200, 180, 130], iris: ['iris', 271, 214, 130, 130], blanco: ['blanco del ojo', 354, 200, 100, 110], lagrimal: ['lagrimal', 74, 210, 220, 99] },
  dibuja: () => [
    P('M70 66C150 10 300 10 396 66C300 42 160 44 70 66Z', pinta(PELO, 8)), P('M56 200C110 90 330 70 410 190C330 128 130 130 56 200Z', pinta('#F0B183', 6)),
    P('M56 206C130 110 330 110 410 192C340 290 150 300 56 206Z', pinta('#fff', 7)), circ(230, 190, 64, pinta('#4C9BD6', 6)), Array.from({ length: 16 }, (_, i) => mover(linea(0, -36, 0, -54, 4, '#A6DAF7'), 230, 190, 1, i * 22.5)), circ(230, 190, 29, { fill: '#0E0B26' }), circ(247, 170, 12, { fill: '#fff' }),
    P('M56 206Q74 194 88 202Q82 216 66 214Z', pinta('#F58A93', 4)), P('M56 206C130 110 330 110 410 192', pinta('none', 11)), P('M400 178l34-20M376 156l28-28M342 138l20-34M300 126l10-36M258 122l2-36M212 122l-8-36M166 132l-16-32M126 150l-22-28', pinta('none', 8)),
  ],
});
const ojoDentro = diagrama({
  id: 'ojo-dentro', nombre: 'El ojo por dentro', w: 520, h: 400,
  partes: { cornea: ['córnea', 53, 206, 270, 77], iris: ['iris', 124, 142, 325, 110], pupila: ['pupila', 102, 198, 215, 170], cristalino: ['cristalino', 144, 196, 150, 175], retina: ['retina', 370, 134, 50, 130], nervio: ['nervio óptico', 446, 232, 60, 122] },
  dibuja: () => [
    P('M376 216C420 214 450 224 506 216V268C450 262 420 264 370 262Z', pinta('#F6C64A', 6)), P('M400 232H500M396 247H500', pinta('none', 4, '#B8860B')),
    P('M118 108C70 130 46 164 46 200C46 236 70 270 118 292Z', pinta('#D6F1FF', 6)), circ(250, 200, 158, pinta('#fff', 7)), circ(250, 200, 140, pinta('#E9F7FF', 13, '#F07A4B')),
    P('M118 108L144 118V282L118 292C70 270 46 236 46 200C46 164 70 130 118 108Z', { fill: '#D6F1FF' }), P('M118 108C70 130 46 164 46 200C46 236 70 270 118 292', pinta('none', 7)),
    P('M136 112L112 172M136 288L112 228', pinta('none', 21)), P('M136 112L112 172M136 288L112 228', pinta('none', 10, '#4C9BD6')), elip(146, 200, 25, 58, pinta('#BCE3FA', 6)), P('M138 168q-6 14-4 30', pinta('none', 5, '#fff')),
  ],
});
const espiral = Array.from({ length: 60 }, (_, i) => { const a = i * 0.25; const r = 44 - i * 0.68; return `${i ? 'L' : 'M'}${n(424 - Math.cos(a) * r)} ${n(258 + Math.sin(a) * r)}`; }).join('');
const oido = diagrama({
  id: 'oido', nombre: 'El oído por dentro', w: 540, h: 420,
  partes: { oreja: ['oreja (pabellón)', 66, 129, 330, 98], conducto: ['conducto auditivo', 206, 212, 180, 130], timpano: ['tímpano', 273, 223, 185, 150], huesecillos: ['huesecillos', 306, 176, 0, 130], caracol: ['caracol', 417, 274, 170, 108], nervio: ['nervio auditivo', 502, 244, 10, 130] },
  dibuja: () => [
    P('M130 40H506A28 28 0 0 1 534 68V352A28 28 0 0 1 506 380H130Z', pinta('#FFD9BC', 6)), P('M150 60H300Q290 120 230 150Q180 160 150 150ZM150 268Q220 250 262 262L300 360H150Z', { fill: '#F3BC93' }),
    P('M126 176H268V242H126Z', { fill: '#C98062' }), P('M126 176C170 170 220 184 268 176M126 242C170 248 220 236 268 242', pinta('none', 6)),
    P('M268 176C290 130 380 120 392 180C396 230 350 290 268 242Z', pinta('#FFF1E4', 6)),
    P('M150 42C80 20 18 70 22 150C24 210 56 230 60 280C64 330 108 356 134 330C156 306 140 280 150 250C158 240 170 244 170 242V176C150 176 140 160 146 130C150 110 146 90 124 90', pinta(PIEL, 7)), P('M122 74C80 70 58 106 66 150C72 180 90 184 92 214C94 250 90 270 104 288', pinta('none', 7, '#D08B5B')),
    P('M268 172Q282 210 268 246', pinta('none', 18)), P('M268 172Q282 210 268 246', pinta('none', 8, '#F0669B')),
    doble('M280 210L300 178L330 180L346 206L372 208', 9, C.hueso, 4), circ(300, 180, 11, pinta(C.hueso, 5)), circ(331, 181, 9, pinta(C.hueso, 5)),
    doble('M398 214C370 150 410 116 430 150C440 180 420 206 408 214M420 208C440 150 490 150 476 186C466 212 440 214 424 216', 9, '#B79BF5', 4),
    P('M452 236C490 226 500 236 534 230V256C500 260 490 250 456 264Z', pinta('#F6C64A', 5)), circ(426, 256, 48, pinta('#B79BF5', 6)), P(espiral, pinta('none', 5)),
  ],
});

// ---------- Dientes ----------
const diente = diagrama({
  id: 'diente', nombre: 'Un diente por dentro', w: 440, h: 480,
  partes: { esmalte: ['esmalte', 332, 118, 70, 90], dentina: ['dentina', 294, 172, 70, 130], pulpa: ['pulpa', 220, 200, 285, 180], encia: ['encía', 374, 242, 40, 84], raiz: ['raíz', 295, 352, 80, 120], hueso: ['hueso', 70, 370, 290, 70], nervio: ['nervios y vasos sanguíneos', 252, 246, 60, 170] },
  // Los nervios son muy finos: al señalarlos, lo demás se aclara y ellos se ven más gordos.
  dibuja: (ks) => [
    rect(10, 262, 420, 208, pinta('#F2DDB0', 6), 20), [[40, 330], [60, 420], [396, 330], [376, 430], [220, 420], [44, 380], [404, 390]].map(([x, y]) => elip(x, y, 9, 6, { fill: '#D4B67C' })),
    P('M10 300V262C10 220 60 210 100 226C120 234 126 250 130 290V318H10ZM430 300V262C430 220 380 210 340 226C320 234 314 250 310 290V318H430Z', pinta('#FF8FA3', 6)),
    P('M118 236C120 300 134 380 156 440C166 462 186 456 186 436C188 390 196 350 220 350C244 350 252 390 254 436C254 456 274 462 284 440C306 380 320 300 322 236Z', pinta('#FFE7A8', 6)),
    P('M118 238C96 190 86 110 110 66C134 30 176 40 190 58Q220 76 250 58C264 40 306 30 330 66C354 110 344 190 322 238C300 226 140 226 118 238Z', pinta('#fff', 6)), P('M130 232C116 190 112 130 130 94C150 70 176 78 190 92Q220 108 250 92C264 78 290 70 310 94C328 130 324 190 310 232Z', pinta('#FFE7A8', 4)), rect(134, 222, 172, 22, { fill: '#FFE7A8' }),
    P('M172 164C170 140 188 134 200 148Q220 162 240 148C252 134 270 140 268 164C270 200 270 230 275 270C284 330 280 400 270 446C262 400 262 340 250 306Q220 272 190 306C178 340 178 400 170 446C160 400 156 330 165 270C170 230 170 200 172 164Z', pinta('#F25C6B', 5)),
    ks.includes('nervio') ? rect(0, 0, 440, 480, { fill: '#fff', opacity: 0.6 }) : '',
    P('M186 168C190 230 172 300 170 468M254 168C250 230 268 300 270 468', pinta('none', ks.includes('nervio') ? 9 : 5, '#2F6FD6')), P('M198 172C204 240 180 290 176 380M242 172C236 240 260 290 264 380', pinta('none', ks.includes('nervio') ? 8 : 4, '#FFD03A')),
  ],
});
const TIPOS = { incisivo: 'incisivo', canino: 'canino', premolar: 'premolar', molar: 'molar' };
const pieza = (t) => ({
  incisivo: [rect(-27, -15, 54, 30, pinta('#fff', 6), 11), P('M-15 3h30', pinta('none', 4, '#B9BFDB'))], canino: [P('M-24 6Q-22-20 0-24Q22-20 24 6Q0 24-24 6Z', pinta('#fff', 6)), circ(0, -4, 4, { fill: '#B9BFDB' })],
  premolar: [rect(-25, -24, 50, 48, pinta('#fff', 6), 20), P('M-12 0h24', pinta('none', 5, '#B9BFDB'))], molar: [rect(-31, -33, 62, 66, pinta('#fff', 6), 19), P('M-15 0h30M0-16v32', pinta('none', 5, '#B9BFDB'))],
})[t];
// Media arcada de adulto, del centro hacia atrás: posición y giro de cada pieza.
const ARCADA = [['incisivo', 28, 52, 4], ['incisivo', 81, 64, 20], ['canino', 122, 92, 44], ['premolar', 148, 136, 66], ['premolar', 164, 189, 76], ['molar', 175, 252, 84], ['molar', 180, 321, 88], ['molar', 180, 390, 90]];
const dentadura = diagrama({
  id: 'dentadura', nombre: 'Dientes de arriba vistos desde dentro de la boca', w: 480, h: 450,
  partes: { incisivo: ['incisivo', 266, 60, 170, 134], canino: ['canino', 363, 95, 225, 146], premolar: ['premolar', 388, 190, 260, 144], molar: ['molar', 404, 322, 270, 150] },
  dibuja: () => [P('M22 440C14 300 20 160 90 70C150 6 330 6 390 70C460 160 466 300 458 440H370C372 330 372 200 320 150C280 110 200 110 160 150C108 200 108 330 110 440Z', pinta('#FF8FA3', 6)), P('M110 440C108 330 108 200 160 150C200 110 280 110 320 150C372 200 372 330 370 440Z', pinta('#FFC1C9', 5)), P('M240 140V400M196 190q44 20 88 0M180 230q60 22 120 0', pinta('none', 4, '#E57F92')),
    [1, -1].map((s) => ARCADA.map(([t, x, y, a]) => mover(pieza(t), 240 + s * x, y, 1, s * a)))],
});
const FRENTE = {
  incisivo: 'M130 60Q200 44 270 60C276 130 262 180 256 210C252 290 226 360 200 360C174 360 148 290 144 210C138 180 124 130 130 60Z', canino: 'M136 130Q170 90 200 40Q230 90 264 130C268 170 258 200 254 220C250 300 226 372 200 372C174 372 150 300 146 220C142 200 132 170 136 130Z',
  premolar: 'M122 110Q136 60 166 66Q190 76 200 92Q210 76 234 66Q264 60 278 110C282 160 268 190 262 216C256 300 232 360 212 350Q200 330 188 350C168 360 144 300 138 216C132 190 118 160 122 110Z',
  molar: 'M84 110Q96 56 130 62Q150 66 164 82Q184 60 200 62Q216 60 236 82Q250 66 270 62Q304 56 316 110C322 160 308 190 304 216C304 290 296 350 276 352C254 350 252 290 240 262Q200 236 160 262C148 290 146 350 124 352C104 350 96 290 96 216C92 190 78 160 84 110Z',
};
const FONDO = { incisivo: 'M144 204Q200 180 256 204', canino: 'M146 214Q200 186 254 214', premolar: 'M138 212Q200 184 262 212', molar: 'M96 212Q200 180 304 212' };
const tipoDiente = {
  id: 'tipo-diente', help: `\`tipo-diente:<tipo>\`: un diente entero, con su raíz, visto de frente. Tipos: ${lista(TIPOS)}.`, list: () => Object.keys(TIPOS), names: (p) => (TIPOS[p] ? `Diente ${TIPOS[p]}` : undefined),
  render(p) { if (!Object.hasOwn(TIPOS, p)) fallo('tipo-diente', p, `hay: ${lista(TIPOS)}`); return svg(400, 400, [P(FRENTE[p], pinta('#fff', 8)), P(FONDO[p], pinta('none', 6, '#D9B66B')), P('M156 110q4-16 14-20', pinta('none', 8, '#C9E4F7'))]); },
};
export const familias = [cuerpo, cara, mano, esqueleto, organos, organo, digestivo, respiratorio, urinario, ojo, ojoDentro, oido, diente, dentadura, tipoDiente];
