// Clásicos · DIBUJA Y ADIVINA: la tinta. Cómo se escribe un dibujo para que pese poco, viaje a trozos y salga igual en todas partes (docs/DIBUJA.md).
//
// Funciones PURAS: ni relojes, ni pantalla, ni quién es cada cual. Las usan quien dibuja, quien mira y el servidor.
//
// LA LÁMINA mide siempre 800 × 600 (SHEET), sea un móvil o la pizarra digital: cada aparato la agranda o la encoge. El lápiz puede salirse EDGE por
// cada lado (ahí no se ve): así un trazo sale del papel y vuelve a entrar sin dejar una raya en el borde.
//
// EL REGISTRO (`log`) es un texto que solo crece: todo lo que ha hecho quien dibuja, en orden. Un lote es un trozo de ese texto, sin partir nunca una
// orden ni un punto. Dibujo = registro: quien llega tarde lo lee entero, y a quien le falta algo se le da desde la letra en la que se quedó.
//
//   ~ c g xx yy    apoya el lápiz: color (o ERASER, la goma), grosor y dónde        .   lo levanta
//   dx dy          un punto más: lo que se mueve, de −31 a 31, una letra por eje
//   A xx yy        un punto que cae más lejos
//   * c xx yy      rellena desde ahí            = c   el papel, de ese color
//   <              deshace lo último (o el trazo a medias)      !   empezar de cero; también se deshace
//
//   check(pen, d)                 ¿vale este lote detrás de lo que ya hay? → { pen } o { error }. No cambia nada ni lanza, venga lo que venga
//   newDrawing() · add(…)         el dibujo ya leído: una lista de órdenes (`ops`) que se puede pintar
//   drawingFrom(log)              lo mismo, de un registro entero
//   createWriter()                quien dibuja: convierte lo que hace la mano en letras
//   startOf · paperOf · isBlank   desde qué orden se ve, el color del papel, y si no hay nada pintado
//   tidy(ops)                     el registro limpio: solo lo que se ve
//   cut(log, from, max)           por dónde se puede partir un registro
//   WIRE · sheetId                los mensajes de la red y el nombre de una lámina (../../../public/js/views/dibuja/red.js y ./laminas.js)

export const SHEET = Object.freeze({ w: 800, h: 600 });
export const EDGE = 100;

/** Los colores, por su número. NUNCA se cambian de sitio ni se quitan: los dibujos llevan el número. Los nuevos, al final. */
export const COLORS = Object.freeze([
  { id: 'negro', name: 'Negro', hex: '#241F33' },
  { id: 'gris', name: 'Gris', hex: '#8E94A8' },
  { id: 'marron', name: 'Marrón', hex: '#8A5228' },
  { id: 'rojo', name: 'Rojo', hex: '#E3263B' },
  { id: 'naranja', name: 'Naranja', hex: '#FF8A1E' },
  { id: 'amarillo', name: 'Amarillo', hex: '#FFD21A' },
  { id: 'verde', name: 'Verde', hex: '#27A648' },
  { id: 'celeste', name: 'Azul claro', hex: '#5CC5F5' },
  { id: 'azul', name: 'Azul', hex: '#2557D6' },
  { id: 'morado', name: 'Morado', hex: '#7C3FCB' },
  { id: 'rosa', name: 'Rosa', hex: '#FF7FB6' },
  { id: 'blanco', name: 'Blanco', hex: '#FFFFFF' },
].map(Object.freeze));
/** El papel si nadie lo ha cambiado: un blanco cálido, para que el blanco de pintar se note un poco. */
export const PAPER = '#FFFDF4';
/** La goma va donde el color. */
export const ERASER = 63;
/** Grosores, en medidas de la lámina: los del lápiz y los de la goma. Van por su número, como los colores. */
export const SIZES = Object.freeze([8, 18, 42]);
export const RUBBERS = Object.freeze([26, 54, 100]);
export const widthOf = (op) => (op.c === ERASER ? RUBBERS : SIZES)[op.g];

