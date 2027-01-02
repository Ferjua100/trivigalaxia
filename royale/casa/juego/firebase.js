// Sustituye a src/vendor/firebase.js: el cliente del servidor en línea, con los mismos nombres y la misma forma, hablando con MultiGalaxia (docs/ROYALE-EN-LINEA.md §4).
// El juego no nota la diferencia: escribe y lo ve al momento en su pantalla, el servidor lo confirma o lo niega, y si se corta la red se repite lo que no se confirmó.
//
// Aquí no hay cuentas ni contraseñas: quién es cada uno lo dice la cookie de la web. «Entrar como anónimo» es entrar en la clase.
import { claves, consulta, en, esNodo, fuera, igual, normal, partes, pon } from '../../../shared/royale/arbol.js';
import { MAX_TROZOS, POR_MENSAJE, RITMO_MS, TROZO } from '../../../shared/royale/linea.js';

/** Lo pone royale/casa/juego/enlinea.js antes de que el juego conecte. */
export const conexion = {
  url: null,                  // 'wss://…/ws?canal=royale'
  clase: null,                // en cuál se entra, si hay varias
  ritmo: RITMO_MS,            // cada cuánto salen los «sigo aquí» de una batalla
  saludo: null,               // lo que ha contestado el servidor: { uid, codigo, clase, apodo, profe }
  /** Dentro, también cada vez que se vuelve tras un corte. */
  alEntrar(saludo) { void saludo; },
  /** El servidor no deja entrar (linea.js, MOTIVOS), o se ha abierto en otro sitio ('otro-sitio'). */
  alNegar(motivo, clases) { void motivo; void clases; },
};

const MAS_GRANDE = TROZO * MAX_TROZOS;
/** Estos se escriben muchas veces por segundo y solo vale el último: se juntan. */
const SEGUIDAS = /\/(ack|sum)\/[^/]+$/;
/** Un cable que deja de pasar datos no avisa: si algo lleva estos segundos sin ninguna respuesta, se cierra y se vuelve a conectar. `pregunta`: cada cuánto se comprueba cuando no se espera nada. */
const CALLADO = { dentro: 6, entrando: 12, pregunta: 10 };
const CERRADA = { otroSitio: 4001, fuera: 4002 };

/** Muchas pantallas enseñan el mensaje tal cual: lo lee un niño. Para saber qué ha sido está `code`. */
const fallo = (codigo) => Object.assign(new Error(codigo === 'permission_denied' ? 'Ahora mismo no se puede.' : codigo.startsWith('royale/') ? 'Se ha cortado la conexión con tu clase.' : 'Algo no ha ido bien.'), { code: codigo === 'permission_denied' ? 'PERMISSION_DENIED' : codigo });
function llama(fn, ...args) {
  try { fn(...args); } catch (error) { console.error('[en línea]', error); }
}

// ───────── los sitios del árbol y lo que hay en ellos ─────────

class Sitio {
  constructor(base, camino, pide = null) { this.base = base; this.camino = camino; this.pide = pide; }
  get key() { return this.camino.at(-1) ?? null; }
  get ruta() { return this.camino.join('/'); }
  get parent() { return this.camino.length ? new Sitio(this.base, this.camino.slice(0, -1)) : null; }
  toString() { return `/${this.ruta}`; }
}

class Foto {
  constructor(sitio, valor) { this.ref = sitio; this.valor = valor ?? null; }
  get key() { return this.ref.key; }
  get size() { return claves(this.valor).length; }
  val() { return fuera(this.valor); }
  toJSON() { return this.val(); }
  exists() { return this.valor !== null; }
  hasChildren() { return esNodo(this.valor); }
  hasChild(ruta) { return en(this.valor, partes(ruta)) !== null; }
  child(ruta) { return new Foto(child(this.ref, ruta), en(this.valor, partes(ruta))); }
  forEach(fn) { return claves(this.valor).some((clave) => fn(this.child(clave)) === true); }
}

// ───────── la conexión ─────────

