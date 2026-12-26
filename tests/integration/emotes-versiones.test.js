// Dos versiones que se cruzan (docs/EMOTES.md §9), en las cuatro familias de salas: una pestaña que se quedó abierta con el servidor de ahora, y una pestaña
// de ahora con el servidor publicado (si hubiera que volver atrás). La conversación de abajo se grabó con el servidor publicado (16fbac2), y aquí se repite.
//
// Con el servidor publicado de verdad: TG_PUBLICADA=/ruta/del/proyecto/publicado node --test tests/integration/emotes-versiones.test.js
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DEFAULT_WHEEL } from '../../shared/emotes.js';
import { give } from '../emotes-kit.js';
import { CLIENT_SENDS, back, familiesOf, heard, say, talk } from '../emotes-salas-kit.js';

const { version, salas } = JSON.parse(readFileSync(new URL('../fixtures/emotes-publicada.json', import.meta.url), 'utf8'));
/** Lo que se añade al mensaje de siempre. */
const strip = ({ em, with: partner, ...msg }) => msg;

for (const [name, family] of Object.entries(await familiesOf())) {
  const before = salas[name];
  test(`${name}: la pestaña anterior manda y recibe exactamente lo mismo que con el servidor publicado`, async (t) => {
    const srv = await family.start();
    t.after(() => srv.close());
    const now = await talk(family, srv, 'anterior');
    for (const [i, line] of before.anterior.entries()) assert.deepEqual(now[i], line, JSON.stringify(line[0]));
    assert.equal(now.length, before.anterior.length);
  });
  test(`${name}: la pestaña nueva se entiende con el servidor publicado: reparte el emoji de siempre y no sabe nada más`, async (t) => {
    const srv = await family.start();
    t.after(() => srv.close());
    const now = await talk(family, srv, 'nueva', { prepare: (ana) => give(srv, ana, 'risa') });
    for (const [i, [msg, toSender, toOther]] of before.nueva.entries()) {
      const [again, mine, his] = now[i];
      assert.deepEqual(again, msg);
      if (toSender.t === 'error') { assert.equal(toSender.code, 'unknown_type', 'un servidor anterior no conoce «No ver sus emotes»'); assert.notEqual(mine.t, 'error'); continue; }
      assert.deepEqual([strip(mine), his.map(strip)], [toSender, toOther], `lo mismo, y además el emote: ${JSON.stringify(msg)}`);
      assert.equal(mine.em, msg.to ? 'chocados' : msg.em);
    }
  });
}

const { TG_PUBLICADA } = process.env, published = new URL(`file://${TG_PUBLICADA}/`), live = { skip: !TG_PUBLICADA && 'sin TG_PUBLICADA' };

test('el servidor publicado de verdad contesta lo que está grabado, y su pantalla manda esos mensajes', live, async (t) => {
  for (const [file, code] of CLIENT_SENDS) assert.ok(readFileSync(new URL(file, published), 'utf8').includes(code), `${version}: ${file} ya no manda ${code}`);
  for (const [name, family] of Object.entries(await familiesOf(published))) {
    const srv = await family.start();
    t.after(() => srv.close());
    for (const tab of ['anterior', 'nueva']) assert.deepEqual(await talk(family, srv, tab), salas[name][tab], `${name}, pestaña ${tab}`);
  }
});

test('publicada → nueva → publicada → nueva con las partidas a medias: siguen, y nadie pierde sus emotes, su rueda ni a quién no quiere ver', live, async () => {
  const before = await familiesOf(published), wheel = ['risa', ...DEFAULT_WHEEL.slice(1)];
  for (const [name, now] of Object.entries(await familiesOf())) {
    const dir = mkdtempSync(join(tmpdir(), 'tg-emotes-')), servers = [], ids = async (family, who) => (await heard(family, who)).map((msg) => msg[family.from]);
    const start = async (family) => { const srv = await family.start({ config: { DATA_DIR: dir } }); servers.push(srv); return srv; };
    try {
      let srv = await start(before[name]);
      const people = await before[name].people(srv, 3), [ana, leo, eva] = people;
      await before[name].play(srv, people);
      for (const [family, em, seen] of [[now, 'hola', ['p2', 'p3']], [before[name], undefined, name === 'mesas' ? ['p3'] : ['p2', 'p3']], [now, 'hola', ['p3']]]) {      // en Clásicos ya se podía
        const gone = people.map((who) => who.ws.closed);
        await srv.stop();
        await Promise.all(gone);
        srv = await start(family);
        for (const who of people) await back(family, srv, who);
        assert.equal((await say(family, leo, { ...family.old('emote', 1), em: 'hola' })).em, em, name);
        await say(family, eva, { ...family.old('emote', 0), em: 'choca' });
        assert.deepEqual([await ids(family, ana), await ids(family, eva)], [seen, ['p2', 'p3']], name);
        if (family !== now) continue;
        assert.notEqual((await say(now, ana, now.mute('p2', true))).t, 'error');
        const { emotes } = srv.services;
        if (servers.length === 2) { give(srv, ana, 'risa'); emotes.setWheel(ana.id, wheel); }
        assert.deepEqual([emotes.owns(ana.id, 'risa'), emotes.wheel(ana.id)], [true, wheel], name);
      }
    } finally { for (const one of servers) await one.close(); rmSync(dir, { recursive: true, force: true }); }
  }
});
