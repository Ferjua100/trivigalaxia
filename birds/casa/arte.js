// Multiplica Birds en la web · CARGAR POR PARTES (docs/BIRDS.md §5). El juego de origen baja al arrancar 414 imágenes; aquí, solo las del menú.
//
// 1. Las que no son del menú se dan de alta con un SUSTITUTO: una textura con la clave y el tamaño de verdad, transparente y sin nada bajado. Así el juego
//    cree que está todo y no pinta sus dibujos de respaldo, y las cuentas de tamaño le salen igual.
// 2. Antes de abrir cada pantalla se bajan las suyas (`antes`), y ya dentro, sin prisa, las que pueden salir más adelante (`luego`).
// 3. La red de seguridad: si algo usa un sustituto que nadie había previsto, se pide en ese momento y aparece al llegar, en su sitio.
// Las que el juego baja con el cargador de Phaser (las del menú, los fondos de nivel, los jefes heridos) siguen siendo cosa suya, pero pasan por el mismo sitio
// (`cargador`): el de Phaser espera para siempre a una petición que no contesta, y la barra se quedaba parada (docs/BIRDS.md §5).
import ARTE from '../arte.json';
import { bajador } from '../../shared/birds/bajar.js';
import { PAQUETE } from '../../shared/birds/contrato.js';
import AssetLoader from '../src/core/AssetLoader.js';
import PlaceholderFactory from '../src/core/PlaceholderFactory.js';
import SaveManager from '../src/core/SaveManager.js';
import { COSMETICS, textureKeyFor } from '../src/data/cosmetics.js';
import { conPluma } from './pluma.js';
import { puente } from './puente.js';
import { TODO_AL_ENTRAR, necesita } from './partes.js';

export const rutas = Object.fromEntries(Object.entries(ARTE).map(([clave, [archivo]]) => [clave, `${PAQUETE.arte}${archivo}`]));
/** Las del juego, bajo demanda desde siempre (las dos expresiones de core/AssetLoader.js; una prueba comprueba que coinciden). */
export const DEL_JUEGO = /^(bg_(v|s|w\d+|tower|survival|menu|endgame|shop|album)(_|$)|boss_.+_hurt$|bp_)/;
const AVISO_MS = 350;

const pendientes = new Map();       // clave → { tex, clave, promesa, resuelve, enMarcha, usada, prisa }
let game = null;

/** Por HTTP/2 caben muchas en la misma conexión; sin él, el navegador abre seis, y una que aún no ha salido no puede parecer colgada. */
const rapida = () => performance.getEntriesByType('resource').some((r) => /^h[23]/.test(r.nextHopProtocol));
const baja = bajador({ alAvanzar: () => puente.avanza?.(), aLaVez: () => (rapida() ? 16 : 6) });
/** Sin wifi se sigue jugando (§4): no se espera a un servidor que no puede contestar. Con la barra del principio, sí. */
const sinRed = () => navigator.onLine === false;
/** El dibujo, entero: un .webp dice al principio cuánto mide, y cortado el navegador lo daría por bueno. */
async function leeDibujo(blob) {
  const cabeza = new DataView(await blob.slice(0, 8).arrayBuffer());
  if (cabeza.byteLength < 8 || (cabeza.getUint32(0) === 0x52494646 && cabeza.getUint32(4, true) + 8 > blob.size)) throw new Error('ha llegado a medias');
  const imagen = new Image(), url = URL.createObjectURL(blob);
  try { await new Promise((ya, mal) => { imagen.onload = ya; imagen.onerror = () => mal(new Error('no se entiende')); imagen.src = url; }); } finally { URL.revokeObjectURL(url); }
  return imagen;
}
/** El cargador de Phaser, con las mismas reglas. `xhrLoader.abort` es lo que llama el juego al anular una carga (core/AssetLoader.js, cancel). */
function cargador() {
  const { FILE_LOADING, FILE_LOADED, FILE_PROCESSING } = Phaser.Loader;
  Object.assign(Phaser.Loader.FileTypes.ImageFile.prototype, {
    load() {
      const deja = new AbortController(); let imagen = null;
      this.state = FILE_LOADING; this.src = this.url; this.xhrLoader = { abort: () => deja.abort() };
      baja(this.url, { lee: leeDibujo, signal: deja.signal, corre: () => sinRed() && this.loader?.scene?.sys.settings.key !== 'Preload' }).then((i) => { imagen = i; }, (e) => { if (!deja.signal.aborted) console.warn('[birds] no se ha podido bajar', this.key, e?.message); })
        .then(() => { if (!this.loader) return; this.data = imagen; this.state = FILE_LOADED; this.loader.nextFile(this, !!imagen); });
    },
    onProcess() { this.state = FILE_PROCESSING; this.onProcessComplete(); },
  });
}

/** Un lienzo vacío por si alguien pregunta por la imagen antes de que llegue: dice el tamaño de verdad, pero es de un punto y no ocupa memoria. */
function vacio(w, h) {
  const c = document.createElement('canvas'); c.width = c.height = 1; c.sinBajar = true;
  return Object.defineProperties(c, { width: { value: w }, height: { value: h } });
}

function sustituto(clave, w, h) {
  const { textures, renderer } = game, gl = !!renderer.gl;
  const tex = textures.create(clave, gl ? textures.getFrame('__DEFAULT').glTexture : vacio(w, h), w, h);
  tex.add('__BASE', 0, 0, 0, w, h);
  const fuente = tex.source[0], uno = { tex, clave };
  if (gl) {
    let hueco = null;
    Object.defineProperty(fuente, 'image', { configurable: true, get() { usada(clave, 'imagen'); return (hueco ??= vacio(w, h)); }, set() {} });
    fuente.destroy = () => { fuente.glTexture = null; };      // la textura transparente es de todos: no se borra con uno
  }
  tex.get = (marco) => { usada(clave, 'marco'); return Object.getPrototypeOf(tex).get.call(tex, marco); };
  uno.promesa = new Promise((r) => { uno.resuelve = r; });
  pendientes.set(clave, uno);
}