/** Topes. Una mano de verdad no se acerca a ninguno: un dibujo normal son de 400 a 1 200 letras, y un minuto garabateando sin parar, unas 7 500. */
export const LIMITS = Object.freeze({
  batch: 6000,            // letras de un lote
  stroke: 3000,           // puntos de un trazo: quien dibuja lo parte y no se nota
  log: 48_000,            // letras de un dibujo, contando lo deshecho
  orders: 1200,           // trazos, rellenos, deshacer…
  fills: 60,              // cada relleno le da trabajo a cada aparato que mira
  undos: 300,             // … y cada deshacer, también
  second: 800,            // letras por segundo que admite el servidor (la mano más rápida, unas 250)
  burst: 12_000,          // … y las que puede traer de golpe quien vuelve de un corte
  room: 600_000,          // letras que guarda el servidor de todos los dibujos de una partida
});

/**
 * Los mensajes de la tinta. Van aparte de los de la mesa (C2S y S2C, en ../online.js): no llevan `rid`, no cambian `seq` y no se contestan con la mesa.
 *   put   del que dibuja al servidor, { sheet, v?, at, d }; y del servidor a quien mira, lo mismo. `at`: la letra del registro en la que empieza `d`
 *   got   del servidor a quien dibuja: { sheet, v?, at } lo tengo hasta ahí · con `no`, por qué no (laminas.js)
 *   get   me falta desde `have`: { sheet, v?, have? }. Se contesta con un `put`, o con { sheet, none: true } si esa lámina no la puede ver
 */
export const WIRE = Object.freeze({ put: 'tb_ink', got: 'tb_inked', get: 'tb_ink_get' });
/** El nombre de una lámina: el número del dibujo y el asiento de quien dibuja. En «¡Todos a la vez!» hay varias con el mismo número. */
export const sheetId = (n, seat) => `${n}.${seat}`;

/* ═════════ letras ═════════ */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';      // ninguna hay que escaparla en un JSON
const VALUE = new Int8Array(128).fill(-1);
for (let i = 0; i < 64; i += 1) VALUE[LETTERS.charCodeAt(i)] = i;
/** El valor de una letra; −1 si no es ninguna de las 64 (o si ya no hay más). */
const value = (d, i) => { const code = d.charCodeAt(i); return code < 128 ? VALUE[code] : -1; };
/** Dos letras: de 0 a 4095. −1 si alguna no vale. */
const pair = (d, i) => { const a = value(d, i), b = value(d, i + 1); return a < 0 || b < 0 ? -1 : a * 64 + b; };
const two = (n) => LETTERS[n >> 6] + LETTERS[n & 63];
const place = (x, y) => two(x + EDGE) + two(y + EDGE);

const inside = (x, y) => x >= -EDGE && x <= SHEET.w + EDGE && y >= -EDGE && y <= SHEET.h + EDGE;
const onSheet = (x, y) => x >= 0 && x < SHEET.w && y >= 0 && y < SHEET.h;
const isColor = (c) => c >= 0 && c < COLORS.length;

/* ═════════ leer ═════════ */

/** Por dónde va el lápiz y lo que lleva gastado. Cabe en un JSON: el servidor guarda esto y el registro, y nada más. */
export const newPen = () => ({ length: 0, open: false, x: 0, y: 0, points: 0, depth: 0, orders: 0, fills: 0, undos: 0 });

/**
 * Recorre un lote detrás de `pen`. `see`, si se pasa, va recibiendo cada orden: begin(c, g, x, y) · point(x, y) · lift() · fill(c, x, y) · paper(c) · undo() · clear()
 * @returns {{ pen: object } | { error: 'batch'|'letter'|'order'|'range'|'stroke'|'full', upTo: number }}  upTo: hasta dónde sí valía
 */
