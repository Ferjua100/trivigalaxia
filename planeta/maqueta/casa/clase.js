// Las casas de la clase de la muestra, por dentro: doce hechas a mano y, para el resto, una estancia. Todo INVENTADO. En el juego lo dice el servidor.
import { monta, estancia, primera, ESTANCIAS } from './estancias.js';
import { todos } from './piezas.js';
import { PAPELES, SUELOS } from './papeles.js';
/** Las copas de cada cual. La fecha y la clase, en el juego, salen siempre de la vitrina. */
export const COPAS = {
  NoraLuna: [{ id: 'copa:31', copa: 'cometa', dia: '2027-01-21', clase: '3.º B' }, { id: 'medalla:27', copa: 'plata', dia: '2026-12-10', clase: '3.º B' }],
  DaniGol: [{ id: 'copa:12', copa: 'estrella', dia: '2026-11-12', clase: '3.º B' }, { id: 'copa:27', copa: 'galaxia', dia: '2026-12-10', clase: '3.º B' }, { id: 'medalla:31', copa: 'bronce', dia: '2027-01-21', clase: '3.º B' }],
  Leo_10: [{ id: 'copa:19', copa: 'ajedrez', dia: '2026-11-26', clase: '3.º B' }, { id: 'medalla:12', copa: 'plata', dia: '2026-11-12', clase: '3.º B' }, { id: 'copa:22', copa: 'luna', dia: '2026-12-03', clase: null }],
  ElsaNieve: [{ id: 'copa:15', copa: 'luna', dia: '2026-11-19', clase: null }],
};
const CASAS = {
  AdamPi: [`copos nevado 480 160
    chimenea 690 408 > lampara-seta .2 > d:bola-nieve .5 > tetera .82
    cama 215 412 celeste > d:osito .52 .5 -
    balda 690 150 > cactus .2 > libros .5 > d:bola-nieve .82
    cuadro-monte 215 122 azul
    farolillos 355 24
    lampara-techo 560 24 -
    alfombra-estrellas 610 535
    butaca 860 500 g celeste
    cojines 505 580 azul
    mesa 330 500 - blanco > tetera .25 > d:helado .8
    d:muneco-nieve 130 590
    cama-mascota 700 590
    d:abeto 390 406
    puf 440 520 blanco
    lanas 600 590`],
  AinaMar: [`olas orilla 470 150
    cama-barco 200 414
    acuario 660 408
    banera 850 480 g
    balda-plantas 850 165
    cuadro-monte 735 130 blanco -
    farolillos 300 24
    lampara-techo 610 24 azul
    alfombra-arcoiris 460 545
    d:helado 560 560
    puf 330 560 celeste
    planta 470 402 +
    d:cofre-loro 160 595
    cama-mascota 620 590
    d:balon 730 596 +`],
  CloeStar: [`nubes algodon 215 135
    cama-castillo 780 414 rosa
    columpio-huevo 345 22
    movil 560 24
    d:piano 510 410
    espejo-sol 460 150
    ventana-noche 690 150 blanco
    libreria 175 404 blanco > lampara-seta .3
    bombillas 830 22 -
    alfombra-estrellas 500 540
    oso 860 590 blanco
    d:tulipanes 640 402
    mesa 220 540 - blanco > tarta .2 > tetera .82
    cojines 590 575 morado
    cojines 415 590 rosa
    cama-mascota 700 560`],
  DaniGol: [`melocoton pistas 190 150
    bateria 480 416 azul
    recreativa 860 412
    guitarra 660 406
    balda 480 205 > copa:12 .2 > copa:27 .5 > medalla:31 .8
    bombillas 480 22 +
    cuadro-cohete 690 130
    armario 330 402 azul
    sofa 210 520 verde
    d:balon 720 575 +
    mesa 860 580 azul - > radio .2 > d:copa .82
    alfombra-arcoiris 500 550
    puf 420 590 verde
    d:cama-elastica 610 560 -
    cama-mascota 300 600
    lampara-techo 790 24`],
  ElsaNieve: [`rosas mosaico 370 140
    cama-castillo 210 414 morado
    arana 490 20 +
    tocador 800 408 morado
    d:trono 530 408
    ventana-noche 800 130 blanco
    balda 665 165 rosa - > copa:15 .5 > d:pensamientos .15 > d:lavanda .85
    alfombra-estrellas 520 540 +
    d:tulipanes 385 402
    d:tulipanes 655 402 g
    sofa 850 550 g rosa
    mesa 640 560 - blanco > tarta .2 > tetera .82
    cojines 330 570 rosa
    cama-mascota 180 590
    caballito 415 480 blanco -`],
  EricZeta: [`circuitos rejilla 480 150
    cama-cohete 205 416
    laboratorio 690 412 azul
    telescopio 440 420
    saturno 870 410
    movil 700 22 -
    lampara-techo 585 22 azul
    cuadro-cohete 330 120 azul
    balda 840 150 azul > d:bombilla .2 > radio .5 > d:bola-nieve .82
    alfombra-estrellas 460 548
    d:robot 600 545
    d:perro-robot 330 585
    escritorio 830 580 g azul
    puf 180 580 morado
    d:brujula 710 590`],
  Greta_: [`hojarasca hojas 640 150
    libreria 170 404 > planta .3 -
    libreria 300 404 g > cactus .75
    chimenea 480 406 > d:setas-luz .2 > d:libro-rosa .5 > lampara-seta .82
    balda-plantas 480 140
    balda-libros 235 116
    tienda 805 412
    lampara-techo 362 22 -
    bombillas 780 20
    alfombra-arcoiris 500 540
    butaca 320 510 
    d:mecedora 670 500 g
    mesa 500 570 - > libros .22 > tetera .8
    d:setas-luz 640 402 +
    d:calabaza 150 590
    cama-mascota 640 590
    planta 890 590 +`],
  HugoLince: [`carpa pistas 600 175
    tobogan 205 414
    tren 750 420
    palomitas 420 406
    d:guinol 575 406
    banderines 300 22
    banderines 700 22 g
    farolillos 480 22
    cuadro-cohete 330 170 rojo
    espejo-sol 750 180
    alfombra-estrellas 480 530
    caballito 200 580
    baul 850 575
    bloques 400 580
    d:torre-cartas 560 585
    d:globo-atado 865 26
    oso 330 500`],
  IreneSol: [`praderas cesped 185 140
    caballete 200 420
    mesa 560 470 > d:cesta-fruta .2 > d:girasol .8
    silla 440 490
    silla 690 490 g
    cocina 860 408
    libreria 720 402 verde > planta .3 -
    balda-plantas 480 130
    balda-plantas 630 130 g
    lampara-techo 760 22 verde
    planta 350 402 +
    d:lavanda 430 402 +
    d:tulipanes 560 402 +
    d:girasol 645 404 +
    alfombra-arcoiris 560 555
    d:pensamientos 180 590 +
    d:pensamientos 300 596 +
    cama-mascota 420 590
    columpio-huevo 330 20 -
    d:tulipanes 850 595 + g`],
  JanaPop: [`caramelos chocolate 480 150
    cocina 160 406
    palomitas 300 408
    tocador 850 408 rosa
    chimenea 680 406 rosa > tarta .2 > caramelos .5 > d:tetera .82
    balda 680 145 rosa > caramelos .15 > tarta .5 > d:helado .82
    banderines 300 22
    lampara-techo 850 22 rosa
    mesa 470 520 rosa > tarta .2 > caramelos .82
    puf 330 560 rosa
    puf 610 560 amarillo
    alfombra-arcoiris 470 555 +
    planta 560 402
    d:helado 760 590 +
    d:helado 810 596 +
    cama-mascota 180 590
    cojines 880 585 rosa`],
  Leo_10: [`renglones tablas 480 150
    libreria 175 404
    libreria 305 404 > lampara-seta .3
    libreria 850 404 g > copa:22 .7
    escritorio 660 412
    balda 660 130 > copa:19 .25 > medalla:12 .55 > d:abaco .85
    balda-libros 235 110
    reloj-cuco 375 145
    lampara-techo 830 22
    chimenea 480 406 > libros .2 > d:libro-rosa .5 > cactus .85
    alfombra-estrellas 460 540
    butaca 310 520 azul
    d:caballo-ajedrez 180 590
    sofa 800 560 g azul
    mesa 560 570 - > libros .2 > tetera .82
    d:globo-terraqueo 640 500 -
    cama-mascota 430 595`],
  LiaNube: [`setas musgo 330 150
    litera 210 414 > d:osito .6 .23 -
    tienda 800 412
    d:setas-luz 640 402 +
    d:setas-luz 385 402 +
    butaca 520 420
    balda-plantas 520 130
    cuadro-monte 645 140 verde
    movil 735 22
    alfombra-arcoiris 480 545 +
    mesa 660 520 - verde > lampara-seta .2 > tetera .82
    columpio-huevo 850 20 -
    tren 250 570
    bloques 420 590
    oso 870 585
    cama-mascota 580 590
    lanas 760 590`],
  LolaFlor: [`hojas ladrillo 660 150
    banera 250 430 > d:pensamientos .9 .3
    balda-plantas 200 150
    balda-plantas 350 150 g
    d:abeto 480 404
    planta 420 402 +
    sofa 700 440 rosa
    lampara-techo 480 22 verde
    farolillos 830 22
    mesa 470 540 - blanco > tetera .2 > d:tulipanes .82
    d:tulipanes 860 404 +
    d:lavanda 575 402 +
    d:girasol 140 590 +
    d:lavanda 200 598 +
    d:tulipanes 300 590 + g
    d:pensamientos 850 590 +
    alfombra-arcoiris 640 545
    cama-mascota 700 580
    butaca 880 520 g`],
};
/** La que ya ha decorado la propia, para abrir la muestra con la casa llena (y con una copa por colocar). */
const LA_MIA = [`topos tablas 480 150
    chimenea 690 408 > lampara-seta .2 > medalla:27 .5 > cactus .82
    cama-castillo 240 414
    libreria 415 402 > planta .3 -
    balda 690 150 > libros .25 > tetera .75
    movil 330 22
    farolillos 850 22
    sofa 700 540 g
    alfombra-arcoiris 460 550
    mesa 440 540 - > tarta .22 > d:tulipanes .8
    armario 870 408
    oso 150 590
    cama-mascota 570 595
    cojines 300 585
    planta 555 402`, `estrellas moqueta 330 150
    acuario 230 410
    telescopio 440 416
    d:piano 700 410
    balda-libros 600 130
    bombillas 500 20
    puf 330 540
    alfombra-estrellas 500 540
    d:dino 820 580 g
    guitarra 860 410`, `nubes algodon 480 150
    libreria 215 404
    balda-libros 720 130
    escritorio 720 408 > lampara .2
    bombillas 300 20
    alfombra-arcoiris 480 545
    butaca 330 520
    mesa 520 545 - > libros .3 > tetera .8
    planta 90 560 +
    oso 860 590 g
    cojines 640 590`];
