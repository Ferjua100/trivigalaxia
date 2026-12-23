// Diagramas de ciencias naturales: planta, árbol, flor, hoja, células, insecto, pez y ave.
import { C, P, circ, diagrama, elip, linea, mover, pinta, rect } from './_trazo.mjs';

const nubeVerde = 'M100 190C50 190 40 130 85 115C80 60 150 40 180 70C215 25 290 45 290 95C345 100 345 175 290 185Q200 215 100 190Z';

const planta = diagrama({
  id: 'planta', nombre: 'Planta con flor', w: 420, h: 500,
  partes: { flor: ['flor', 197, 82, 75, 140], hoja: ['hoja', 115, 227, 300, 112], tallo: ['tallo', 197, 292, 270, 106], raiz: ['raíz', 235, 427, 110, 103], fruto: ['fruto', 302, 222, 75, 92] },
  dibuja: () => [
    rect(6, 346, 408, 148, pinta('#C98F5B', 6), 26), P('M6 372V372A26 26 0 0 1 32 346H388A26 26 0 0 1 414 372V376H6Z', pinta('#8BD06B', 6)),
    [[60, 440], [112, 470], [330, 462], [368, 410], [52, 402]].map(([x, y]) => elip(x, y, 9, 6, { fill: '#A36F3F' })),
    P('M200 350C200 390 204 420 198 470M200 372C180 400 150 402 128 432M200 380C222 410 250 408 276 440M200 400C186 430 172 440 160 466M201 410C214 436 232 440 240 468', pinta('none', 15)),
    P('M200 350C200 390 204 420 198 470M200 372C180 400 150 402 128 432M200 380C222 410 250 408 276 440M200 400C186 430 172 440 160 466M201 410C214 436 232 440 240 468', pinta('none', 8, '#FFE9C4')),
    P('M200 200C240 196 288 170 298 196', pinta('none', 17)), P('M200 200C240 196 288 170 298 196', pinta('none', 8, C.verde)),
    linea(200, 356, 200, 110, 24), linea(200, 356, 200, 110, 13, C.verde),
    P('M200 262C160 240 150 190 84 198C82 250 140 292 200 262Z', pinta(C.verde, 6)), P('M198 260Q150 240 108 214', pinta('none', 5, C.verdeOsc)),
    P('M200 318C240 300 246 254 312 262C314 312 260 344 200 318Z', pinta(C.verde, 6)), P('M202 316Q250 300 288 276', pinta('none', 5, C.verdeOsc)),
    circ(298, 222, 27, pinta(C.rojo, 6)), P('M284 200Q298 210 312 200M298 196V208', pinta('none', 7, C.verdeOsc)), P('M284 220q2-8 9-10', pinta('none', 5, '#fff')),
    Array.from({ length: 7 }, (_, i) => mover(elip(0, -42, 21, 30, pinta(C.rosa, 6)), 200, 88, 1, (i * 360) / 7)), circ(200, 88, 25, pinta(C.amarillo, 6)),
  ],
});

const arbol = diagrama({
  id: 'arbol', nombre: 'Árbol', w: 460, h: 500,
  partes: { copa: ['copa', 290, 112, 60, 124], tronco: ['tronco', 224, 298, 90, 128], raices: ['raíces', 239, 458, 75, 124], rama: ['rama', 150, 314, 200, 80], hoja: ['hoja', 52, 224, 315, 90] },
  dibuja: () => [
    rect(6, 390, 448, 104, pinta('#C98F5B', 6), 24), P('M6 414A24 24 0 0 1 30 390H430A24 24 0 0 1 454 414V418H6Z', pinta('#8BD06B', 6)),
    P('M196 396C180 420 130 418 104 452C140 440 170 452 184 440C190 456 186 470 192 484C202 472 206 456 216 446C228 456 230 470 244 484C246 464 240 452 250 440C280 456 300 442 336 456C314 424 262 420 246 396Z', pinta('#B98050', 6)),
    P('M190 400C200 350 198 300 194 262L112 214L122 196L196 226V160H244V210L316 178L324 196L246 250C242 300 244 350 252 400Z', pinta(C.marron, 6)), P('M204 330C160 310 120 300 74 256', pinta('none', 27)), P('M206 330C160 310 120 300 74 256', pinta('none', 15, C.marron)), mover(P('M0 0C-22-10-22-36 0-50C22-36 22-10 0 0Z', pinta('#87DB87', 5)), 78, 260, 1.45, -40), mover(P('M0 0C-22-10-22-36 0-50C22-36 22-10 0 0Z', pinta('#87DB87', 5)), 112, 288, 1.3, 20), P('M212 380V340M230 350V290M214 290V250', pinta('none', 5, C.marronOsc)),
    mover(P(nubeVerde, pinta(C.verde, 5)), -4, 2, 1.17), P('M130 120q14-26 40-22M250 90q26-8 40 14M200 170q22 14 44 0', pinta('none', 6, '#87DB87')),
    mover([P('M0 0C-26-12-26-46 0-62C26-46 26-12 0 0Z', pinta('#F6B73C', 5)), P('M0 12V-44', pinta('none', 5, C.marron))], 316, 378, 1.35, 35),
  ],
});