class Base {
  constructor(app) {
    this.app = app;
    this.ws = null;
    this.quiere = false;            // alguien ha pedido entrar
    this.listo = false;             // dentro: se puede mandar
    this.uid = null;
    this.desfase = 0;               // la hora del servidor menos la de aquí
    this.intentos = 0;
    this.siguiente = 1;
    this.escuchas = new Map();      // ruta → { id, ruta, camino, servidor, oyentes }
    this.pedidas = new Map();       // id → lo que aún no ha contestado el servidor, en orden
    this.cola = [];
    this.entrando = [];
    this.alConectar = new Set();
    this.alPonerEnHora = new Set();
    this.ultimoEnvio = -Infinity;
    this.negada = null;             // el motivo, si el servidor ha dicho que no y no se vuelve a intentar
    this.callado = 0;               // segundos esperando algo sin que llegue nada
    this.quieta = 0;                // segundos sin que llegue nada
    this.pregunta = false;          // se ha mandado un «¿estás ahí?»
  }
  ahora() { return Date.now() + this.desfase; }

  /** Tras un corte se espera lo que toca (cae), por muchas cosas que pida el juego mientras: si no, una batalla insistiría sin parar. */
  abre() {
    if (this.ws || this.reloj || !this.quiere) return;
    const ws = this.ws = new WebSocket(this.url ?? conexion.url);
    this.vigila();
    ws.onmessage = ({ data }) => { if (this.ws === ws) { this.callado = this.quieta = 0; this.pregunta = false; this.recibe(JSON.parse(data)); } };
    ws.onclose = ({ code }) => { if (this.ws === ws) this.cae(code); };
    ws.onerror = () => {};      // siempre viene detrás un cierre
  }
  /** Se cuentan segundos del reloj de la página, no horas: un portátil que se despierta no los ha pasado esperando. */
  vigila() {
    clearInterval(this.guardia);
    this.callado = this.quieta = 0;
    this.pregunta = false;
    this.guardia = setInterval(() => {
      this.quieta++;
      const espera = !this.listo || this.pregunta || [...this.pedidas.values()].some(({ mandada }) => mandada);
      this.callado = espera ? this.callado + 1 : 0;
      if (this.callado > (this.listo ? CALLADO.dentro : CALLADO.entrando)) {
        const { ws } = this;
        this.cae();
        ws.close();
      } else if (this.listo && !espera && this.quieta >= CALLADO.pregunta) {
        this.pregunta = true;
        this.ws.send('{"t":"ping","c":1}');
      }
    }, 1000);
    this.guardia.unref?.();
  }
  recibe(mensaje) {
    if (mensaje.t === 'hello') { this.saludado = Date.now(); this.ws.send(JSON.stringify({ t: 'ry_hola', clase: this.clase ?? conexion.clase ?? undefined })); }
    else if (mensaje.t === 'ry_hola') this.entra(mensaje);
    else if (mensaje.t === 'ry_no') this.niega(mensaje.motivo, mensaje.clases);
    else if (mensaje.t === 'ry') for (const respuesta of mensaje.m) this.contesta(respuesta);
    else if (mensaje.t === 'error' && mensaje.code === 'rate_limited') this.ws.close();      // ese mensaje se ha perdido: se vuelve a entrar y se repite
  }
  entra(saludo) {
    const { now, uid } = saludo;
    conexion.saludo = this.saludo = saludo;
    conexion.alEntrar(saludo);
    this.desfase = now + (Date.now() - this.saludado) / 2 - Date.now();
    this.uid = uid;
    this.intentos = 0;
    this.listo = true;
    // Todo otra vez, en orden: lo que se estaba mirando y lo que no se llegó a confirmar
    this.cola = [...[...this.escuchas.values()].map(({ id, ruta }) => ['l', id, ruta]), ...[...this.pedidas.values()].map(({ orden }) => orden)];
    this.envia();
    for (const { bien } of this.entrando.splice(0)) bien();
    for (const fn of this.alPonerEnHora) fn(this.desfase);
    for (const fn of this.alConectar) fn(true);
  }
  corta() {
    const estaba = this.listo;
    this.listo = false;
    clearInterval(this.guardia);
    clearTimeout(this.espera);
    this.espera = null;
    if (estaba) for (const fn of this.alConectar) fn(false);
  }
  cae(codigo) {
    this.ws = null;
    this.corta();
    if (!this.quiere) return;
    if (codigo === CERRADA.otroSitio) { this.niega('otro-sitio'); return; }
    // Cada vez más despacio, y cada ordenador a su aire: tras una actualización vuelven 19 a la vez
    const tarda = Math.min(this.intentos > 12 ? 15_000 : 4000, 300 * 2 ** this.intentos++);
    this.reloj = setTimeout(() => this.ya(), tarda * (0.7 + Math.random() * 0.6));
  }
  /** Sin esperar más: le toca, o lo ha pedido alguien. */
  ya() {
    clearTimeout(this.reloj);
    this.reloj = null;
    this.abre();
  }
  /** No se vuelve a intentar: lo que esperaba respuesta ya no la va a tener. */
  niega(motivo, clases) {
    const { ws } = this;
    this.quiere = false;
    this.negada = motivo;
    this.ws = null;
    ws?.close();
    this.corta();
    const esperaban = [...this.entrando.splice(0).map(({ mal }) => mal), ...[...this.pedidas.values()].map(({ mal }) => mal)];
    this.pedidas.clear();
    this.cola = [];
    for (const mal of esperaban) mal(fallo(`royale/${motivo}`));
    conexion.alNegar(motivo, clases);
    if (this.app.auth?.currentUser) ponUsuario(this.app.auth, null);
  }
  cierra() {
    this.quiere = false;
    clearTimeout(this.reloj);
    this.reloj = null;
    const { ws } = this;
    this.ws = null;
    ws?.close();
    this.corta();
  }
  dentro() {
    this.quiere = true;
    this.negada = null;
    if (this.listo) return Promise.resolve();
    return new Promise((bien, mal) => { this.entrando.push({ bien, mal }); this.ya(); });
  }