const hechas = new Map();
/** Cómo es la casa de alguien por dentro. `k`: el número en la clase; `n`: cuántas habitaciones tiene abiertas la clase. */
export function casaDentro(g, k = 0, n = 1) {
  const llave = g.apodo + n; let r = hechas.get(llave); if (r) return r; const habs = (CASAS[g.apodo] ?? []).map((t) => monta(t, { casa: g.casa })), T = new Set([...todos().map((c) => c.id), ...PAPELES_IDS, ...SUELOS_IDS]);
  for (let i = habs.length; i < n; i++) { const e = ESTANCIAS[(k * 5 + i * 2) % ESTANCIAS.length], q = estancia(e.id, T, g.casa); q.papel = PAPELES_IDS[(k * 7 + i * 3) % PAPELES_IDS.length].slice(6); q.suelo = SUELOS_IDS[(k * 5 + i) % SUELOS_IDS.length].slice(6); habs.push(q); } hechas.set(llave, r = { obras: OBRAS.has(g.apodo) ? 1 : 0, habitaciones: habs.slice(0, Math.max(1, n)) }); return r;
}
export const OBRAS = new Set(['KikeRayo']), LAS_DOCE = Object.keys(CASAS).slice(0, 12);
export const laMia = (n = 1) => ({ obras: 0, habitaciones: LA_MIA.slice(0, n).map((t) => monta(t, { casa: 'casa-seta' })) });
const lista = (l) => (Array.isArray(l) ? l : l instanceof Map ? [...l.values()] : Object.values(l)), PAPELES_IDS = lista(PAPELES).map((p) => 'papel:' + p.id), SUELOS_IDS = lista(SUELOS).map((p) => 'suelo:' + p.id);
/** Lo que tiene la propia en la muestra: lo del primer día, lo que ha traído el planeta y algo de lo ganado. Quien integra puede pasar el suyo. */
export function loMio(pasos) { const t = new Set(); for (const m of todos()) { const c = m.como?.tipo; if (m.id[0] === 'd' || c === 'inicio' || (c === 'paso' && (!pasos || pasos.includes(m.como.id)))) t.add(m.id); } for (const i of ['i-telescopio', 'i-acuario', 'i-guitarra', 'i-radio', 'i-tetera', 'i-tarta', 'i-balda-libros', 'i-libros', 'i-puf', 'i-farolillos']) t.add(i); for (const [l, p] of [[lista(PAPELES), 'papel:'], [lista(SUELOS), 'suelo:']]) for (const q of l) if (q.de === 'inicio' || (!q.de.startsWith('casa:') && (!pasos || pasos.includes(q.de)))) t.add(p + q.id); return t; }
export { primera };
