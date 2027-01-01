// Habitaciones ya montadas, escritas en corto, y «Montármela»: las seis estancias, solo con lo que cada cual tiene.
//   papel suelo [x de la ventana [y]]            la primera línea
//   cama 210 408 rosa g  > osito .5 .52          una cosa: qué, dónde y cómo (g: girada · -: pequeña · +: grande · un color) y, tras >, lo que lleva encima: qué, a qué parte del ancho y, si no va en su mesa, a qué parte del alto
//   Sin nada delante es un mueble (i-); con d: es una decoración de las de fuera; copa:12 es una copa de la vitrina.
import { info, COLORES, mesas } from './piezas.js';
import { CASA, deCasa } from './marcos.js';
import { escala } from './cuarto.js';
const COL = new Set(COLORES.map((c) => c.id)), idDe = (s) => (/^(copa|medalla):/.test(s) ? s : s.startsWith('d:') ? 'd-' + s.slice(2) : 'i-' + s), r1 = Math.round;
export function monta(texto, { tengo = null, casa = 'casa-tejado', desde = 1 } = {}) {
  const [cab, ...filas] = texto.trim().split('\n').map((l) => l.trim()).filter(Boolean), [papel, suelo, vx, vy] = cab.split(/\s+/), cosas = []; let n = desde;
  const lee = (s, padre) => {
    const t = s.trim().split(/\s+/); let id = idDe(t.shift()); const q = [], c = { n: 0, id, d: '', x: 0, y: 0, t: 1, v: 0 }; for (const p of t) if (p === 'g') c.v = 1; else if (p === '-') c.t = 0; else if (p === '+') c.t = 2; else if (COL.has(p)) c.c = p; else if (p === 'off') c.l = 0; else q.push(Number(p));
    if (tengo) { const s2 = sirve(id, tengo); if (!s2) return null; if (s2 !== id) { delete c.c; id = c.id = s2; } } const d = info(id); if (!d) return null; c.n = n++; const k = [.8, 1, 1.25][c.t];
    if (padre) { const D = info(padre.id), m = mesas(D); let u = q[0] ?? .5, v = q[1]; if (v === undefined) { const l = m.filter((a) => a.tipo !== 'asiento'), a = [...l].sort((a, b) => falta(a, u) - falta(b, u))[0] ?? m[0]; if (!a) return null; v = a.y; u = Math.max(a.x0, Math.min(a.x1, u)); } c.d = 'encima'; c.en = padre.n; c.x = r1((u - .5) * D.w); c.y = r1((D.donde === 'pared' ? v - .5 : v - 1) * D.h); }
    else { c.d = d.donde; c.x = q[0]; c.y = q[1]; if (d.donde === 'suelo' || d.donde === 'encima') { const w = d.w * escala(c.y) * k / 2; c.x = r1(Math.max(4 + w * .8, Math.min(996 - w * .8, c.x))); } } cosas.push(c); return c;
  };
  const falta = (a, u) => (u < a.x0 ? a.x0 - u : u > a.x1 ? u - a.x1 : 0);
  for (const f of filas) { const [m, ...h] = f.split('>'), p = lee(m); if (p) for (const s of h) lee(s, p); }
  const raiz = cosas.filter((c) => !c.en), resto = cosas.filter((c) => c.en); raiz.sort((a, b) => (a.d === 'suelo' || a.d === 'encima' ? a.y : -1) - (b.d === 'suelo' || b.d === 'encima' ? b.y : -1));
  const T = tengo && ((x) => tengo.has(x)), P = T && !T('papel:' + papel) ? deCasa(casa).papel : papel === '*' ? deCasa(casa).papel : papel, S = T && !T('suelo:' + suelo) ? deCasa(casa).suelo : suelo === '*' ? deCasa(casa).suelo : suelo; return { papel: P, suelo: S, ventana: { x: Number(vx ?? 250), y: Number(vy ?? 158) }, luz: 1, cosas: [...raiz, ...resto] };
}
/** Si no lo tiene, algo parecido de lo suyo; si no hay nada parecido, se salta sin decirlo. */
const PARECIDO = { 'i-cama-castillo': 'litera cama', 'i-litera': 'cama-castillo cama', 'i-cama-cohete': 'cama-barco cama', 'i-cama-barco': 'cama-cohete cama', 'i-sofa': 'butaca silla', 'i-butaca': 'puf silla', 'i-puf': 'butaca silla', 'i-lampara-seta': 'lampara', 'i-arana': 'farolillos lampara-techo', 'i-farolillos': 'lampara-techo', 'i-movil': 'banderines', 'i-bombillas': 'banderines', 'i-banderines': 'bombillas', 'i-alfombra-estrellas': 'alfombra-arcoiris', 'i-escritorio': 'mesa', 'i-tocador': 'armario', 'i-libreria': 'armario', 'i-balda-libros': 'cuadro-monte', 'i-cuadro-cohete': 'cuadro-monte', 'i-ventana-noche': 'ventana-sol', 'i-espejo-sol': 'cuadro-monte', 'i-cactus': 'planta', 'i-oso': 'cojines', 'i-tetera': 'lampara', 'i-gramofono': 'radio' };
const sirve = (id, tengo) => (tengo.has(id) ? id : (PARECIDO[id] ?? '').split(' ').filter(Boolean).map((i) => 'i-' + i).find((i) => tengo.has(i)) ?? null);