const flor = diagrama({
  id: 'flor', nombre: 'Flor abierta por la mitad', w: 480, h: 480,
  partes: {
    petalo: ['pétalo', 84, 174, 315, 80], sepalo: ['sépalo', 154, 346, 235, 100], estambre: ['estambre', 165, 169, 345, 113], pistilo: ['pistilo', 247, 220, 40, 158],
    estigma: ['estigma', 243, 120, 40, 101], ovario: ['ovario', 256, 298, 100, 162], tallo: ['tallo', 240, 436, 90, 112],
  },
  dibuja: () => [
    linea(240, 350, 240, 474, 28), linea(240, 350, 240, 474, 16, C.verde),
    P('M232 338C120 350 20 260 40 120C60 100 90 118 100 132C108 90 134 82 156 96C150 180 200 270 236 310Z', pinta(C.rosa, 6)), P('M248 338C360 350 460 260 440 120C420 100 390 118 380 132C372 90 346 82 324 96C330 180 280 270 244 310Z', pinta(C.rosa, 6)),
    P('M210 316C130 280 90 220 78 150M270 316C350 280 390 220 402 150', pinta('none', 5, '#E0568F')),
    P('M236 350C190 366 140 356 116 322C160 316 200 322 236 338ZM244 350C290 366 340 356 364 322C320 316 280 322 244 338Z', pinta(C.verde, 6)),
    [[-1, 166, 176, 214], [1, 314, 176, 266], [-1, 196, 206, 226], [1, 284, 206, 254]].map(([s, x, y, bx]) => [P(`M${bx} 318Q${x + s * -2} 270 ${x} ${y}`, pinta('none', 6, '#C9A227')), elip(x, y - 6, 12, 18, { ...pinta(C.amarillo, 5), transform: `rotate(${s * 14} ${x} ${y})` })]),
    P('M240 340C200 340 196 290 226 268C234 240 232 170 231 134H249C248 170 246 240 254 268C284 290 280 340 240 340Z', pinta('#A8D94F', 6)), elip(240, 126, 22, 13, pinta('#7DB52F', 6)),
    [[228, 296], [252, 296], [240, 316]].map(([x, y]) => circ(x, y, 8, pinta('#fff', 4))),
  ],
});

const hoja = diagrama({
  id: 'hoja', nombre: 'Hoja', w: 480, h: 340,
  partes: { limbo: ['limbo', 246, 107, 20, 98], nervios: ['nervios', 302, 169, 145, 124], peciolo: ['peciolo', 52, 187, 0, 93], borde: ['borde', 399, 230, 130, 72] },
  dibuja: () => [
    P('M112 172Q60 176 18 200', pinta('none', 22)), P('M112 172Q60 176 18 200', pinta('none', 11, '#7DB52F')),
    P('M106 172C140 60 300 20 456 130C420 270 220 330 106 172Z', pinta(C.verde, 7)),
    P('M108 172Q280 180 440 134M170 172Q200 130 232 96M170 172Q200 210 226 246M238 172Q276 130 318 92M238 173Q280 206 316 246M312 164Q346 136 380 112M312 165Q352 186 382 214', pinta('none', 7, '#D8F3A5')),
  ],
});

