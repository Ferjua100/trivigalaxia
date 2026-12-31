// Carga de recursos generados: lee assets/manifest.json y carga SOLO lo que aparece ahí
// (los fondos de nivel, bajo demanda: ver CARGA PEREZOSA más abajo).
// Si algo falla (404, imagen corrupta, manifest ausente) se genera con PlaceholderFactory
// usando la MISMA key, así el juego nunca se rompe por un recurso que falte.

import PlaceholderFactory from './PlaceholderFactory.js';

const MANIFEST_URL = 'assets/manifest.json';

// CARGA PEREZOSA (INTEGRACIÓN 3.0). Los fondos de nivel (variantes 3.0 `bg_v_*`, secretos `bg_s_*` y los de
// los mundos 7 y 8 `bg_w7_*`/`bg_w8_*`: 32 imágenes de ~1920 px, unos 8 MB de memoria de vídeo cada una) NO se
// cargan en el arranque: cada escena pide en su preload() los que va a usar (AssetLoader.queue) y solo se
// conservan los MAX_LAZY más recientes. Así el arranque descarga 9 MB menos (6,5 en vez de 15,5) y una tableta no
// tiene que guardar 46 fondos a la vez. Los fondos base de los mundos (bg_world1…8) y title_art siguen
// cargándose al arrancar (mapa, selección de nivel, menús).
// 4.0: también los 20 fondos de los mundos 9-12 (bg_w9_* … bg_w12_*), los de la Torre y la supervivencia y los de
// interfaz (bg_menu, bg_endgame_hub, bg_shop, bg_album): la escena que los usa los pide en su preload()
// (AssetLoader.queue(this, ['bg_shop']) o ui/V4Kit.lazyBg).
const LAZY_RE = /^bg_(v|s|w\d+|tower|survival|menu|endgame|shop|album)(_|$)/;
const MAX_LAZY = 6;

// AUDITORÍA 4.0 (memoria en tablet): tampoco se cargan en el arranque las texturas que SOLO se ven en un combate
// contra un jefe: las versiones heridas `boss_*_hurt` (21 imágenes, ~20 MB de memoria de vídeo) y las piezas
// `bp_*` (12, ~6 MB). GameScene.preload() pide las del jefe del nivel (AssetLoader.spritesForLevel), el mapa de
// mundos y la escena de «mundo completado» piden las heridas que enseñan, y el resto de menús las sueltan
// (AssetLoader.sceneSprites, enganchado en main.js). No tienen tope: se liberan con releaseSprites().
const LAZY_SPRITE_RE = /^(boss_.+_hurt|bp_.+)$/;
/** Escenas que enseñan jefes heridos / escenas de menú que sueltan todo lo de combate */
const SPRITE_SCENES = { WorldMap: 'hurt', EndgameCinema: 'hurt' };
const SPRITE_RELEASE = ['Menu', 'LevelSelect', 'Shop', 'Wardrobe', 'Profile', 'EndgameHub', 'Tower', 'Survival', 'LegendaryChallenges', 'Settings', 'Stats', 'Achievements', 'Album', 'Collection', 'Challenges'];

/** Cargador «sordo» para los archivos de una carga anulada (ver AssetLoader.cancel) */
const NOOP_LOADER = { nextFile() {}, fileProcessComplete() {}, flagForRemoval() {}, emit() {}, updateProgress() {} };

/** ¿Hay algún objeto visible de una escena activa usando esta textura? (no se descarta lo que se ve) */
function inUse(game, key) {
  const walk = (o) => (o.texture && o.texture.key === key) || (o.list && o.list.some(walk));
  return game.scene.getScenes(true).some((sc) => sc.children && sc.children.list.some(walk));
}

/** ¿Hay una partida viva (en marcha, en pausa o dormida)? Mientras tanto no se suelta nada de combate */
function gameAlive(game, except) {
  const g = game.scene.getScene('Game');
  if (!g || g === except) return false;
  const st = g.sys.settings.status;
  return st >= Phaser.Scenes.START && st <= Phaser.Scenes.SLEEPING;
}

