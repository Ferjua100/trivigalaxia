// La Tierra y el paisaje: capas, volcán, ciclo del agua, relieve, océano, rosa de los vientos y estados del agua.
import { C, P, circ, diagrama, elip, fallo, flecha, linea, lista, mover, pinta, polar, poli, rect, sector, svg, texto } from './_trazo.mjs';

const CONTI = ['#4DBB5A', '#7FD06F'];
const nube = (x, y, k = 1, col = '#fff') => mover(P('M30 70C4 70 0 34 28 32C30 4 72-6 86 18C112 4 138 24 130 46C152 52 146 72 126 72Z', pinta(col, 6)), x, y, k);
const sol = (x, y, r) => [Array.from({ length: 12 }, (_, i) => linea(...polar(x, y, r + 10, i * 30), ...polar(x, y, r + 24, i * 30), 8, C.dorado)), circ(x, y, r, pinta(C.amarillo, 6))];

// ---------- Capas de la Tierra ----------
const tierra = diagrama({
  id: 'tierra', nombre: 'La Tierra cortada para ver sus capas', w: 460, h: 460,
  partes: { corteza: ['corteza', 403, 109, 55, 74], manto: ['manto', 371, 148, 65, 120], 'nucleo-externo': ['núcleo externo', 298, 162, 330, 170], 'nucleo-interno': ['núcleo interno', 261, 216, 285, 200], nucleo: ['núcleo', 262, 200, 300, 190] },
  dibuja: () => [
    circ(230, 230, 218, pinta(C.agua, 7)),
    P('M70 118C100 66 150 40 196 40C206 66 176 84 178 110C160 130 122 128 118 156C96 170 70 150 70 118ZM60 214C96 200 140 222 150 262C156 300 128 330 132 378C104 364 82 330 74 290C62 268 48 244 60 214ZM250 300C286 288 330 306 338 340C320 376 290 400 262 416C246 386 232 330 250 300ZM250 34C290 34 330 52 356 80C336 96 300 84 276 90C256 76 244 52 250 34Z', pinta(CONTI[0], 5)),
    // Un trozo quitado, de las 12 a las 3 y media
    [[218, '#A3683C'], [200, '#F0524B'], [126, '#FB8C3A'], [66, '#FFD03A']].map(([r, col]) => sector(230, 230, r, 20, 110, pinta(col, 5))),
  ],
});

// ---------- Volcán ----------
const volcan = diagrama({
  id: 'volcan', nombre: 'Volcán por dentro', w: 520, h: 480,
  partes: { crater: ['cráter', 279, 160, 55, 144], chimenea: ['chimenea', 272, 290, 80, 170], camara: ['cámara de magma', 318, 431, 75, 142], lava: ['lava', 169, 238, 300, 100], cono: ['cono volcánico', 400, 296, 50, 90], nube: ['nube de gases y cenizas', 314, 66, 80, 112] },
  dibuja: () => [
    rect(6, 340, 508, 134, pinta('#C98F5B', 6), 20), P('M9 404Q130 390 260 404T511 400', pinta('none', 5, '#A36F3F')),
    P('M20 344L200 156Q260 172 320 156L500 344Z', pinta('#9C6B4A', 6)), P('M92 344L214 200M428 344L306 200M150 344L228 226M370 344L292 226', pinta('none', 5, '#74452A')),
    P('M176 60C140 56 140 16 180 20C194-2 236 0 250 16C280-2 322 8 326 34C356 40 350 78 318 78C300 96 276 88 268 92L272 130H246L244 94C220 96 190 90 176 60Z', pinta('#A5A9BF', 6)),
    P('M204 158C196 200 178 220 172 262C168 290 140 292 142 262C146 226 176 200 188 170ZM314 158C326 186 344 200 350 226C354 250 330 256 326 234C318 206 304 190 300 162Z', pinta(C.rojo, 5)),
    P('M200 156Q216 176 246 178V360C190 366 120 400 150 440C176 472 344 472 370 440C400 400 330 366 274 360V178Q304 176 320 156Q260 140 200 156Z', pinta(C.naranja, 6)), P('M260 190V370M190 428Q260 448 330 424', pinta('none', 9, C.amarillo)),
    [[214, 118], [306, 112], [232, 96], [290, 86]].map(([x, y]) => circ(x, y, 9, pinta(C.rojo, 4))),
  ],
});