const mito = (x, y, a) => mover([elip(0, 0, 30, 16, pinta(C.naranja, 5)), P('M-18 3l7-9l8 11l8-11l8 9', pinta('none', 4, '#8A3B12'))], x, y, 1, a);
const nucleo = (x, y) => [circ(x, y, 52, pinta(C.morado, 6)), circ(x + 8, y + 4, 19, { fill: '#4B2BA8' }), P(`M${x - 32} ${y - 12}q10-18 28-20`, pinta('none', 5, C.lila))];
const celula = diagrama({
  id: 'celula', nombre: 'Célula animal', w: 480, h: 400,
  partes: { nucleo: ['núcleo', 254, 189, 35, 134], membrana: ['membrana', 62, 134, 315, 74], citoplasma: ['citoplasma', 256, 304, 170, 90], mitocondria: ['mitocondria', 129, 242, 235, 114] },
  dibuja: () => [
    P('M240 28C330 14 440 70 448 180C456 290 380 380 260 372C140 380 34 320 36 210C36 100 130 40 240 28Z', pinta('#F0669B', 6)), P('M242 46C326 34 422 82 430 182C436 280 366 360 260 354C150 360 54 306 54 210C54 112 142 58 242 46Z', pinta('#FFE3EC', 4)),
    nucleo(232, 196), mito(134, 238, -30), mito(352, 268, 40), mito(340, 118, -15), mito(170, 320, 10), circ(116, 160, 17, pinta('#A8E0FF', 5)), circ(300, 308, 13, pinta('#A8E0FF', 5)),
    [[190, 96], [210, 104], [384, 200], [396, 214], [230, 280], [90, 200], [300, 90]].map(([x, y]) => circ(x, y, 4, { fill: '#D8477F' })),
  ],
});
const cloro = (x, y, a) => mover([elip(0, 0, 32, 18, pinta('#3FAE4C', 5)), P('M-16-6V6M-5-9V9M6-9V9M17-6V6', pinta('none', 4, '#1E6B2E'))], x, y, 1, a);
const vegetal = diagrama({
  id: 'celula-vegetal', nombre: 'Célula vegetal', w: 540, h: 400,
  partes: { pared: ['pared celular', 448, 110, 90, 78], membrana: ['membrana', 431, 200, 90, 96], nucleo: ['núcleo', 118, 156, 270, 124], vacuola: ['vacuola', 330, 190, 45, 120], cloroplasto: ['cloroplasto', 299, 320, 160, 70], citoplasma: ['citoplasma', 180, 238, 235, 64], mitocondria: ['mitocondria', 122, 306, 235, 90] },
  dibuja: () => [
    rect(20, 20, 440, 360, pinta('#4DA33A', 6), 40), rect(44, 44, 392, 312, pinta('#E9F9D2', 0), 26), rect(47, 47, 386, 306, pinta('none', 7, '#F0669B'), 24),
    P('M250 76C330 60 408 84 410 170C414 250 380 288 300 280C230 284 214 240 214 180C212 120 214 84 250 76Z', pinta('#A8E0FF', 5)), P('M244 130q8-30 40-34', pinta('none', 7, '#fff')),
    nucleo(134, 156), cloro(104, 78, -10), cloro(94, 244, 60), cloro(290, 318, 5), cloro(392, 310, -25), cloro(196, 82, 20), mito(140, 306, -20), mito(214, 316, 12),
  ],
});

const insecto = diagrama({
  id: 'insecto', nombre: 'Insecto', w: 480, h: 400,
  partes: { cabeza: ['cabeza', 110, 187, 250, 88], torax: ['tórax', 188, 226, 200, 110], abdomen: ['abdomen', 348, 229, 150, 114], antenas: ['antenas', 105, 125, 60, 84], patas: ['patas', 258, 329, 110, 94], alas: ['alas', 330, 70, 45, 74] },
  dibuja: () => [ // seis patas: las tres del otro lado, más claras
    P('M168 240L144 284L128 334M212 244L222 296L212 342M248 232L304 284L306 338', pinta('none', 9, '#8A86A8')),
    P('M150 236L118 290L96 350M196 244L190 300L166 356M236 236L270 296L262 354', pinta('none', 11)),
    P('M196 168C200 90 280 30 370 44C400 80 330 160 212 182Z', pinta('#CDEEFF', 6)), P('M216 176C280 120 380 100 436 130C430 176 320 210 224 196Z', pinta('#E4F6FF', 6)), P('M214 168Q280 110 350 66M232 188Q330 160 410 142', pinta('none', 4, '#7FBCE0')),
    P('M226 206C260 160 400 170 446 232C400 286 260 270 226 214Z', pinta(C.amarillo, 6)), P('M290 178Q276 212 290 256M340 180Q328 216 340 262M388 192Q380 220 388 256', pinta('none', 15)),
    elip(186, 208, 52, 42, pinta(C.dorado, 6)), circ(108, 204, 38, pinta(C.dorado, 6)), elip(92, 196, 12, 16, { fill: C.tinta }), circ(89, 190, 4, { fill: '#fff' }), P('M84 222q10 10 22 4', pinta('none', 5)),
    P('M96 168C92 120 74 104 50 100M116 166C116 124 100 90 78 80', pinta('none', 7)), circ(48, 99, 7, { fill: C.tinta }), circ(76, 79, 7, { fill: C.tinta }),
  ],
});