  // ───────── mandar ─────────

  /**
   * @param {any[]} orden lo que se manda (server/realtime/royale-lib/red.js)
   * @param {[string[], any][]} [sets] si es una escritura, lo que cambia: aquí se ve al momento
   */
  pide(orden, { sets = null, seguida = false } = {}) {
    if (this.negada) return Promise.reject(fallo(`royale/${this.negada}`));
    if (JSON.stringify(orden).length > MAS_GRANDE) return Promise.reject(fallo('permission_denied'));
    return new Promise((bien, mal) => {
      const pedida = { orden, sets, seguida, bien, mal, mandada: false };
      if (seguida) this.sustituye(pedida);
      this.pedidas.set(orden[1], pedida);
      this.cola.push(orden);
      if (sets) this.repasa(sets);
      this.abre();
      this.mandaPronto(!seguida);
    });
  }
  /** Hay otra igual sin salir: sale solo esta, y vale para las dos. */
  sustituye(pedida) {
    for (const [id, vieja] of this.pedidas) {
      if (!vieja.seguida || vieja.mandada || vieja.orden[2] !== pedida.orden[2]) continue;
      this.pedidas.delete(id);
      this.cola = this.cola.filter((orden) => orden !== vieja.orden);
      const { bien, mal } = pedida;
      pedida.bien = (valor) => { bien(valor); vieja.bien(valor); };
      pedida.mal = (error) => { mal(error); vieja.mal(error); };
    }
  }
  mandaPronto(ya) {
    if (!this.listo) return;
    const falta = ya ? 0 : this.ultimoEnvio + conexion.ritmo - performance.now();
    if (falta > 0) { this.espera ??= setTimeout(() => this.envia(), falta); return; }
    if (this.pronto) return;
    this.pronto = true;
    queueMicrotask(() => this.envia());
  }
  envia() {
    this.pronto = false;
    clearTimeout(this.espera);
    this.espera = null;
    if (!this.listo || !this.cola.length) return;
    for (const [, id] of this.cola) { const pedida = this.pedidas.get(id); if (pedida) pedida.mandada = true; }
    const { cola } = this;
    this.cola = [];
    this.ultimoEnvio = performance.now();
    for (let i = 0; i < cola.length;) i += this.manda(cola.slice(i, i + POR_MENSAJE));
  }
  /** Las que quepan de estas en un mensaje (tras un corte largo puede haber muchas) → cuántas han salido */
  manda(ordenes) {
    const texto = JSON.stringify(ordenes);
    if (texto.length > MAS_GRANDE && ordenes.length > 1) return this.manda(ordenes.slice(0, Math.ceil(ordenes.length / 2)));
    if (texto.length <= TROZO) { this.ws.send(`{"t":"ry","m":${texto}}`); return ordenes.length; }
    const n = Math.ceil(texto.length / TROZO);
    for (let i = 0; i < n; i++) this.ws.send(JSON.stringify({ t: 'ry_t', i, n, s: texto.slice(i * TROZO, (i + 1) * TROZO) }));
    return ordenes.length;
  }