// ---------- Ciclo del agua ----------
const curva = (d, x, y, a) => [P(d, pinta('none', 17, '#fff')), P(d, pinta('none', 9, C.azulOsc)), mover(poli([[-17, 4], [0, -22], [17, 4]], pinta(C.azulOsc, 5, C.azulOsc)), x, y, 1, a)];
const ciclo = diagrama({
  id: 'ciclo-agua', nombre: 'Ciclo del agua', w: 640, h: 440,
  partes: { evaporacion: ['evaporación', 522, 212, 82, 76], condensacion: ['condensación', 364, 94, 330, 80], precipitacion: ['precipitación', 246, 168, 60, 90], rio: ['río (escorrentía)', 303, 303, 30, 116], subterranea: ['agua subterránea (infiltración)', 170, 388, 285, 110], mar: ['mar', 520, 330, 45, 80], nieve: ['nieve', 106, 140, 300, 90] },
  dibuja: () => [
    rect(4, 4, 632, 432, pinta('#E2F4FF', 0), 26), sol(566, 70, 34),
    P('M4 250L110 110L170 184L226 140L330 280L420 300V410A26 26 0 0 1 394 436H30A26 26 0 0 1 4 410Z', pinta('#8BD06B', 6)), P('M110 110L66 168L90 160L106 178L124 158L148 156Z', pinta('#fff', 5)), P('M4 344Q200 330 424 366V436H30A26 26 0 0 1 4 410Z', pinta('#C98F5B', 5)),
    P('M40 388Q200 366 424 396V420Q200 402 40 412Z', pinta(C.agua, 5)), P('M190 186C196 230 240 230 244 262C250 292 330 290 424 330V352C330 330 236 326 214 286C196 256 176 240 176 200Z', pinta(C.agua, 5)),
    P('M396 300C450 296 540 298 636 300V410A26 26 0 0 1 610 436H400C420 390 420 340 396 300Z', pinta(C.azul, 6)), P('M440 332q14-12 28 0t28 0t28 0M480 376q14-12 28 0t28 0t28 0', pinta('none', 6, '#A9D3FF')),
    [[196, 142], [226, 156], [212, 176], [250, 140], [240, 172], [180, 166]].map(([x, y]) => P(`M${x} ${y}l-6 16`, pinta('none', 7, C.azul))), nube(150, 48, 1, '#B9C3DC'), nube(330, 40, 1.05),
    curva('M470 284Q452 250 470 222T468 160', 466, 156, -8), curva('M512 284Q494 250 512 222T510 180', 508, 176, -8), curva('M340 134Q320 142 306 128', 302, 122, -40),
  ],
});

