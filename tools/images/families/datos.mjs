// Gráficos con datos y series lógicas.
import { C, P, RAD, VIVOS, anchoTexto, circ, fallo, linea, lista, mover, n, pinta, poli, rect, sector, svg, texto } from './_trazo.mjs';
import { COLORES, FORMAS, forma } from './figura.mjs';

export const TILDES = { platano: 'plátano', platanos: 'plátanos', limon: 'limón', melon: 'melón', futbol: 'fútbol', natacion: 'natación', miercoles: 'miércoles', sabado: 'sábado', autobus: 'autobús', avion: 'avión', arbol: 'árbol', pajaro: 'pájaro', pajaros: 'pájaros', numero: 'número', musica: 'música', ingles: 'inglés', raton: 'ratón', leon: 'león', delfin: 'delfín', otono: 'otoño', nino: 'niño', ninos: 'niños', nina: 'niña', ninas: 'niñas', ano: 'año', mama: 'mamá', papa: 'papá', martin: 'Martín', ines: 'Inés', raul: 'Raúl', hector: 'Héctor', monica: 'Mónica', andres: 'Andrés', sofia: 'Sofía', lucia: 'Lucía', maria: 'María', jesus: 'Jesús', jose: 'José', camion: 'camión', balon: 'balón', dia: 'día', salmon: 'salmón', jamon: 'jamón',
  azucar: 'azúcar', azucares: 'azúcares', proteina: 'proteína', proteinas: 'proteínas', nitrogeno: 'nitrógeno', oxigeno: 'oxígeno', hidrogeno: 'hidrógeno', dioxido: 'dióxido', organico: 'orgánico', organica: 'orgánica', plastico: 'plástico', plasticos: 'plásticos', carton: 'cartón', vehiculos: 'vehículos', energia: 'energía', violin: 'violín', bateria: 'batería', percusion: 'percusión', saxofon: 'saxofón', acordeon: 'acordeón', comic: 'cómic', poesia: 'poesía', telefono: 'teléfono', television: 'televisión', lapiz: 'lápiz', esqui: 'esquí', voley: 'vóley', buho: 'búho', tiburon: 'tiburón', halcon: 'halcón', aguila: 'águila', calabacin: 'calabacín', maiz: 'maíz', cafe: 'café', nispero: 'níspero', montana: 'montaña', tunel: 'túnel', arboles: 'árboles', dias: 'días', anos: 'años', manana: 'mañana', jupiter: 'Júpiter', africa: 'África', america: 'América', oceania: 'Oceanía', antartida: 'Antártida', japon: 'Japón', mexico: 'México', peru: 'Perú', canada: 'Canadá', espana: 'España', almeria: 'Almería', malaga: 'Málaga', cadiz: 'Cádiz', cordoba: 'Córdoba', jaen: 'Jaén', avila: 'Ávila', caceres: 'Cáceres', san_sebastian: 'San Sebastián', mulhacen: 'Mulhacén', penalara: 'Peñalara', big_ben: 'Big Ben', mont_blanc: 'Mont Blanc', montblanc: 'Mont Blanc', torre_eiffel: 'Torre Eiffel', led: 'LED' };
