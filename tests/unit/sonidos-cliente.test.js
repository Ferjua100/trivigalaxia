// El servicio que hace sonar las preguntas en el navegador (public/js/core/listen.js, docs/SONIDO.md §4), con un <audio> de mentira.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });

let node = null;                             // el único <audio> de la página
let blocked = false;
globalThis.Audio = class extends EventTarget {
  constructor() { super(); assert.equal(node, null, 'solo hay un <audio>'); node = this; this.plays = []; this.currentTime = 0; this.duration = 2; }
  play() { this.plays.push(this.src); return blocked ? Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })) : Promise.resolve(); }
  pause() { this.paused = true; }
};
const say = (type) => node.dispatchEvent(new Event(type));
const { listen } = await import('../../public/js/core/listen.js');
const { prefs } = await import('../../public/js/core/store.js');

test('suena uno a la vez: al empezar otro, el primero acaba en «stopped»', async () => {
  let changes = 0;
  const off = listen.onChange(() => { changes += 1; });
  const first = listen.play('/snd/q/a.mp3');
  assert.deepEqual([listen.is('/snd/q/a.mp3'), listen.playing], [true, false]);
  say('playing');
  assert.equal(listen.playing, true);
  const second = listen.play('/snd/q/b.mp3', { key: 'mio' });
  assert.equal(await first, 'stopped');
  assert.deepEqual([listen.is('mio'), listen.is('/snd/q/b.mp3')], [true, false]);
  say('playing');
  node.currentTime = 1;
  assert.equal(listen.progress, 0.5);
  say('ended');
  assert.equal(await second, 'ended');
  assert.deepEqual([listen.playing, listen.progress], [false, 0]);
  assert.ok(changes >= 5);
  off();
});

test('dice por qué no ha sonado', async () => {
  assert.equal(await listen.play(null), 'broken');
  const lost = listen.play('/snd/q/no-esta.mp3');
  say('error');
  assert.equal(await lost, 'broken');
  blocked = true;
  assert.equal(await listen.play('/snd/q/a.mp3'), 'blocked');
  blocked = false;
});

test('parar con la clave de otro no lo calla', async () => {
  const it = listen.play('/snd/q/a.mp3', { key: 'tarjeta' });
  listen.stop('otra');
  assert.ok(listen.is('tarjeta'));
  listen.stop('tarjeta');
  assert.equal(await it, 'stopped');
});

test('el juego está en silencio con los efectos y la música apagados o a cero', () => {
  const before = prefs.get();
  prefs.set({ sfxOn: true, sfxVolume: 0.8, musicOn: false });
  assert.equal(listen.muted, false);
  prefs.set({ sfxVolume: 0 });
  assert.equal(listen.muted, true);
  prefs.set({ sfxVolume: 0.8, sfxOn: false });
  assert.equal(listen.muted, true);
  prefs.set({ musicOn: true, musicVolume: 0.5 });
  assert.equal(listen.muted, false);
  prefs.set(before);
});

test('la precarga baja cada uno una vez, y otra si falló', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (src) => { asked.push(src); return src.includes('mal') ? { ok: false, status: 503 } : { ok: true, arrayBuffer: async () => new ArrayBuffer(1) }; });
  listen.preload(['/snd/q/1.mp3', '/snd/q/mal.mp3', null]);
  listen.preload(['/snd/q/1.mp3']);
  listen.preload(undefined);
  await new Promise((r) => { setImmediate(r); });
  listen.preload(['/snd/q/1.mp3', '/snd/q/mal.mp3']);
  assert.deepEqual(asked, ['/snd/q/1.mp3', '/snd/q/mal.mp3', '/snd/q/mal.mp3']);
});