// ---------- Relieve ----------
const relieve = diagrama({
  id: 'relieve', nombre: 'Paisaje visto desde arriba, con costa', w: 640, h: 460,
  partes: {
    montana: ['montaña', 112, 96, 330, 70], rio: ['río', 214, 214, 300, 90], lago: ['lago', 89, 277, 225, 100], isla: ['isla', 560, 351, 130, 78], archipielago: ['archipiélago', 540, 135, 215, 90], peninsula: ['península', 453, 144, 60, 84],
    golfo: ['golfo', 372, 246, 95, 110], cabo: ['cabo', 456, 332, 120, 90], playa: ['playa', 264, 428, 115, 104], volcan: ['volcán', 242, 78, 45, 104], desembocadura: ['desembocadura', 302, 290, 200, 90],
  },
  dibuja: (ks) => [ // las islas del archipiélago se rodean juntas
    rect(4, 4, 632, 452, pinta('#8FD6F8', 6), 28), P('M470 40q12-10 24 0t24 0M560 210q12-10 24 0t24 0M450 380q12-10 24 0t24 0M590 420q10-8 20 0', pinta('none', 5, '#fff')),
    P('M8 32A28 28 0 0 1 32 7H372C392 50 344 88 356 112C364 130 386 128 402 118C432 98 506 112 506 158C506 208 440 216 408 184C390 168 362 172 350 186C322 206 300 240 306 274C312 306 356 308 396 312L452 330C420 350 374 350 368 378C364 402 350 408 330 408C296 406 280 420 268 453H32A28 28 0 0 1 8 428Z', pinta('#9BD97C', 6)),
    P('M330 408C296 406 280 420 268 453H230C240 412 270 388 330 392Z', pinta('#FFE39A', 5)),
    P('M168 122C170 170 210 170 214 204C220 240 262 240 306 262L308 284C262 272 206 258 196 212C190 184 152 170 152 124Z', pinta(C.azul, 5)),
    P('M46 268C70 240 130 250 136 284C140 316 90 326 62 314C38 304 32 284 46 268Z', pinta(C.azul, 5)),
    P('M34 150L112 50L188 150Z', pinta('#A98467', 6)), P('M112 50L88 80L102 78L112 88L124 78L136 81Z', pinta('#fff', 4)), P('M196 142L236 72Q252 80 268 72L310 142Z', pinta('#8A5A44', 6)), P('M236 72Q252 60 268 72Q252 80 236 72Z', pinta(C.rojo, 5)), P('M246 58q-10-12 0-22q10-10 2-22', pinta('none', 7, '#8E95BD')),
    P('M500 330C510 300 560 300 574 326C586 350 560 372 532 368C508 366 494 350 500 330Z', pinta('#9BD97C', 6)), P('M536 352V330M536 330q-14-12-22-2M536 330q14-12 22-2M536 330q-4-14-14-14M536 330q4-14 14-14', pinta('none', 5, C.verdeOsc)),
    [[540, 60, 17, 12], [584, 96, 22, 15], [548, 116, 14, 10], [604, 56, 13, 9]].map(([x, y, a, b]) => elip(x, y, a, b, pinta('#9BD97C', 5))),
    [[60, 380], [100, 400], [150, 372], [180, 410], [262, 356]].map(([x, y]) => [linea(x, y, x, y + 16, 7, C.marron), circ(x, y - 8, 15, pinta(C.verde, 5))]),
    ks.includes('archipielago') ? elip(574, 86, 64, 54, { ...pinta('none', 6, C.senal), strokeDasharray: '14 12' }) : '',
  ],
});