/** Ha llegado: la misma textura, que ya puede estar puesta en pantalla, pasa a tener su dibujo. */
function rellena(uno, bajada) {
  const { tex, clave } = uno, fuente = tex.source[0], imagen = conPluma(clave, bajada);
  delete tex.get; delete fuente.image; delete fuente.destroy;
  Object.assign(fuente, { image: imagen, source: imagen, isGLTexture: false, isCanvas: imagen instanceof HTMLCanvasElement, glTexture: null });
  fuente.init(game);
  pendientes.delete(clave); uno.resuelve();
}

/** No hay manera de bajarla: lo que hace el juego de origen, su dibujo de respaldo. */
function respaldo(uno) {
  const { textures } = game, { clave, tex } = uno;
  AssetLoader.failed.push(clave);
  delete textures.list[clave];
  PlaceholderFactory.ensure(game.scene.getScene('Overlay') ?? game.scene.scenes[0], clave);
  const hecha = textures.list[clave];
  textures.list[clave] = tex;
  if (hecha && hecha !== tex) rellena(uno, hecha.getSourceImage()); else { pendientes.delete(clave); uno.resuelve(); }
}

function usada(clave, como) {
  const uno = pendientes.get(clave);
  if (!uno || uno.usada) return;
  uno.usada = true;
  puente.falta?.(clave, como, game.scene.getScenes(true).map((s) => s.scene.key).at(-1));
  uno.prisa = 2; sigue(uno);
}

function sigue(uno) {
  if (uno.enMarcha) return;
  uno.enMarcha = true;
  baja(rutas[uno.clave], { lee: leeDibujo, prisa: () => uno.prisa, corre: () => uno.usada || sinRed() })
    .then(async (imagen) => {
      // preparada antes de ponerla, para que el juego no dé un tirón; con tope, que con la pestaña escondida el navegador puede dejarlo para luego
      await Promise.race([imagen.decode().catch(() => {}), new Promise((r) => { setTimeout(r, 1000); })]);
      rellena(uno, imagen);
    }, (e) => { console.warn('[birds] no se ha podido bajar', uno.clave, e?.message); respaldo(uno); })
    .catch((e) => { console.error('[birds]', uno.clave, e); pendientes.delete(uno.clave); uno.resuelve(); });
}

/** Pide esas claves. `prisa`: 1 si alguien las espera, 0 si no. Se resuelve cuando están todas. */
export function pedir(claves, prisa = 1) {
  const faltan = claves.map((c) => pendientes.get(c)).filter(Boolean);
  for (const p of faltan) { p.prisa = Math.max(p.prisa ?? 0, prisa); sigue(p); }
  return Promise.all(faltan.map((p) => p.promesa));
}

/** Lo que llevan puesto los pájaros, y el marco del perfil: sale en casi todas las pantallas. */
function puesto() {
  const { cosmetics, profile, birds } = SaveManager.get(), ids = new Set([...Object.values(cosmetics.equipped).flatMap((x) => Object.values(x ?? {})), ...Object.values(birds.selectedSkin)]);
  return [...COSMETICS.filter((c) => ids.has(c.id)).flatMap((c) => [c.id, c.look, textureKeyFor(c)]), `frame_${profile.frame}`, profile.frame, 'rank_' + SaveManager.get().endgame.rank.id];
}

// Una espera dentro del cargador de Phaser: la pantalla no se crea hasta que se cumple, igual que con cualquier imagen de su preload().
function espera(escena, promesa) {
  const { File } = Phaser.Loader;
  const f = new File(escena.load, { type: 'espera', key: `espera_${Math.random()}`, url: 'nada' });
  let viva = true;
  escena.events.once('shutdown', () => { viva = false; });
  f.load = () => { promesa.then(() => { if (viva) f.loader.nextFile(f, true); }); };
  f.onProcess = () => f.onProcessComplete();
  f.addToCache = f.destroy = () => {};
  escena.load.addFile(f);
}

let letrero = null;
function cartel(promesa) {
  const t = setTimeout(() => { letrero ??= Object.assign(document.createElement('div'), { className: 'casa-cargando', textContent: 'Cargando…' }); document.body.append(letrero); }, AVISO_MS);
  return promesa.finally(() => { clearTimeout(t); letrero?.remove(); });
}

export function prepara(elJuego) {
  game = elJuego;
  cargador();
  const pon = () => {
    for (const [clave, [, w, h]] of Object.entries(ARTE)) if (!DEL_JUEGO.test(clave) && !TODO_AL_ENTRAR.test(clave) && !game.textures.exists(clave)) sustituto(clave, w, h);
    for (const escena of game.scene.scenes) {
      const clave = escena.sys.settings.key;
      if (clave === 'Boot' || clave === 'Preload' || clave === 'Overlay') continue;
      const suyo = escena.preload;
      escena.preload = function preload() {
        suyo?.call(this);
        const { antes, luego } = necesita(clave, this, Object.keys(ARTE), SaveManager.get().progress.levels);
        const lista = [...puesto(), ...antes].filter((c) => pendientes.has(c));
        if (lista.length) espera(this, cartel(pedir(lista)));
        this.events.once('create', () => { pedir(luego, 0); });
      };
    }
  };
  if (game.isBooted) pon(); else game.events.once('ready', pon);
}