const AssetLoader = {
  manifest: {},
  failed: [],
  /** key → ruta de los recursos que se cargan bajo demanda */
  lazy: {},
  /** fondos perezosos cargados ahora mismo, del menos al más reciente */
  lazyLoaded: [],
  /** texturas de combate (LAZY_SPRITE_RE) cargadas ahora mismo */
  spriteLoaded: [],
  /** key → {file, scene} de las cargas perezosas en curso */
  inflight: new Map(),

  isLazy(key) {
    return typeof key === 'string' && key in this.lazy;
  },

  /** ¿Está lista la textura? (no perezosa, o perezosa ya cargada) */
  isReady(key) {
    return !this.isLazy(key) || this.lazyLoaded.includes(key) || this.spriteLoaded.includes(key);
  },

  /** ¿Es una textura de combate bajo demanda (jefe herido o pieza de jefe)? */
  isSprite(key) {
    return this.isLazy(key) && LAZY_SPRITE_RE.test(key);
  },

  /** Todas las claves de combate de un grupo: 'hurt' (jefes heridos), 'parts' (bp_*) o 'all' */
  spriteKeys(group = 'all') {
    return Object.keys(this.lazy).filter((k) => LAZY_SPRITE_RE.test(k) && (group === 'all' || (group === 'parts') === k.startsWith('bp_')));
  },

  /**
   * Texturas de combate que necesita un nivel: las piezas bp_* (también las usan mecánicas de los mundos 9 y 12)
   * y las versiones heridas de SUS jefes (`bossTextures` = texturas base, p. ej. ['boss_kronos']; cubre las
   * formas extra boss_astrion2 / boss_darkphoenix2). Con `any` (modos donde el jefe sale sobre la marcha) todas.
   */
  spritesForLevel(bossTextures = [], any = false, withParts = true) {
    const parts = withParts ? this.spriteKeys('parts') : [];
    if (any) return [...parts, ...this.spriteKeys('hurt')];
    const hurt = this.spriteKeys('hurt').filter((k) => bossTextures.some((b) => b && new RegExp(`^${b}\\d?_hurt$`).test(k)));
    return [...parts, ...hurt];
  },

  /** Suelta las texturas de combate que no estén en `keep` ni a la vista (nunca con una partida viva) */
  releaseSprites(scene, keep = []) {
    if (gameAlive(scene.game, scene)) return;
    for (let i = this.spriteLoaded.length - 1; i >= 0; i--) {
      const k = this.spriteLoaded[i];
      if (keep.includes(k) || inUse(scene.game, k)) continue;
      this.spriteLoaded.splice(i, 1);
      if (scene.textures.exists(k)) scene.textures.remove(k);
    }
  },

  /** Enganche común de preload() (main.js): cada menú pide o suelta las texturas de combate que le tocan */
  sceneSprites(scene) {
    const key = scene.sys.settings.key;
    const group = SPRITE_SCENES[key];
    if (group) {
      const keys = this.spriteKeys(group);
      this.releaseSprites(scene, keys);
      this.queue(scene, keys);
    } else if (SPRITE_RELEASE.includes(key)) this.releaseSprites(scene);
  },

  /**
   * Pone en la cola de carga de la escena los fondos perezosos de `keys` que falten. Pensado para
   * scene.preload() (Phaser espera a que terminen antes de create()). Devuelve las claves encoladas.
   * Fuera de preload() usa ensure(), que además arranca el cargador.
   */
  queue(scene, keys) {
    const want = [...new Set((keys || []).filter((k) => this.isLazy(k) && !this.failed.includes(k)))];
    if (!want.length) return [];
    for (const k of want) {
      const i = this.lazyLoaded.indexOf(k);
      if (i >= 0) this.lazyLoaded.push(this.lazyLoaded.splice(i, 1)[0]); // usado ahora → el más reciente
    }
    // en vuelo = ya pedida y aún cargándose en una escena viva (no se pide dos veces)
    const missing = want.filter((k) => !this.lazyLoaded.includes(k) && !this.spriteLoaded.includes(k) && !this.inflight.has(k));
    // hueco: fuera los menos recientes que nadie esté enseñando (las texturas de combate no cuentan: van aparte)
    let over = this.lazyLoaded.length + missing.filter((k) => !LAZY_SPRITE_RE.test(k)).length - MAX_LAZY;
    for (let i = 0; over > 0 && i < this.lazyLoaded.length; ) {
      const k = this.lazyLoaded[i];
      if (want.includes(k) || inUse(scene.game, k)) {
        i++;
        continue;
      }
      this.lazyLoaded.splice(i, 1);
      if (scene.textures.exists(k)) scene.textures.remove(k);
      over--;
    }
    if (!missing.length) return [];
    if (!this._onLazyFile) {
      this._onLazyFile = (key) => {
        if (!this.isLazy(key)) return;
        this.inflight.delete(key);
        const list = LAZY_SPRITE_RE.test(key) ? this.spriteLoaded : this.lazyLoaded;
        if (!list.includes(key)) list.push(key);
      };
      this._onLazyError = (file) => {
        if (!file || !this.isLazy(file.key)) return;
        this.inflight.delete(file.key);
        console.warn('[AssetLoader] no se pudo cargar', file.key, '→ se usará placeholder');
        if (!this.failed.includes(file.key)) this.failed.push(file.key);
      };
    }
    scene.load.off('filecomplete', this._onLazyFile).on('filecomplete', this._onLazyFile);
    scene.load.off('loaderror', this._onLazyError).on('loaderror', this._onLazyError);
    for (const k of missing) {
      // si alguien pidió antes la clave sin precargarla hay un dibujo procedural con ese nombre: se sustituye
      if (scene.textures.exists(k)) scene.textures.remove(k);
      scene.load.image(k, this.lazy[k]);
      const file = scene.load.list.entries.find((f) => f.key === k && f.type === 'image');
      this.inflight.set(k, { file, scene });
    }
    // Si la escena se cierra con cargas a medias, esas cargas se ANULAN: el cargador de Phaser no las aborta al
    // reiniciarse y, al terminar tarde, registrarían la textura por su cuenta («Texture key already in use») o
    // descuadrarían la cuenta de la siguiente carga de esa misma escena.
    if (!scene.__mbLazyHook) {
      scene.__mbLazyHook = true;
      scene.events.once('shutdown', () => {
        scene.__mbLazyHook = false;
        for (const [k, e] of [...this.inflight]) if (e.scene === scene) this.cancel(k);
      });
    }
    return missing;
  },

  /** Anula una carga perezosa en vuelo (la escena que la pidió se ha cerrado) */
  cancel(key) {
    const e = this.inflight.get(key);
    this.inflight.delete(key);
    const f = e && e.file;
    if (!f) return;
    try {
      if (f.xhrLoader) {
        f.xhrLoader.onload = f.xhrLoader.onerror = f.xhrLoader.ontimeout = f.xhrLoader.onprogress = null;
        f.xhrLoader.abort();
      }
      if (f.data && typeof f.data === 'object' && 'onload' in f.data) f.data.onload = f.data.onerror = null;
      f.loader = NOOP_LOADER; // por si algún aviso ya estaba en camino: no llega al cargador real
    } catch (err) {
      /* la carga ya había terminado */
    }
  },

  /** Como queue(), pero en cualquier momento: arranca la carga y avisa al terminar (Promise<void>). */
  ensure(scene, keys) {
    return new Promise((resolve) => {
      const missing = this.queue(scene, keys);
      const waiting = (keys || []).some((k) => this.inflight.has(k) && this.inflight.get(k).scene === scene);
      if (!missing.length && !waiting) return resolve();
      scene.load.once('complete', () => resolve());
      if (!scene.load.isLoading()) scene.load.start();
    });
  },

  /**
   * Carga manifest + imágenes en la escena dada.
   * @param {Phaser.Scene} scene
   * @param {(p:number)=>void} onProgress progreso 0..1
   * @returns {Promise<{loaded:string[], failed:string[]}>}
   */
  loadAll(scene, onProgress = () => {}) {
    return new Promise((resolve) => {
      const finish = () => {
        // Rellena cualquier textura que falte + texturas siempre procedurales
        PlaceholderFactory.generateAll(scene);
        onProgress(1);
        resolve({ loaded: Object.keys(this.manifest).filter((k) => !this.failed.includes(k)), failed: this.failed });
      };

      this.fetchManifest()
        .then((manifest) => {
          this.manifest = manifest || {};
          this.lazy = {};
          for (const [key, path] of Object.entries(this.manifest)) if (typeof path === 'string' && (LAZY_RE.test(key) || LAZY_SPRITE_RE.test(key))) this.lazy[key] = path;
          // sus dibujos de respaldo tampoco se generan en el arranque (solo si de verdad falta la imagen)
          PlaceholderFactory.skip = (key) => this.isSprite(key) && !this.failed.includes(key);
          const entries = Object.entries(this.manifest).filter(
            ([key, path]) => typeof key === 'string' && typeof path === 'string' && !scene.textures.exists(key) && !(key in this.lazy),
          );
          if (!entries.length) return finish();

          const loader = scene.load;
          loader.on('progress', (p) => onProgress(p * 0.95));
          loader.on('loaderror', (file) => {
            console.warn('[AssetLoader] no se pudo cargar', file.key, '→ se usará placeholder');
            this.failed.push(file.key);
          });
          loader.once('complete', finish);
          for (const [key, path] of entries) loader.image(key, path);
          loader.start();
        })
        .catch((e) => {
          console.warn('[AssetLoader] manifest no disponible, todo será procedural', e);
          this.manifest = {};
          finish();
        });
    });
  },

  async fetchManifest() {
    // Versión sin servidor (MultiplicaBirds.html): las imágenes vienen incrustadas
    // como data-URI en window.__MB_INLINE_ASSETS, porque file:// no permite fetch.
    if (typeof window !== 'undefined' && window.__MB_INLINE_ASSETS) return window.__MB_INLINE_ASSETS;
    try {
      const res = await fetch(MANIFEST_URL, { cache: 'no-store' });
      if (!res.ok) return {};
      return await res.json();
    } catch (e) {
      return {};
    }
  },

  has(key) {
    return key in this.manifest && !this.failed.includes(key);
  },
};

export default AssetLoader;
export { AssetLoader };