// ---------- Capas del océano ----------
const oceano = diagrama({
  id: 'oceano', nombre: 'Capas del océano', w: 520, h: 620,
  partes: { 'luz-solar': ['zona de luz', 400, 118, 90, 110], crepuscular: ['zona crepuscular', 400, 224, 90, 110], medianoche: ['zona de medianoche', 400, 330, 90, 110], abisal: ['zona abisal', 400, 440, 90, 110], fosas: ['fosas oceánicas', 270, 566, 80, 140] },
  dibuja: () => {
    const cl = ['#7FD9FF', '#3FA2E8', '#2563B4', '#173B7F', '#0C1C48']; const y = [60, 170, 278, 386, 494]; const b = { stroke: '#fff', strokeWidth: 4, strokeDasharray: '4 13', strokeLinecap: 'round', fill: 'none' };
    const pez = (x, yy, col, k = 1) => mover([P('M22 0L44-15V15Z', pinta(col, 5)), elip(0, 0, 27, 17, pinta(col, 5)), circ(-12, -4, 4, { fill: C.tinta })], x, yy, k);
    return [
      rect(6, 6, 508, 608, { fill: '#EAF7FF' }, 24), sol(80, 34, 14), cl.map((c, i) => rect(6, y[i], 508, (y[i + 1] ?? 592) - y[i] + 1, { fill: c })), P('M6 60q21-14 42 0t42 0t42 0t42 0t42 0t42 0t42 0t42 0t42 0t42 0t42 0t42 0', pinta('none', 6)), y.slice(1).map((v) => P(`M20 ${v}H500`, b)),
      P('M6 420C60 430 90 470 120 494C170 510 200 500 214 540C224 580 236 598 262 598C288 598 298 580 306 540C320 500 350 510 400 494C440 470 470 430 514 420V590A24 24 0 0 1 490 614H30A24 24 0 0 1 6 590Z', pinta('#8A6B52', 6)),
      pez(110, 110, C.naranja), pez(190, 134, C.amarillo, 0.8), P('M280 108C280 84 326 84 326 108ZM288 112v22M303 112v28M318 112v22', pinta(C.rosa, 5)),
      mover([P('M0-34L26-6V30H-26V-6Z', pinta('#F58A6B', 5)), P('M-20 32q-8 14 0 24M-7 32q-6 16 0 28M7 32q6 16 0 28M20 32q8 14 0 24', pinta('none', 6, '#F58A6B')), circ(-9, 8, 6, { fill: '#fff' }), circ(9, 8, 6, { fill: '#fff' })], 160, 208, 0.72),
      mover([P('M-60 0C-50-34 30-40 52-8L80-24L74 6L82 26L52 12C30 30-40 30-60 0Z', pinta('#7E8AA8', 6)), circ(-34, -6, 4, { fill: '#fff' })], 210, 334, 0.9),
      mover([P('M30 0L54-16V16Z', pinta('#5A4A8A', 5)), circ(0, 0, 32, pinta('#5A4A8A', 5)), P('M-30 6L-6 4L-28 16Z', pinta('#fff', 3)), circ(-10, -11, 6, { fill: '#fff' }), P('M4-30Q-20-62-40-40', pinta('none', 5, '#C9B8FF')), circ(-41, -37, 9, { fill: '#FFF27A' })], 210, 444, 0.95),
      P('M252 560q8-10 0-20M268 560q8-10 0-20', pinta('none', 5, '#9BD8FF')), rect(6, 6, 508, 608, pinta('none', 6), 24),
    ];
  },
});

// ---------- Rosa de los vientos ----------
const RUMBOS = { norte: 0, noreste: 45, este: 90, sureste: 135, sur: 180, suroeste: 225, oeste: 270, noroeste: 315 };
const brujula = {
  id: 'brujula', help: `\`brujula:<rumbo>\`: rosa de los vientos que solo lleva escrita la N, con una flecha roja que sale del centro hacia ese rumbo. Rumbos: ${lista(RUMBOS)}. \`brujula:completa\` lleva las cuatro letras (N, S, E, O).`,
  list: () => [...Object.keys(RUMBOS), 'completa'], names: (p) => (p === 'completa' ? 'Rosa de los vientos' : p),
  render(p) {
    if (p !== 'completa' && !Object.hasOwn(RUMBOS, p)) fallo('brujula', p, `rumbos: ${lista(RUMBOS)}`);
    const punta = (a, l, r, c1, c2) => mover([poli([[0, -l], [r, -r], [0, 0]], pinta(c1, 5)), poli([[0, -l], [-r, -r], [0, 0]], pinta(c2, 5))], 220, 220, 1, a);
    return svg(440, 440, [circ(220, 220, 148, pinta('#EAF3FF', 7)), [45, 135, 225, 315].map((a) => punta(a, 116, 20, a === RUMBOS[p] ? C.senal : '#C5CADF', a === RUMBOS[p] ? '#FF6D9C' : '#EEF1FF')), [0, 90, 180, 270].map((a) => punta(a, 142, 30, a === RUMBOS[p] ? C.senal : C.azulOsc, a === RUMBOS[p] ? '#FF6D9C' : '#A9D3FF')),
      Object.hasOwn(RUMBOS, p) ? flecha(...polar(220, 220, 140, RUMBOS[p]), RUMBOS[p] + 180, 140) : '', circ(220, 220, 13, pinta(C.amarillo, 5)), texto('N', 220, 36, 62), p === 'completa' ? [texto('S', 220, 405, 62), texto('E', 404, 220, 62), texto('O', 34, 220, 62)] : '']);
  },
};