  // ───────── lo que llega ─────────

  contesta([clase, id, a, b]) {
    if (clase === 'r') {
      const pedida = this.pedidas.get(id);
      if (!pedida) return;
      this.pedidas.delete(id);
      if (pedida.sets) this.repasa(pedida.sets);
      if (a) pedida.mal(Object.assign(fallo(a), { dato: b })); else pedida.bien(b);
      return;
    }
    const escucha = [...this.escuchas.values()].find((una) => una.id === id);
    if (!escucha) return;
    if (clase === 'e') { this.pierde(escucha, a); return; }
    if (clase === 'v') escucha.servidor = normal(a, 0);
    else for (const [ruta, valor] of a) escucha.servidor = pon(escucha.servidor ?? null, partes(ruta), normal(valor, 0));
    this.reparte(escucha);
  }
  pierde(escucha, motivo) {
    this.escuchas.delete(escucha.ruta);
    for (const oyente of [...escucha.oyentes]) {
      oyente.fin = true;
      if (oyente.alPerder) llama(oyente.alPerder, fallo(motivo)); else console.warn(`[en línea] sin permiso: /${escucha.ruta}`);
    }
  }

  /** Lo que dice el servidor, con lo mío que aún no ha confirmado puesto encima. */
  valorDe({ servidor, camino }) {
    let valor = servidor;
    for (const { sets } of this.pedidas.values()) {
      for (const [suyo, nuevo] of sets ?? []) {
        const comun = Math.min(suyo.length, camino.length);
        if (!suyo.slice(0, comun).every((clave, i) => clave === camino[i])) continue;
        if (suyo.length <= camino.length) valor = en(nuevo, camino.slice(comun));
        else if (valor !== undefined) valor = pon(valor, suyo.slice(comun), nuevo);
      }
    }
    return valor;
  }
  repasa(sets) {
    for (const escucha of [...this.escuchas.values()]) {
      const toca = sets.some(([camino]) => camino.slice(0, escucha.camino.length).every((clave, i) => clave === escucha.camino[i]));
      if (toca) this.reparte(escucha);
    }
  }
  reparte(escucha) {
    const valor = this.valorDe(escucha);
    if (valor !== undefined) for (const oyente of [...escucha.oyentes]) this.avisa(oyente, valor);
  }
  avisa(oyente, valor) {
    if (oyente.fin) return;
    const antes = oyente.valor;
    oyente.valor = valor;
    if (!oyente.porHijos) {
      if (antes === undefined || !igual(antes, valor)) llama(oyente.fn, new Foto(oyente.sitio, valor));
      return;
    }
    let previa = null;
    for (const clave of claves(valor)) {
      if (!oyente.fin && en(antes ?? null, [clave]) === null) llama(oyente.fn, new Foto(child(oyente.sitio, clave), valor[clave]), previa);
      previa = clave;
    }
  }

  escucha(sitio, fn, { porHijos = false, alPerder = null } = {}) {
    const { ruta, camino } = sitio, oyente = { sitio, fn, porHijos, alPerder, valor: undefined, fin: false };
    let escucha = this.escuchas.get(ruta);
    if (!escucha) {
      escucha = { id: this.siguiente++, ruta, camino, servidor: undefined, oyentes: new Set() };
      this.escuchas.set(ruta, escucha);
      if (this.listo) { this.cola.push(['l', escucha.id, ruta]); this.mandaPronto(true); }
      this.abre();
    }
    escucha.oyentes.add(oyente);
    queueMicrotask(() => {
      const valor = this.valorDe(escucha);
      if (valor !== undefined && oyente.valor === undefined) this.avisa(oyente, valor);
    });
    return () => {
      if (oyente.fin) return;
      oyente.fin = true;
      escucha.oyentes.delete(oyente);
      if (escucha.oyentes.size || this.escuchas.get(ruta) !== escucha) return;
      this.escuchas.delete(ruta);
      if (this.listo) { this.cola.push(['x', escucha.id]); this.mandaPronto(true); }
    };
  }
  /** `.info/connected` y `.info/serverTimeOffset`, que no están en el árbol. */
  escuchaEstado(que, fn) {
    const conectado = que === 'connected', lista = conectado ? this.alConectar : this.alPonerEnHora;
    const avisa = (valor) => llama(fn, new Foto(new Sitio(this, ['.info', que]), valor));
    lista.add(avisa);
    queueMicrotask(() => { if (lista.has(avisa)) avisa(conectado ? this.listo : this.desfase); });
    return () => lista.delete(avisa);
  }
}

