// Las reglas del juego de origen, tal cual (royale/reglas.json): quién puede leer y escribir cada cosa del árbol, y qué forma tiene que tener.
// Este es un lector de su lenguaje, el de las reglas de Firebase. Sin eval: cada expresión pasa a ser una función.
import { en, esNodo, partes } from '../../../shared/royale/arbol.js';

/** Una expresión que no se puede calcular (un tipo que no toca, una variable que no está) es un «no», no un error del servidor. */
class NoSePuede extends Error {}
const falla = () => { throw new NoSePuede('regla'); };

/** Lo que las reglas llaman `data`, `newData` y `root`: un sitio del árbol, que se mira solo si se pregunta por él. */
class Foto {
  #valor;
  constructor(raiz, camino) { this.raiz = raiz; this.camino = camino; }
  get valor() { return (this.#valor === undefined ? (this.#valor = en(this.raiz, this.camino)) : this.#valor); }
}

const DE_FOTO = {
  val: (foto) => foto.valor,
  exists: (foto) => foto.valor !== null,
  child: (foto, ruta) => (typeof ruta === 'string' ? new Foto(foto.raiz, [...foto.camino, ...partes(ruta)]) : falla()),
  parent: (foto) => (foto.camino.length ? new Foto(foto.raiz, foto.camino.slice(0, -1)) : falla()),
  hasChild: (foto, ruta) => en(foto.valor, partes(ruta)) !== null,
  hasChildren: (foto, lista) => (lista ? lista.every((ruta) => en(foto.valor, partes(ruta)) !== null) : esNodo(foto.valor)),
  isString: (foto) => typeof foto.valor === 'string',
  isNumber: (foto) => typeof foto.valor === 'number',
  isBoolean: (foto) => typeof foto.valor === 'boolean',
};
const DE_TEXTO = {
  matches: (texto, regex) => regex.test(texto),
  contains: (texto, otro) => texto.includes(otro),
  beginsWith: (texto, otro) => texto.startsWith(otro),
  endsWith: (texto, otro) => texto.endsWith(otro),
  replace: (texto, de, a) => texto.split(de).join(a),
  toLowerCase: (texto) => texto.toLowerCase(),
  toUpperCase: (texto) => texto.toUpperCase(),
};
const VARIABLES = new Set(['auth', 'root', 'data', 'newData', 'now']);

// ───────── las operaciones: reciben dos funciones y devuelven otra ─────────

const logico = (valor) => (typeof valor === 'boolean' ? valor : falla());
const suelto = (valor) => (valor instanceof Foto || valor === null || valor === undefined ? falla() : valor);
const iguales = (a, b) => (a ?? null) === (b ?? null) && !esNodo(a);
const cuentas = (hace) => (a, b) => (c) => {
  const x = a(c), y = b(c);
  return typeof x === 'number' && typeof y === 'number' ? hace(x, y) : falla();
};
const compara = (hace) => (a, b) => (c) => {
  const x = suelto(a(c)), y = suelto(b(c));
  return typeof x === typeof y && typeof x !== 'boolean' ? hace(x, y) : falla();
};
const suma = (a, b) => (c) => {
  const x = suelto(a(c)), y = suelto(b(c));
  return typeof x === 'boolean' || typeof y === 'boolean' ? falla() : x + y;
};
const esIgual = (a, b) => (c) => iguales(a(c), b(c)), noEsIgual = (a, b) => (c) => !iguales(a(c), b(c));
/** De la que menos aprieta a la que más. */
const OPERACIONES = [
  { '||': (a, b) => (c) => logico(a(c)) || logico(b(c)) },
  { '&&': (a, b) => (c) => logico(a(c)) && logico(b(c)) },
  { '===': esIgual, '==': esIgual, '!==': noEsIgual, '!=': noEsIgual },
  { '<': compara((x, y) => x < y), '>': compara((x, y) => x > y), '<=': compara((x, y) => x <= y), '>=': compara((x, y) => x >= y) },
  { '+': suma, '-': cuentas((x, y) => x - y) },
  { '*': cuentas((x, y) => x * y), '/': cuentas((x, y) => x / y), '%': cuentas((x, y) => x % y) },
];

// ───────── del texto a las piezas ─────────

const PIEZA = /\s*(?:(\d+(?:\.\d+)?)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|([A-Za-z_$][\w$]*)|(===|!==|==|!=|<=|>=|&&|\|\||[-+*/%<>!?:()[\].,]))/y;
const REGEX = /\/((?:[^/\\\n]|\\.)+)\/(i?)/y;

/** Va dando las piezas de una expresión. `pieza` es la de ahora; una barra es una división o el principio de una expresión regular según dónde esté. */
function lector(texto) {
  let donde = 0;
  const yo = {
    pieza: null,
    sigue({ valeRegex = false } = {}) {
      while (/\s/.test(texto[donde])) donde++;
      if (donde >= texto.length) return (yo.pieza = { tipo: 'fin' });
      if (valeRegex && texto[donde] === '/') {
        REGEX.lastIndex = donde;
        const regex = REGEX.exec(texto);
        if (!regex) throw new Error('una expresión regular que no se entiende');
        donde = REGEX.lastIndex;
        return (yo.pieza = { tipo: 'valor', valor: new RegExp(regex[1], regex[2]) });
      }
      PIEZA.lastIndex = donde;
      const sale = PIEZA.exec(texto);
      if (!sale) throw new Error(`no se entiende «${texto.slice(donde, donde + 20)}»`);
      donde = PIEZA.lastIndex;
      const [, numero, cadena, nombre, signo] = sale;
      if (numero) yo.pieza = { tipo: 'valor', valor: Number(numero) };
      else if (cadena) yo.pieza = { tipo: 'valor', valor: cadena.slice(1, -1).replace(/\\(.)/g, '$1') };
      else if (nombre) yo.pieza = { tipo: 'nombre', valor: nombre };
      else yo.pieza = { tipo: 'signo', valor: signo };
      return yo.pieza;
    },
    es: (signo) => yo.pieza.tipo === 'signo' && yo.pieza.valor === signo,
    come(signo, opciones) {
      if (!yo.es(signo)) throw new Error(`se esperaba ${signo}`);
      yo.sigue(opciones);
    },
  };
  return yo;
}

const TRAS_SIGNO = { valeRegex: true };

/** El texto de una regla → función ({ auth, root, data, newData, now, vars }) → sí o no. */
export function compila(texto) {
  const lee = lector(texto);

  function expresion() {
    const condicion = binaria(0);
    if (!lee.es('?')) return condicion;
    lee.sigue(TRAS_SIGNO);
    const si = expresion();
    lee.come(':', TRAS_SIGNO);
    const no = expresion();
    return (c) => (logico(condicion(c)) ? si(c) : no(c));
  }
  function binaria(nivel) {
    if (nivel === OPERACIONES.length) return unaria();
    let hecha = binaria(nivel + 1);
    while (lee.pieza.tipo === 'signo' && Object.hasOwn(OPERACIONES[nivel], lee.pieza.valor)) {
      const operacion = OPERACIONES[nivel][lee.pieza.valor];
      lee.sigue(TRAS_SIGNO);
      hecha = operacion(hecha, binaria(nivel + 1));
    }
    return hecha;
  }
  function unaria() {
    if (lee.es('!')) { lee.sigue(TRAS_SIGNO); const a = unaria(); return (c) => !logico(a(c)); }
    if (lee.es('-')) { lee.sigue(TRAS_SIGNO); const a = unaria(); return (c) => -a(c); }
    return conSufijos(simple());
  }
  function lista(cierra) {
    const todas = [];
    while (!lee.es(cierra)) {
      todas.push(expresion());
      if (lee.es(',')) lee.sigue(TRAS_SIGNO);
    }
    lee.sigue();
    return todas;
  }
  function conSufijos(a) {
    if (lee.es('.')) {
      const { tipo, valor: nombre } = lee.sigue();
      if (tipo !== 'nombre') throw new Error('se esperaba un nombre');
      lee.sigue();
      if (!lee.es('(')) return conSufijos(propiedad(a, nombre));
      lee.sigue(TRAS_SIGNO);
      return conSufijos(llamada(a, nombre, lista(')')));
    }
    if (lee.es('[')) {
      lee.sigue(TRAS_SIGNO);
      const clave = expresion();
      lee.come(']');
      return conSufijos((c) => { const de = a(c); return esNodo(de) ? de[clave(c)] ?? null : falla(); });
    }
    return a;
  }
  function simple() {
    const { tipo, valor } = lee.pieza;
    if (tipo === 'valor') { lee.sigue(); return () => valor; }
    if (lee.es('(')) { lee.sigue(TRAS_SIGNO); const dentro = expresion(); lee.come(')'); return dentro; }
    if (lee.es('[')) { lee.sigue(TRAS_SIGNO); const todas = lista(']'); return (c) => todas.map((una) => una(c)); }
    if (tipo !== 'nombre') throw new Error(`no se esperaba ${valor ?? 'el final'}`);
    lee.sigue();
    if (valor === 'true' || valor === 'false') return () => valor === 'true';
    if (valor === 'null') return () => null;
    if (valor[0] === '$') return (c) => (Object.hasOwn(c.vars, valor) ? c.vars[valor] : falla());
    if (!VARIABLES.has(valor)) throw new Error(`no se conoce ${valor}`);
    return (c) => c[valor];
  }

  lee.sigue(TRAS_SIGNO);
  const regla = expresion();
  if (lee.pieza.tipo !== 'fin') throw new Error(`sobra ${lee.pieza.valor}`);
  return (c) => {
    try {
      return regla(c) === true;
    } catch (error) {
      if (error instanceof NoSePuede) return false;
      throw error;
    }
  };
}

const llamada = (a, nombre, argumentos) => (c) => {
  const de = a(c), metodos = de instanceof Foto ? DE_FOTO : typeof de === 'string' ? DE_TEXTO : null;
  return metodos && Object.hasOwn(metodos, nombre) ? metodos[nombre](de, ...argumentos.map((x) => x(c))) : falla();
};
const propiedad = (a, nombre) => (c) => {
  const de = a(c);
  if (typeof de === 'string' && nombre === 'length') return de.length;
  if (de === null) return null;
  if (typeof de !== 'object' || de instanceof Foto) return falla();
  return Object.hasOwn(de, nombre) ? de[nombre] : null;
};

/**
 * @param {object} json { rules: { … } }, ya abierto
 * @returns {{ puedeLeer(auth, datos, camino, ahora): boolean, puedeEscribir(auth, antes, despues, camino, ahora): string|null }}
 *          puedeEscribir devuelve null si se puede, o el motivo
 */
export function creaReglas(json) {
  const hechas = new Map();      // muchas son la misma frase
  const expresion = (texto) => {
    if (typeof texto === 'boolean') return () => texto;
    if (!hechas.has(texto)) hechas.set(texto, compila(texto));
    return hechas.get(texto);
  };
  function nodo(reglas) {
    const n = { lee: null, escribe: null, vale: null, hijos: new Map(), comodin: null };
    for (const [clave, valor] of Object.entries(reglas)) {
      if (clave === '.read') n.lee = expresion(valor);
      else if (clave === '.write') n.escribe = expresion(valor);
      else if (clave === '.validate') n.vale = expresion(valor);
      else if (clave[0] === '$') n.comodin = { nombre: clave, nodo: nodo(valor) };
      else if (clave[0] !== '.') n.hijos.set(clave, nodo(valor));
    }
    return n;
  }
  const raiz = nodo(json.rules);

  /** La regla del hijo y las variables ($uid…) que se saben al llegar a él. */
  function baja(n, clave, vars) {
    const hijo = n?.hijos.get(clave);
    if (hijo) return [hijo, vars];
    return n?.comodin ? [n.comodin.nodo, { ...vars, [n.comodin.nombre]: clave }] : [null, vars];
  }
  const contexto = (auth, antes, despues, now, camino, vars) => ({ auth, now, vars, root: new Foto(antes, []), data: new Foto(antes, camino), newData: new Foto(despues, camino) });

  function puedeLeer(auth, datos, camino, ahora) {
    let n = raiz, vars = {};
    for (let i = 0; n; i++) {
      if (n.lee?.(contexto(auth, datos, datos, ahora, camino.slice(0, i), vars))) return true;
      if (i === camino.length) return false;
      [n, vars] = baja(n, camino[i], vars);
    }
    return false;
  }

  /** ¿Tiene la forma que toca lo que queda desde ahí hacia abajo? Devuelve el camino de lo primero que no. */
  function malFormado(n, vars, auth, antes, despues, ahora, camino) {
    const valor = en(despues, camino);
    if (valor === null || !n) return null;
    if (n.vale && !n.vale(contexto(auth, antes, despues, ahora, camino, vars))) return camino;
    if (!esNodo(valor)) return null;
    for (const clave in valor) {
      const [hijo, suyas] = baja(n, clave, vars), mal = hijo && malFormado(hijo, suyas, auth, antes, despues, ahora, [...camino, clave]);
      if (mal) return mal;
    }
    return null;
  }

  function puedeEscribir(auth, antes, despues, camino, ahora) {
    let n = raiz, vars = {}, permiso = false;
    for (let i = 0; ; i++) {
      const aqui = camino.slice(0, i);
      if (!permiso && n?.escribe?.(contexto(auth, antes, despues, ahora, aqui, vars))) permiso = true;
      if (i === camino.length) break;
      // Lo de encima también tiene que seguir bien formado, aunque lo que se haga sea borrar.
      if (n?.vale && en(despues, aqui) !== null && !n.vale(contexto(auth, antes, despues, ahora, aqui, vars))) return `forma /${aqui.join('/')}`;
      if (n) [n, vars] = baja(n, camino[i], vars);
    }
    if (!permiso) return 'permiso';
    const mal = malFormado(n, vars, auth, antes, despues, ahora, camino);
    return mal ? `forma /${mal.join('/')}` : null;
  }
  return { puedeLeer, puedeEscribir, expresiones: hechas.size };
}