// ---------- Estados del agua ----------
const cubito = (x, y, a) => mover([rect(-44, -44, 88, 88, pinta('#BFE8FF', 7), 16), P('M-26-24h26M-26-24v26', pinta('none', 8, '#fff'))], x, y, 1, a);
const vapor = (x, y, k = 1) => mover(P('M0 0Q-24-28 0-56T0-112', pinta('none', 13, '#A9B7DA')), x, y, k);
const ESTADOS = {
  solido: ['Cubitos de hielo', () => [cubito(142, 250, -8), cubito(252, 258, 10), cubito(196, 160, 5), P('M70 316q130 24 262 0', pinta('none', 7, C.agua))]],
  liquido: ['Vaso de agua', () => [P('M106 70L130 346H270L294 70', { fill: '#F4FAFF' }), P('M116 176L130 346H270L284 176Q240 196 200 176T116 176Z', { fill: C.agua }), P('M116 176Q156 158 200 176T284 176', pinta('none', 6, C.azul)), P('M106 70L130 346H270L294 70', pinta('none', 9)), P('M144 210l8 84', pinta('none', 9, '#fff'))]],
  gaseoso: ['Olla con vapor', () => [vapor(140, 168), vapor(200, 156, 1.1), vapor(260, 168), rect(56, 222, 288, 30, pinta(C.grisOsc, 7), 14), P('M78 236H322V322A32 32 0 0 1 290 354H110A32 32 0 0 1 78 322Z', pinta(C.rojo, 7)), P('M104 206Q200 186 296 206V222H104Z', pinta('#D9E2F5', 6))]],
};
const particulas = (que) => {
  const s = [rect(40, 40, 320, 320, pinta('#F4FAFF', 8), 24)]; const b = (x, y) => circ(x, y, 23, pinta(C.azul, 5));
  if (que === 'solido') for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) s.push(b(75 + x * 50, 331 - y * 48));
  else if (que === 'liquido') s.push([[70, 330], [122, 326], [176, 332], [232, 326], [286, 331], [332, 318], [96, 284], [152, 278], [210, 284], [262, 276], [314, 268], [70, 240], [128, 234], [186, 238], [242, 228]].map((q) => b(...q)));
  else s.push([[84, 94], [230, 78], [326, 130], [150, 176], [262, 206], [80, 262], [180, 310], [320, 312]].map((q) => [b(...q), P(`M${q[0] - 34} ${q[1] + 14}q-6 8-14 8`, pinta('none', 5, C.gris))]));
  return s;
};
const estado = {
  id: 'estado', help: 'Estados del agua: `estado:solido`, `estado:liquido`, `estado:gaseoso`. Con `:particulas` detrás, cómo están sus partículas. Cambios: `estado:solido-liquido` (dos dibujos con una flecha; vale cualquier pareja: fusión, solidificación, evaporación, condensación, sublimación).',
  list: () => ['solido', 'liquido', 'gaseoso', 'solido:particulas', 'liquido:particulas', 'gaseoso:particulas', 'solido-liquido', 'liquido-solido', 'liquido-gaseoso', 'gaseoso-liquido'],
  names: (p) => ESTADOS[p]?.[0] ?? ({ 'solido-liquido': 'Fusión', 'liquido-solido': 'Solidificación', 'liquido-gaseoso': 'Evaporación', 'gaseoso-liquido': 'Condensación' })[p] ?? 'Partículas',
  render(params) {
    const [e, modo, sobra] = String(params).split(':'); const [a, b, c] = e.split('-');
    if (!Object.hasOwn(ESTADOS, a) || (b !== undefined && (!Object.hasOwn(ESTADOS, b) || a === b || modo)) || c || sobra || (modo !== undefined && modo !== 'particulas')) fallo('estado', params, 'solido, liquido o gaseoso; una pareja con guion; o :particulas');
    if (modo) return svg(400, 400, particulas(a));
    if (b) return svg(700, 320, [mover(ESTADOS[a][1](), -20, 0, 0.8), P('M308 150H350V122L396 166L350 210V182H308Z', pinta(C.senal, 5, C.senal)), mover(ESTADOS[b][1](), 392, 0, 0.8)]);
    return svg(400, 400, ESTADOS[a][1]());
  },
};
export const familias = [tierra, volcan, ciclo, relieve, oceano, brujula, estado];
