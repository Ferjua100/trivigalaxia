// Multiplica Birds en la web · CARGAR POR PARTES (docs/BIRDS.md §5). El juego de origen baja al arrancar 414 imágenes; aquí, solo las del menú.
//
// 1. Las que no son del menú se dan de alta con un SUSTITUTO: una textura con la clave y el tamaño de verdad, transparente y sin nada bajado. Así el juego
//    cree que está todo y no pinta sus dibujos de respaldo, y las cuentas de tamaño le salen igual.
// 2. Antes de abrir cada pantalla se bajan las suyas (`antes`), y ya dentro, sin prisa, las que pueden salir más adelante (`luego`).
// 3. La red de seguridad: si algo usa un sustituto que nadie había previsto, se pide en ese momento y aparece al llegar, en su sitio.
// Las que el juego ya bajaba bajo demanda (fondos de nivel, jefes heridos) siguen siendo cosa suya.
import ARTE from '../arte.json';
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
const A_LA_VEZ = 6, REINTENTOS = 2, AVISO_MS = 350;

const pendientes = new Map();       // clave → { tex, promesa, resuelve, pedida, prisa }
let game = null, bajando = 0;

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
  uno.prisa = 2; uno.pedida = true; sigue();
}

async function baja(uno) {
  for (let i = 0; ; i++) {
    try {
      const imagen = new Image();
      imagen.src = rutas[uno.clave] + (i ? `?otra=${i}` : '');
      await imagen.decode();
      return imagen;
    } catch (e) {
      if (i >= REINTENTOS) throw e;
      await new Promise((r) => { setTimeout(r, 700 * (i + 1)); });
    }
  }
}

function sigue() {
  while (bajando < A_LA_VEZ) {
    let uno = null;
    for (const p of pendientes.values()) if (p.pedida && !p.enMarcha && (!uno || p.prisa > uno.prisa)) uno = p;
    // lo que no corre prisa va de dos en dos, para no quitarle la red a lo que sí
    if (!uno || (!uno.prisa && bajando >= 2)) return;
    uno.enMarcha = true; bajando++;
    baja(uno).then((imagen) => rellena(uno, imagen), (e) => { console.warn('[birds] no se ha podido bajar', uno.clave, e?.message); respaldo(uno); })
      .catch((e) => { console.error('[birds]', uno.clave, e); pendientes.delete(uno.clave); uno.resuelve(); })
      .finally(() => { bajando--; sigue(); });
  }
}

/** Pide esas claves. `prisa`: 1 si alguien las espera, 0 si no. Se resuelve cuando están todas. */
export function pedir(claves, prisa = 1) {
  const faltan = claves.map((c) => pendientes.get(c)).filter(Boolean);
  for (const p of faltan) { p.pedida = true; p.prisa = Math.max(p.prisa ?? 0, prisa); }
  sigue();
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