// ───────── la aplicación y quién ha entrado ─────────

export const initializeApp = (config, name = '[DEFAULT]') => ({ config, name, base: null, auth: null });
export const deleteApp = async (app) => { app.base?.envia(); app.base?.cierra(); };
export const inMemoryPersistence = 'memoria';
export const initializeAuth = (app) => (app.auth = { app, currentUser: null, oyentes: new Set(), authStateReady: async () => {} });

function ponUsuario(auth, uid) {
  auth.currentUser = uid ? { uid, isAnonymous: true, email: null, getIdToken: async () => '' } : null;
  for (const fn of auth.oyentes) llama(fn, auth.currentUser);
  return { user: auth.currentUser };
}
export async function signInAnonymously(auth) {
  const base = getDatabase(auth.app);
  await base.dentro();
  return ponUsuario(auth, base.uid);
}
export function onAuthStateChanged(auth, fn) {
  auth.oyentes.add(fn);
  queueMicrotask(() => { if (auth.oyentes.has(fn)) fn(auth.currentUser); });
  return () => auth.oyentes.delete(fn);
}
export const signOut = async (auth) => { ponUsuario(auth, null); };

// ───────── la base de datos ─────────

export const getDatabase = (app) => (app.base ??= new Base(app));
export const goOffline = (base) => base.cierra();
export const goOnline = (base) => { base.quiere = true; base.negada = null; base.ya(); };
export const ref = (base, ruta = '') => new Sitio(base, partes(ruta));
export const child = (sitio, ruta) => new Sitio(sitio.base, [...sitio.camino, ...partes(ruta)]);
export const serverTimestamp = () => ({ '.sv': 'timestamp' });

export const query = (sitio, ...condiciones) => new Sitio(sitio.base, sitio.camino, Object.assign({}, sitio.pide, ...condiciones));
export const orderByChild = (ruta) => ({ o: `c:${ruta}` });
export const orderByKey = () => ({ o: 'k' });
export const orderByValue = () => ({ o: 'v' });
export const startAt = (s) => ({ s });
export const endAt = (e) => ({ e });
export const limitToFirst = (f) => ({ f });
export const limitToLast = (l) => ({ l });

/** Una copia suelta, y con el mismo error que daba el de origen si hay un `undefined`. */
function copia(valor) {
  if (valor === undefined) throw new Error('undefined no se puede guardar');
  return JSON.parse(JSON.stringify(valor, function sinHuecos(clave, hijo) {
    if (hijo === undefined && !Array.isArray(this)) throw new Error(`«${clave}» es undefined`);
    return hijo;
  }));
}

export async function set(sitio, valor) {
  const { base, ruta, camino } = sitio, dato = copia(valor);
  await base.pide(['s', base.siguiente++, ruta, dato], { sets: [[camino, normal(dato, base.ahora())]], seguida: SEGUIDAS.test(ruta) });
}
export const remove = (sitio) => set(sitio, null);
export async function update(sitio, valores) {
  const { base, ruta, camino } = sitio, datos = copia(valores);
  await base.pide(['u', base.siguiente++, ruta, datos], { sets: Object.entries(datos).map(([trozo, valor]) => [[...camino, ...partes(trozo)], normal(valor, base.ahora())]) });
}
export async function get(sitio) {
  const { base, ruta, pide } = sitio;
  if (!base.listo && base.intentos > 3) throw Object.assign(new Error('No hay conexión. Prueba otra vez en un momento.'), { code: 'unavailable' });
  return new Foto(sitio, normal(await base.pide(['g', base.siguiente++, ruta, pide && Object.keys(pide).length ? pide : null]), 0));
}