function walk(pen, d, see) {
  let { length, open, x, y, points, depth, orders, fills, undos } = pen, from = 0;
  const bad = (error) => ({ error, upTo: from });
  if (typeof d !== 'string' || !d || d.length > LIMITS.batch) return bad('batch');
  if ((length += d.length) > LIMITS.log) return bad('full');
  for (let i = 0; i < d.length;) {
    const v = value(d, i);
    from = i;
    if (v >= 0) {
      if (!open) return bad('order');
      if (v) {
        const w = value(d, i + 1);
        if (w <= 0) return bad('letter');
        x += v - 32; y += w - 32; i += 2;
      } else {
        const px = pair(d, i + 1), py = pair(d, i + 3);
        if (px < 0 || py < 0) return bad('letter');
        x = px - EDGE; y = py - EDGE; i += 5;
      }
      if (!inside(x, y)) return bad('range');
      if ((points += 1) > LIMITS.stroke) return bad('stroke');
      see?.point(x, y);
      continue;
    }
    const sign = d[i]; i += 1;
    if (sign === '.') {
      if (!open) return bad('order');
      open = false; see?.lift();
      continue;
    }
    if (open && sign !== '<') return bad('order');
    if ((orders += 1) > LIMITS.orders) return bad('full');
    if (sign === '~') {
      const c = value(d, i), g = value(d, i + 1), px = pair(d, i + 2), py = pair(d, i + 4);
      if (!isColor(c) && c !== ERASER || g < 0 || g >= SIZES.length || px < 0 || py < 0) return bad('letter');
      x = px - EDGE; y = py - EDGE; i += 6;
      if (!inside(x, y)) return bad('range');
      open = true; points = 1; depth += 1; see?.begin(c, g, x, y);
    } else if (sign === '*') {
      const c = value(d, i), px = pair(d, i + 1), py = pair(d, i + 3);
      if (!isColor(c) || px < 0 || py < 0) return bad('letter');
      i += 5;
      if (!onSheet(px - EDGE, py - EDGE)) return bad('range');
      if ((fills += 1) > LIMITS.fills) return bad('full');
      depth += 1; see?.fill(c, px - EDGE, py - EDGE);
    } else if (sign === '=') {
      const c = value(d, i);
      if (!isColor(c)) return bad('letter');
      i += 1; depth += 1; see?.paper(c);
    } else if (sign === '<') {
      if (!depth) return bad('order');
      if ((undos += 1) > LIMITS.undos) return bad('full');
      open = false; depth -= 1; see?.undo();
    } else if (sign === '!') { depth += 1; see?.clear(); } else return bad('letter');
  }
  return { pen: { length, open, x, y, points: open ? points : 0, depth, orders, fills, undos } };
}
/** ¿Vale este lote detrás de lo que ya hay? O entero o nada. */
export const check = (pen, d) => walk(pen, d, null);

/* ═════════ el dibujo ya leído ═════════ */

/**
 * `ops`, en orden:
 *   { k: 'stroke', c, g, pts: [x, y, x, y…], done } · { k: 'fill', c, x, y } · { k: 'paper', c } · { k: 'clear' }
 * Quien las pinta les puede colgar lo que ya ha calculado (la forma de un relleno): una orden no cambia nunca, salvo el trazo que sigue abierto.
 */
export const newDrawing = () => ({ log: '', pen: newPen(), ops: [] });

/**
 * Añade un lote al dibujo (lo cambia). `kept`: cuántas de las órdenes que había siguen ahí. Si ya había más pintadas, toca rehacerlo.
 * @returns {{ kept: number } | { error: string, upTo: number }}  con error, el dibujo se queda como estaba
 */
export function add(drawing, d) {
  const { ops, pen } = drawing, ok = check(pen, d);
  if (ok.error) return ok;
  let kept = ops.length, op = pen.open ? ops[ops.length - 1] : null;
  walk(pen, d, {
    begin(c, g, x, y) { op = { k: 'stroke', c, g, pts: [x, y], done: false }; ops.push(op); },
    point(x, y) { op.pts.push(x, y); },
    lift() { op.done = true; },
    fill(c, x, y) { ops.push({ k: 'fill', c, x, y }); },
    paper(c) { ops.push({ k: 'paper', c }); },
    undo() { ops.pop(); kept = Math.min(kept, ops.length); },
    clear() { ops.push({ k: 'clear' }); },
  });
  drawing.log += d; drawing.pen = ok.pen;
  return { kept };
}
/** El dibujo entero desde su registro. Con un registro malo, lo que se pudo leer hasta ahí: nunca lanza. */
export function drawingFrom(log) {
  const drawing = newDrawing();
  for (let i = 0; i < log.length;) {
    const part = log.slice(i, cut(log, i)), { error, upTo } = add(drawing, part);
    if (error) { if (upTo) add(drawing, part.slice(0, upTo)); break; }
    i += part.length;
  }
  return drawing;
}