export const rotulo = (t) => { const s = (TILDES[t] ?? t).replace(/_/g, ' '); return s[0].toUpperCase() + s.slice(1); };
const grafico = {
  id: 'grafico',
  help: 'Datos `rotulo=valor` separados por comas (2 a 7; `_` es un espacio; las tildes más corrientes se ponen solas). `grafico:barras:gatos=5,perros=8,peces=3` (valores hasta 100; la escala se elige sola), `grafico:lineas:lunes=4,martes=7`, `grafico:pictograma:ana=3,leo=5` (hasta 10; una estrella vale 1; con `grafico:pictograma-2:…` vale 2 y admite medias), `grafico:sectores:sol=50,lluvia=25,nubes=25` (deben sumar 100 y salen SIN número; con `sectores-num`, con su tanto por ciento). Los rótulos pueden ser letras (`a=5,b=3`) o números (`1900=19`).',
  list: () => ['barras:gatos=5,perros=8,peces=3', 'barras:a=2,b=6,c=4,d=9', 'barras:lunes=15,martes=20,jueves=35', 'barras:manzana=40,pera=25,platano=60,uva=10', 'lineas:enero=4,febrero=7,marzo=12,abril=15', 'pictograma:ana=3,leo=5,noa=2', 'pictograma-2:gatos=6,perros=9,peces=4', 'sectores:sol=50,lluvia=25,nubes=25', 'sectores:a=10,b=20,c=30,d=40', 'sectores-num:futbol=60,tenis=30,golf=10'],
  names: (p) => ({ barras: 'Gráfico de barras', lineas: 'Gráfico de líneas', sectores: 'Gráfico de sectores', pictograma: 'Pictograma' })[p.split(/[:-]/)[0]],
  render(params) {
    const [tipo, t, sobra] = String(params).split(':');
    if (!['barras', 'lineas', 'pictograma', 'pictograma-2', 'sectores', 'sectores-num'].includes(tipo) || !t || sobra !== undefined) fallo('grafico', params, 'tipos: barras, lineas, pictograma, pictograma-2, sectores, sectores-num');
    const datos = t.split(',').map((x) => { const m = /^([a-z0-9][a-z0-9_]{0,12})=(\d{1,3})$/.exec(x); if (!m) fallo('grafico', params, `no entiendo «${x}» (es rotulo=valor, hasta 13 letras o cifras)`); return [rotulo(m[1]), Number(m[2])]; });
    const K = datos.length; if (K < 2 || K > 7 || new Set(datos.map((d) => d[0])).size !== K) fallo('grafico', params, 'de 2 a 7 datos con rótulos distintos');
    const max = Math.max(...datos.map((d) => d[1])); if (!max) fallo('grafico', params, 'todo es cero');
    const s = [];
    if (tipo.startsWith('sectores')) {
      if (datos.reduce((q, d) => q + d[1], 0) !== 100 || datos.some((d) => !d[1])) fallo('grafico', params, 'los sectores tienen que sumar 100');
      let a = 0; const R = 170; const wl = Math.max(...datos.map((d) => anchoTexto(d[0], 34)));
      datos.forEach(([, v], i) => { s.push(sector(180, 180, R, a, a + v * 3.6, pinta(VIVOS[i], 6))); if (tipo === 'sectores-num') { const m = (a + v * 1.8) * RAD; s.push(texto(`${v}%`, 180 + Math.sin(m) * R * 0.64, 180 - Math.cos(m) * R * 0.64, v < 10 ? 24 : 32, { borde: '#fff', anchoBorde: 4 })); } a += v * 3.6; });
      datos.forEach(([r], i) => { const y = 180 + (i - (K - 1) / 2) * 50; s.push(rect(384, y - 17, 34, 34, pinta(VIVOS[i], 5), 8), texto(r, 430, y, 34, { ancla: 'i' })); });
      return svg(440 + wl, 360, s);
    }
    if (tipo.startsWith('pictograma')) {
      const vale = tipo.endsWith('2') ? 2 : 1; if (max > 10 * vale) fallo('grafico', params, `como mucho, ${10 * vale}`);
      const wl = Math.max(...datos.map((d) => anchoTexto(d[0], 34))) + 24; const T = 50; const est = (x, y, medio) => mover([medio ? '' : forma('estrella', 42, pinta(C.amarillo, 4)), medio ? P('M0-22L-5-8L-20.9-6.8L-8.8 3L-13 18L0 10Z', pinta(C.amarillo, 4)) : ''], x, y);
      const col = Math.ceil(max / vale); const W = wl + col * T + 24;
      datos.forEach(([r, v], i) => { const y = 34 + i * 62; s.push(rect(5, y - 29, W - 10, 58, { fill: i % 2 ? '#fff' : '#EEF2FF' }, 10), texto(r, wl - 8, y, 34, { ancla: 'd' })); for (let j = 0; j < v / vale; j++) s.push(est(wl + 26 + j * T, y, j + 1 > v / vale)); });
      const H = K * 62 + 10; s.push(linea(wl + 1, 8, wl + 1, H - 4, 5));
      if (vale === 2) s.push(est(W / 2 - 34, H + 26), texto('= 2', W / 2 + 22, H + 26, 34));
      return svg(W, H + (vale === 2 ? 56 : 0), s);
    }
    if (max > 100) fallo('grafico', params, 'valores hasta 100');
    // Escala con rayas en todos los valores que se puedan leer: el paso más pequeño que quepa.
    const paso = [1, 2, 5, 10, 20].find((p) => max / p <= 10); const top = Math.ceil(max / paso) * paso; const H = 300; const x0 = 70;
    const largo = Math.max(...datos.map((d) => anchoTexto(d[0], 30))); // con nombres largos se ensancha para que la letra no baje de 22
    const T = Math.max(84, 480 / K, (largo * 22) / 30 / 0.94); const cuerpo = Math.min(30, (30 * T * 0.94) / largo);
    const W = K * T; const Y = (v) => 24 + H - (v / top) * H; const X = (i) => x0 + (i + 0.5) * T;
    for (let v = 0; v <= top; v += paso) s.push(linea(x0, Y(v), x0 + W, Y(v), 3, v ? '#C9CEE6' : C.tinta), texto(String(v), x0 - 14, Y(v), 28, { ancla: 'd' }));
    if (tipo === 'barras') datos.forEach(([, v], i) => s.push(v ? rect(X(i) - T * 0.32, Y(v), T * 0.64, Y(0) - Y(v), pinta(VIVOS[i], 6)) : ''));
    else { s.push(P(`M${datos.map(([, v], i) => `${n(X(i))} ${n(Y(v))}`).join('L')}`, pinta('none', 9, C.azul)), datos.map(([, v], i) => circ(X(i), Y(v), 12, pinta(C.amarillo, 6)))); }
    s.push(P(`M${x0} 14V${Y(0)}H${x0 + W}`, pinta('none', 7)), datos.map(([r], i) => texto(r, X(i), Y(0) + 32, cuerpo)));
    return svg(x0 + W + 12, H + 78, s);
  },
};