function filtra(valor, pide) {
  if (!pide || !esNodo(valor)) return valor;
  const nodo = Object.create(null);
  for (const clave of consulta(valor, pide)) nodo[clave] = valor[clave];
  return claves(nodo).length ? nodo : null;
}
function escucha(sitio, fn, alPerder, porHijos) {
  const { base, camino, pide } = sitio;
  if (camino[0] === '.info') return base.escuchaEstado(camino[1], fn);
  const avisa = pide && !porHijos ? (foto) => fn(new Foto(sitio, filtra(foto.valor, pide))) : fn;
  return base.escucha(sitio, avisa, { porHijos, alPerder: typeof alPerder === 'function' ? alPerder : null });
}
export const onValue = (sitio, fn, alPerder) => escucha(sitio, fn, alPerder, false);
export const onChildAdded = (sitio, fn, alPerder) => escucha(sitio, fn, alPerder, true);

/** Sobre lo que hay de verdad: si alguien lo ha cambiado a la vez, se vuelve a hacer con lo nuevo. */
export async function runTransaction(sitio, cambia) {
  const { base, ruta } = sitio, escuchada = base.escuchas.get(ruta), sabido = escuchada && base.valorDe(escuchada);
  let hay = sabido === undefined ? null : sabido, seguro = sabido !== undefined;
  for (let vueltas = 0; vueltas < 25; vueltas++) {
    const nuevo = cambia(fuera(hay));
    if (nuevo === undefined) {
      if (seguro) return { committed: false, snapshot: new Foto(sitio, hay) };
      // Ha dicho que no a un «no hay nada» que era un suponer: se mira
      hay = normal(await base.pide(['g', base.siguiente++, ruta, null]).catch(() => null), 0);
      seguro = true;
      if (hay === null) return { committed: false, snapshot: new Foto(sitio, null) };
      continue;
    }
    try {
      const queda = await base.pide(['t', base.siguiente++, ruta, fuera(hay), copia(nuevo)]);
      return { committed: true, snapshot: new Foto(sitio, normal(queda, 0)) };
    } catch (error) {
      if (error.code !== 'datastale') throw error;
      if (error.dato?.ciego) throw fallo('permission_denied');
      hay = normal(error.dato?.v, 0);
      seguro = true;
    }
  }
  throw new Error('maxretry');
}

/** Lo que tiene que hacer el servidor cuando se corte esta conexión. */
export function onDisconnect({ base, ruta }) {
  const deja = (donde, valor) => base.pide(['o', base.siguiente++, donde, 's', valor]).then(() => {});
  return {
    set: async (valor) => deja(ruta, copia(valor)),
    remove: async () => deja(ruta, null),
    update: async (valores) => { for (const [trozo, valor] of Object.entries(copia(valores))) await deja(`${ruta}/${trozo}`, valor); },
    cancel: () => base.pide(['o', base.siguiente++, ruta, 'c']).then(() => {}),
  };
}

// ───────── claves nuevas: en orden de hora, y sin repetirse aunque se pidan dos a la vez ─────────

const LETRAS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
let ultimaHora = 0, azar = [];
function claveNueva(hora) {
  if (hora !== ultimaHora) azar = Array.from({ length: 12 }, () => Math.floor(Math.random() * LETRAS.length));
  else {
    let i = azar.length - 1;
    while (i > 0 && azar[i] === LETRAS.length - 1) azar[i--] = 0;
    azar[i]++;
  }
  ultimaHora = hora;
  let clave = '';
  for (let i = 0, resto = hora; i < 8; i++) { clave = LETRAS[resto % 64] + clave; resto = Math.floor(resto / 64); }
  return clave + azar.map((n) => LETRAS[n]).join('');
}
export function push(sitio, valor) {
  const nuevo = child(sitio, claveNueva(Math.floor(sitio.base.ahora())));
  if (valor === undefined) return nuevo;
  const hecho = set(nuevo, valor);
  return Object.assign(nuevo, { then: (bien, mal) => hecho.then(() => bien(new Sitio(nuevo.base, nuevo.camino)), mal) });
}