/** Desde qué orden se ve: detrás del último «empezar de cero». */
export function startOf(ops) {
  let i = ops.length;
  while (i > 0 && ops[i - 1].k !== 'clear') i -= 1;
  return i;
}
/** El color del papel que se ve. */
export function paperOf(ops) {
  for (let i = ops.length - 1; i >= 0 && ops[i].k !== 'clear'; i -= 1) if (ops[i].k === 'paper') return COLORS[ops[i].c].hex;
  return PAPER;
}
/** ¿Hay algo pintado? (Un papel de color sin nada encima sigue siendo una lámina vacía.) */
export const isBlank = (ops) => !ops.slice(startOf(ops)).some((op) => op.k === 'stroke' || op.k === 'fill');

/** El registro limpio: solo lo que se ve, sin lo deshecho ni lo borrado. Para la galería, para repetirlo y para guardar uno que se avisa. */
export function tidy(ops) {
  const seen = ops.slice(startOf(ops)), papers = seen.filter((op) => op.k === 'paper'), writer = createWriter(), poured = seen.some((op) => op.k === 'fill');
  let log = papers.length && !poured ? writer.paper(papers[papers.length - 1].c) : '';
  for (const op of seen) {
    if (op.k === 'paper' && poured) log += writer.paper(op.c);      // hasta dónde llega un relleno depende del papel que había entonces
    if (op.k === 'fill') log += writer.fill(op.c, op.x, op.y);
    if (op.k !== 'stroke') continue;
    log += writer.begin(op.c, op.g, op.pts[0], op.pts[1]);
    for (let i = 2; i < op.pts.length; i += 2) log += writer.point(op.pts[i], op.pts[i + 1]);
    log += writer.lift();
  }
  return log;
}

/* ═════════ escribir ═════════ */

const clamp = (n, a, b) => Math.max(a, Math.min(b, Math.round(n) || 0));

/** Quien dibuja. Cada función devuelve las letras que hay que añadir al registro ('' si no hace falta ninguna). Las medidas, de la lámina: se redondean aquí. */
export function createWriter() {
  let x = 0, y = 0, c = 0, g = 0, points = 0;
  const begin = (color, size, px, py) => {
    c = color; g = size; points = 1;
    x = clamp(px, -EDGE, SHEET.w + EDGE); y = clamp(py, -EDGE, SHEET.h + EDGE);
    return `~${LETTERS[c]}${LETTERS[g]}${place(x, y)}`;
  };
  return {
    begin,
    point(px, py) {
      const nx = clamp(px, -EDGE, SHEET.w + EDGE), ny = clamp(py, -EDGE, SHEET.h + EDGE), dx = nx - x, dy = ny - y;
      if (!dx && !dy) return '';
      // un trazo larguísimo se parte donde va: no se nota, y se puede deshacer el último pedazo
      const before = points >= LIMITS.stroke ? `.${begin(c, g, x, y)}` : '';
      x = nx; y = ny; points += 1;
      return before + (Math.abs(dx) < 32 && Math.abs(dy) < 32 ? LETTERS[dx + 32] + LETTERS[dy + 32] : `A${place(x, y)}`);
    },
    lift: () => '.',
    fill: (color, px, py) => `*${LETTERS[color]}${place(clamp(px, 0, SHEET.w - 1), clamp(py, 0, SHEET.h - 1))}`,
    paper: (color) => `=${LETTERS[color]}`,
    undo: () => '<',
    clear: () => '!',
  };
}

/**
 * Hasta dónde se puede cortar un registro para que quepa en `max` letras sin partir una orden ni un punto. `from` tiene que ser un sitio bueno (0 o lo que devolvió esta).
 * Si lo siguiente no vale, devuelve hasta donde sí.
 */
export function cut(log, from, max = LIMITS.batch) {
  let i = from;
  while (i < log.length) {
    const v = value(log, i), size = v > 0 ? 2 : v === 0 ? 5 : log[i] === '~' ? 7 : log[i] === '*' ? 6 : log[i] === '=' ? 2 : 1;
    if (i + size > log.length || i + size - from > max) break;
    i += size;
  }
  return i;
}