const GIROS = { arriba: 0, derecha: 90, abajo: 180, izquierda: 270 };
const serie = {
  id: 'serie',
  help: `Una fila de 3 a 8 casillas separadas por comas; \`_\` es el hueco con interrogación (uno solo). Casillas: \`<figura>-<color>\` con una de estas figuras: ${lista(FORMAS)}, y uno de estos colores: ${lista(COLORES)}; añade \`-p\` para hacerla pequeña (\`circulo-rojo-p\`). También flechas (\`arriba\`, \`derecha\`, \`abajo\`, \`izquierda\`), números hasta 9999 y letras sueltas. Ejemplo: \`serie:circulo-rojo,cuadrado-azul,circulo-rojo,_\`. Una sola casilla (\`serie:circulo-rojo\`) sirve como opción de respuesta.`,
  list: () => ['circulo-rojo,cuadrado-azul,circulo-rojo,cuadrado-azul,_', 'estrella-amarillo,estrella-amarillo,corazon-rosa,estrella-amarillo,estrella-amarillo,_', 'circulo-verde-p,circulo-verde,circulo-verde-p,_', 'arriba,derecha,abajo,_', '2,4,6,_,10', '5,10,20,40,_', 'a,b,a,b,_', 'triangulo-rojo,cuadrado-verde,pentagono-azul,_', 'circulo-rojo', 'cuadrado-azul', 'corazon-rosa', 'estrella-amarillo', 'circulo-verde', 'circulo-verde-p', 'izquierda', 'arriba', 'derecha', 'abajo'],
  names: (p) => (p.includes(',') ? 'Serie con un hueco' : undefined),
  render(params) {
    const c = String(params).split(','); if (c.length > 8 || c.length === 2 || c.filter((x) => x === '_').length > (c.length > 1 ? 1 : 0)) fallo('serie', params, 'de 3 a 8 casillas con un hueco como mucho, o una sola casilla');
    const T = 110; const W = c.length;
    const una = (x) => {
      if (x === '_') return [rect(-46, -46, 92, 92, { ...pinta('#FFE4EE', 6, C.senal), strokeDasharray: '12 13' }, 18), texto('?', 0, 0, 66, { color: C.senal })];
      if (Object.hasOwn(GIROS, x)) return mover(poli([[-14, 44], [-14, 0], [-38, 0], [0, -46], [38, 0], [14, 0], [14, 44]], pinta(C.naranja, W === 1 ? 3 : 6)), 0, 0, 1, GIROS[x]);
      if (/^(\d{1,4}|[a-z])$/.test(x)) return texto(x.toUpperCase(), 0, 0, x.length > 3 ? 46 : x.length > 2 ? 56 : 68);
      const m = /^([a-z-]+?)-([a-z]+)(-p)?$/.exec(x); if (!m || !Object.hasOwn(FORMAS, m[1]) || !Object.hasOwn(COLORES, m[2])) fallo('serie', params, `no entiendo la casilla «${x}»`);
      return forma(m[1], m[3] ? 44 : 84, pinta(COLORES[m[2]], W === 1 ? 3 : 6));
    };
    if (W === 1) return svg(120, 120, mover(una(c[0]), 60, 60));
    return svg(W * T + 14, T + 14, [rect(4, 4, W * T + 6, T + 6, pinta('#F5F7FF', 4, C.gris), 22), c.map((x, i) => mover(una(x), 7 + (i + 0.5) * T, 7 + T / 2))]);
  },
};
export const familias = [grafico, serie];