const pez = diagrama({
  id: 'pez', nombre: 'Pez', w: 480, h: 360,
  partes: { cola: ['cola', 420, 157, 30, 98], 'aleta-dorsal': ['aleta dorsal', 250, 70, 45, 74], branquias: ['branquias', 134, 204, 195, 124], escamas: ['escamas', 292, 190, 150, 130], ojo: ['ojo', 89, 151, 330, 110], boca: ['boca', 34, 189, 215, 88], aleta: ['aleta', 265, 297, 160, 84] },
  dibuja: () => [
    P('M366 180C400 140 440 92 462 90C450 140 450 220 462 270C440 268 400 220 366 180Z', pinta(C.naranja, 6)), P('M160 92C190 40 290 40 326 110Z', pinta(C.naranja, 6)), P('M220 268C230 310 270 316 300 308Q290 280 290 254Z', pinta(C.naranja, 6)), P('M200 76L190 100M236 62L232 96M272 70L276 98', pinta('none', 4)),
    P('M26 184C70 90 220 60 380 180C220 300 70 278 26 184Z', pinta(C.amarillo, 6)),
    P('M196 130q18 14 0 30q18 14 0 30q18 14 0 30M236 122q18 14 0 30q18 14 0 30q18 14 0 30q16 12 0 28M276 130q18 14 0 30q18 14 0 30q18 14 0 30M314 146q16 14 0 28q16 14 0 28', pinta('none', 5, C.dorado)),
    P('M150 112Q190 184 150 256', pinta('none', 7)), P('M134 160Q146 184 134 212M120 168Q128 184 120 204', pinta('none', 5, C.rojoOsc)),
    P('M192 214C232 206 250 236 236 262C210 262 190 244 192 214Z', pinta(C.naranja, 6)), circ(86, 158, 17, pinta('#fff', 5)), circ(83, 159, 8, { fill: C.tinta }), P('M30 194Q52 206 66 194', pinta('none', 6)),
  ],
});

const ave = diagrama({
  id: 'ave', nombre: 'Ave', w: 440, h: 420,
  partes: { pico: ['pico', 46, 134, 195, 103], ala: ['ala', 238, 218, 45, 130], cola: ['cola', 400, 206, 0, 100], patas: ['patas', 230, 368, 90, 100], cabeza: ['cabeza', 117, 73, 45, 92], pecho: ['pecho', 109, 254, 235, 98] },
  dibuja: () => [
    P('M184 316V380M184 380L156 396M184 380L186 400M184 380L212 394M232 316V380M232 380L204 396M232 380L234 400M232 380L260 394', pinta('none', 10, C.naranja)),
    P('M300 250L420 176L432 216L404 226L418 252L330 296Z', pinta(C.azulOsc, 6)),
    P('M62 124C64 60 130 40 166 72C200 104 200 150 250 172C310 196 350 230 334 270C312 330 180 340 124 300C84 268 86 220 80 170Z', pinta(C.azul, 6)), P('M84 184C92 160 130 170 148 210C166 256 190 300 220 324C180 328 146 316 124 300C88 270 88 226 84 184Z', { fill: '#FFE3B0' }),
    P('M160 190C220 170 300 200 330 262C280 288 200 280 160 190Z', pinta(C.azulOsc, 6)), P('M200 214Q240 220 276 256M190 232Q220 246 240 266', pinta('none', 5, '#8DB4FF')),
    P('M66 96L4 128L72 150Z', pinta(C.amarillo, 6)), P('M8 128L68 126', pinta('none', 4)), circ(108, 104, 11, { fill: C.tinta }), circ(104, 100, 4, { fill: '#fff' }),
  ],
});
export const familias = [planta, arbol, flor, hoja, celula, vegetal, insecto, pez, ave];