/** Las 12 cosas del primer día, puestas de tres maneras. CAMA es la que se elija. */
export const PRIMERAS = [
  { id: 'campo', nombre: 'De campo', texto: `margaritas tablas 300 150
    CAMA 760 410
    armario 175 404 > cojines .5 .03
    alfombra-arcoiris 520 540
    mesa 480 500 > lampara .2
    silla 345 512
    planta 630 404
    cama-mascota 850 585
    lampara-techo 745 26
    cuadro-monte 600 150
    ventana-sol 470 150` },
  { id: 'estrellas', nombre: 'De estrellas', texto: `estrellas moqueta 690 150
    CAMA 215 412 g
    cuadro-monte 215 122
    lampara-techo 548 26
    ventana-sol 400 150
    armario 850 404
    planta 380 402
    mesa 640 470 > lampara .8
    silla 770 505 g
    alfombra-arcoiris 420 550
    cojines 330 560 +
    cama-mascota 560 575` },
  { id: 'colores', nombre: 'De colores', texto: `cuadros damero 480 150
    CAMA 500 408
    armario 200 404
    cuadro-monte 330 140
    ventana-sol 730 150
    lampara-techo 600 26 -
    planta 660 404 > cojines .5 -.1 -
    alfombra-arcoiris 500 555
    mesa 800 470 > lampara .8
    silla 700 520
    cama-mascota 220 560` },
];
export const primera = (i, cama = 'cama', casa) => monta(PRIMERAS[i].texto.replace('CAMA', cama).replace(/planta 660 404 > .*/, 'planta 660 404\n    cojines 415 548'), { casa });

export const ESTANCIAS = [
  { id: 'dormir', nombre: 'Para dormir', foto: 'i-cama', texto: `estrellas moqueta 610 150
    cama-castillo 240 412
    libreria 440 402 > reloj 0
    balda-libros 440 118
    movil 330 30
    bombillas 730 14
    ventana-noche 790 150
    tocador 850 408
    mesa 640 440 > lampara-seta .2 > libros .8
    alfombra-estrellas 470 548
    oso 170 575
    cojines 330 590
    cama-mascota 610 580
    butaca 820 560 g
    lanas 700 590` },
  { id: 'leer', nombre: 'Para leer', foto: 'i-libreria', texto: `rayas tablas 455 150
    libreria 165 404 > lampara-seta .2
    libreria 300 404 g > cactus .8
    chimenea 660 406 > tetera .2 > d:libro-rosa .5 > tarta .82
    balda-libros 712 140
    balda-plantas 860 165
    lampara-techo 575 26
    farolillos 260 26
    alfombra-arcoiris 520 545 +
    butaca 330 500
    sofa 780 545 g
    mesa 520 560 - > libros .25 > lampara .8
    planta 850 404
    cojines 420 600
    cama-mascota 190 590` },
  { id: 'jugar', nombre: 'Para jugar', foto: 'i-tobogan', texto: `topos damero 300 140
    tobogan 200 412
    recreativa 400 404
    tienda 800 410
    baul 610 408
    banderines 300 26
    farolillos 680 26
    cuadro-cohete 530 140
    alfombra-estrellas 500 520
    tren 690 560
    caballito 170 585
    bloques 340 560
    oso 890 575
    d:balon 470 590
    puf 480 500` },
  { id: 'cocinar', nombre: 'Para cocinar', foto: 'i-cocina', texto: `cuadros damero 330 150
    cocina 160 404
    armario 290 404
    chimenea 520 406 > tetera .25 > caramelos .55 > d:tetera .85
    balda-plantas 520 140
    palomitas 860 420
    lampara-techo 610 26
    banderines 330 26
    reloj-cuco 690 140
    planta 690 402
    alfombra-arcoiris 520 545
    mesa 500 540 > tarta .2 > d:cesta-fruta .82
    silla 360 555
    silla 640 555 g
    d:sandia 760 590
    cama-mascota 190 580` },
  { id: 'musica', nombre: 'Para tocar', foto: 'i-bateria', texto: `melocoton oscuro 210 150
    bateria 500 420
    d:piano 220 412
    guitarra 680 408
    sofa 820 480 g
    balda 820 160 > radio .3 > cactus .75
    bombillas 500 24 +
    farolillos 640 26
    espejo-sol 380 200
    alfombra-estrellas 480 550
    mesa 200 560 > gramofono .3
    d:tambor 350 580
    puf 640 580
    lampara-seta 330 402
    planta 890 600` },
  { id: 'espacio', nombre: 'Del espacio', foto: 'i-cama-cohete', texto: `estrellas oscuro 480 140
    cama-cohete 210 414
    laboratorio 690 412
    telescopio 440 420
    saturno 880 420
    cuadro-cohete 330 120
    movil 780 26
    lampara-techo 610 26
    alfombra-estrellas 480 545
    escritorio 800 575 g
    d:robot 610 560
    d:sistema-solar 220 575
    puf 400 575
    d:bola-nieve 330 402` },
];
export const estancia = (id, tengo, casa) => monta(ESTANCIAS.find((e) => e.id === id).texto.replace(/ > reloj 0/, ''), { tengo, casa });
/** Una habitación recién abierta: empapelada y con cuatro cosas, para que no asuste. */
export const recien = (k) => monta([`melocoton tablas 480 150\n sofa 480 420\n alfombra-arcoiris 480 540\n lampara-techo 700 26\n planta 760 406`, `estrellas moqueta 480 150\n tienda 300 412\n alfombra-estrellas 520 540\n bombillas 500 24\n cojines 600 560`][k % 2]);
export { CASA };
