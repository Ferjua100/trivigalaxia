// Los emotes en las cuatro familias de salas (docs/EMOTES.md §4, §5, §8 y §9): Trivial, crucigramas, El Gran Viaje y Clásicos tienen que hacer lo mismo.
// Lo que cambia de una a otra (la pregunta abierta, la calma, quién va por delante) está en emotes-momentos.test.js y emotes-mesas.test.js; lo de la versión publicada, en
// emotes-versiones.test.js.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { DRAWN_EMOTES, EMOTES, EMOTE_TIMES } from '../../shared/emotes.js';
import { give } from '../emotes-kit.js';
import { back, familiesOf, heard, say, you } from '../emotes-salas-kit.js';

for (const [name, family] of Object.entries(await familiesOf())) {
  /** Lo que se reparte: el emoji de `viejo`, lo pone el servidor. */
  const sent = (from, n, more = {}) => ({ t: family.emote, [family.from]: from, ...family.old('emote', n), ...more });
  const no = async (who, msg, code) => { const reply = await say(family, who, msg); assert.deepEqual([reply.t, reply.code], ['error', code], JSON.stringify(reply)); return reply; };
  const yes = async (who, msg) => { const reply = await say(family, who, msg); assert.notEqual(reply.t, 'error', JSON.stringify(reply)); return reply; };

  describe(`${name}: mandar`, () => {
    let srv;
    before(async () => { srv = await family.start(); });
    after(() => srv?.close());
    /** Sala nueva, en la espera, con tres cuentas nuevas. */
    const room = async (how = 'open') => { const people = await family.people(srv, 3); return Object.assign(people, { code: await family[how](srv, people) }); };

    it('el servidor pone el emoji y comprueba que existe y que es suyo; nadie ve el que no sale', async () => {
      const [ana, leo, eva] = await room();
      const reply = await yes(ana, { ...family.old('phrase', 3), kind: 'emote', em: 'choca' });          // el emoji que diga la pestaña da igual
      assert.deepEqual(reply, sent('p1', 0, { em: 'choca' }));
      for (const who of [leo, eva]) assert.deepEqual(await heard(family, who), [sent('p1', 0, { em: 'choca' })]);
      assert.deepEqual(await yes(ana, { em: 'encanta' }), sent('p1', 7, { em: 'encanta' }), 'sin emoji ni tipo también vale');

      await no(ana, { ...family.old('emote', 1), em: 'risa' }, 'emote_locked');
      give(srv, ana, 'risa');
      assert.deepEqual(await yes(ana, { ...family.old('emote', 1), em: 'risa' }), sent('p1', 1, { em: 'risa' }));
      await no(leo, { em: 'risa' }, 'emote_locked');
      await no(ana, { em: 'no-existe' }, 'emote_locked');
      srv.services.emotes.setDrawn(DRAWN_EMOTES.filter(({ id }) => id !== 'risa'));
      await no(ana, { em: 'risa' }, 'emote_locked');                                                       // suyo, pero en esta versión no está dibujado
      srv.services.emotes.setDrawn(DRAWN_EMOTES);
      for (const em of [7, '', null, ['choca'], 'x'.repeat(41)]) await no(ana, { ...family.old('emote', 1), em }, 'validation');
      await no(ana, { kind: 'texto', em: 'choca' }, 'validation');
      assert.deepEqual((await heard(family, leo)).map(({ em }) => em), ['encanta', 'risa'], 'los demás no han visto ninguno de los que no han salido');
    });

    it('las frases y los mensajes de una pestaña anterior, como siempre: `em` no pinta nada en una frase', async () => {
      const [ana, leo] = await room();
      for (const msg of [family.old('emote', 5), family.old('phrase', 2), { ...family.old('phrase', 2), em: 'risa', to: 'p2' }]) {
        const { em, to, ...plain } = msg, expected = { t: family.emote, [family.from]: 'p1', ...plain };
        assert.deepEqual(await yes(ana, msg), expected);
        assert.deepEqual(await heard(family, leo), [expected]);
      }
    });

    it('una cuenta de profe los tiene todos; los de jugar y los de esperar, cuando toca', async () => {
      const [profe, leo] = await room();
      srv.services.users.setTeacher(profe.id, true);
      for (const { id, viejo } of [EMOTES.find((e) => e.id === 'piedra'), EMOTES.find((e) => e.id === 'sueno')]) assert.deepEqual(await yes(profe, { em: id }), sent('p1', viejo, { em: id }));
      give(srv, leo, 'sueno');
      assert.equal((await yes(leo, { em: 'sueno' })).em, 'sueno', 'en la espera se puede');
      const playing = await room('play');
      give(srv, playing[1], 'sueno', 'fiesta');
      await no(playing[1], { em: 'sueno' }, 'emote_wait');                                                   // en partida diría «date prisa»
      for (const em of ['fiesta', 'fiesta', 'animo', 'hola']) await yes(playing[1], { em });                 // la fiesta solo se cuenta al terminar
    });

    it('chocar: contesta quien quiera, una vez cada cual, y se reparte con los dos', async () => {
      const [ana, leo, eva] = await room();
      await no(leo, { em: 'choca', to: 'p1' }, 'emote_late');                                                // nadie ha levantado la mano
      await yes(ana, { em: 'choca' });
      for (const who of [ana, leo, eva]) await heard(family, who);
      const both = sent('p2', 0, { em: 'chocados', with: 'p1' });
      assert.deepEqual(await yes(leo, { ...family.old('emote', 0), em: 'choca', to: 'p1' }), both);
      for (const who of [ana, eva]) assert.deepEqual(await heard(family, who), [both]);
      await no(leo, { em: 'choca', to: 'p1' }, 'emote_late');                                                // dos veces, no
      assert.deepEqual(await yes(eva, { em: 'choca', to: 'p1' }), sent('p3', 0, { em: 'chocados', with: 'p1' }));
      await no(ana, { em: 'choca', to: 'p1' }, 'emote_late');                                                // consigo misma, tampoco
      await no(ana, { em: 'choca', to: 'p2' }, 'emote_late');                                                // Leo no la ha levantado
      await no(ana, { em: 'choca', to: 'p9' }, 'emote_late');
      for (const to of [1, '', 'p1'.repeat(5)]) await no(leo, { em: 'choca', to }, 'validation');
      await no(leo, { em: 'chocados' }, 'emote_locked');                                                     // el choque solo lo hace el servidor
      assert.deepEqual(await yes(leo, { em: 'animo', to: 'p1' }), sent('p2', 6, { em: 'animo' }), 'los demás no se contestan');
    });

    it('chocar: hay 12 segundos, y no hace falta tenerlo; el 👍 de una pestaña anterior es un 👍 y nada más', async () => {
      const [ana, leo, eva] = await room();
      try {
        await yes(ana, { em: 'choca' });
        srv.advanceTime(EMOTE_TIMES.highFiveMs - 3000);
        await yes(leo, { em: 'choca', to: 'p1' });
        srv.advanceTime(3000);
        await no(eva, { em: 'choca', to: 'p1' }, 'emote_late');
        await yes(ana, family.old('emote', 0));
        await no(eva, { em: 'choca', to: 'p1' }, 'emote_late');
        await yes(ana, { em: 'choca' });
        await yes(ana, family.old('emote', 3));                                                              // otro después: la mano sigue valiendo hasta que se acaba el rato
        srv.services.emotes.setDrawn(DRAWN_EMOTES.map((e) => (e.id === 'choca' ? { ...e, obtain: ['tienda', 100] } : e)));
        await no(leo, { em: 'choca' }, 'emote_locked');
        assert.deepEqual(await yes(leo, { em: 'choca', to: 'p1' }), sent('p2', 0, { em: 'chocados', with: 'p1' }));
        await yes(eva, { em: 'choca', to: 'p1' });
      } finally { srv.services.emotes.setDrawn(DRAWN_EMOTES); srv.resetClock(); }
    });

    it('«Emotes y frases en las partidas», apagado en el Panel: ni emotes ni frases, y al encenderlo vuelven', async () => {
      const [ana, leo] = await room(), { control } = srv.services, isOn = control.isEmotesOn;
      control.isEmotesOn = () => false;
      try {
        for (const msg of [{ em: 'hola' }, { em: 'risa' }, family.old('emote', 1), family.old('phrase', 0)]) assert.equal((await no(ana, msg, 'emotes_off')).message, 'Ahora los emotes y las frases están apagados.');
      } finally { control.isEmotesOn = isOn; }
      assert.deepEqual(await heard(family, leo), []);
      await yes(ana, { em: 'hola' });
    });
  });

  describe(`${name}: para no cansar`, () => {
    let srv;
    before(async () => { srv = await family.start({ rateLimits: true }); });
    after(() => srv?.close());
    const slow = async (who, msg) => { const { message, details } = await no(who, msg, 'rate_limited'); assert.match(message, /^¡Cuántos (emotes|gestos)! Espera un momento\.$/); assert.ok(details.retryAfterSeconds >= 1); return details; };

    it('uno cada 4 segundos y el mismo cada 10, cada persona lo suyo; contestar a un choque no espera', async () => {
      const [ana, leo] = await family.people(srv, 2);
      await family.open(srv, [ana, leo]);
      await yes(ana, { em: 'choca' });
      const { retryAfterMs } = await slow(ana, { em: 'ostras' });
      assert.ok(retryAfterMs > 0 && retryAfterMs <= EMOTE_TIMES.everyMs, `faltan ${retryAfterMs} ms`);
      await yes(leo, { em: 'hola' });
      await yes(leo, { em: 'choca', to: 'p1' });
      await slow(leo, { em: 'ostras' });
      srv.advanceTime(EMOTE_TIMES.everyMs - 500);                   // la pantalla espera los 4 segundos: medio de cortesía, por la red
      await slow(ana, { em: 'choca' });                             // el mismo, no
      await yes(ana, { em: 'ostras' });
      srv.advanceTime(EMOTE_TIMES.sameMs - EMOTE_TIMES.everyMs);
      await yes(ana, { em: 'choca' });
    });
    it('dentro de los 5 cada 10 segundos de siempre, contando frases; los que no salen no gastan', async () => {
      const [ana, leo] = await family.people(srv, 2);
      await family.open(srv, [ana, leo]);
      for (let i = 0; i < 6; i += 1) await no(ana, { em: 'risa' }, 'emote_locked');
      await yes(ana, { em: 'hola' });
      for (let i = 0; i < 6; i += 1) await slow(ana, { em: 'ostras' });
      for (let i = 0; i < 3; i += 1) await yes(ana, family.old('phrase', i));
      await yes(ana, family.old('emote', 1));                       // una pestaña anterior no tiene los frenos nuevos
      for (const msg of [family.old('phrase', 0), { em: 'encanta' }]) await slow(ana, msg);
      await yes(leo, { em: 'choca' });
      await slow(ana, { em: 'choca', to: 'p2' });                   // contestar también cuenta para los 5
      srv.advanceTime(10_000);
      await yes(ana, { em: 'encanta' });
      assert.equal((await heard(family, leo)).filter((msg) => msg[family.from] === 'p1').length, 6);
    });
  });

  describe(`${name}: «No ver sus emotes»`, () => {
    let srv, code, ana, leo, eva;
    const servers = [], dir = mkdtempSync(join(tmpdir(), 'tg-emotes-'));
    const start = async () => { srv = await family.start({ config: { DATA_DIR: dir } }); servers.push(srv); };
    before(async () => { await start(); [ana, leo, eva] = await family.people(srv, 3); code = await family.open(srv, [ana, leo, eva]); });
    after(async () => { for (const one of servers) await one.close(); rmSync(dir, { recursive: true, force: true }); });
    /** Lo pide y mira lo que queda apuntado: en Clásicos llega con la mesa siguiente; en las demás, contestando. */
    const mute = async (who, id, on, left) => { const reply = await yes(who, family.mute(id, on)); if (reply.t === family.room) assert.deepEqual(reply.you.muted, left); return who; };
    const names = async (who) => (await heard(family, who)).map((msg) => `${msg[family.from]}:${msg.em ?? '-'}`);

    it('a quien lo pide no le llegan sus emotes ni sus frases; a los demás, sí, y la otra persona no nota nada', async () => {
      for (const who of [ana, leo, eva]) await heard(family, who);
      const before = leo.ws.messages.length;
      await mute(ana, 'p2', true, ['p2']);
      assert.deepEqual(await yes(leo, { em: 'hola' }), sent('p2', 1, { em: 'hola' }), 'a él le sale como siempre');
      await yes(leo, family.old('phrase', 0));
      await yes(leo, family.old('emote', 2));
      await yes(eva, { em: 'hola' });
      await yes(ana, { em: 'ostras' });
      assert.deepEqual([await names(ana), await names(eva), await names(leo)], [['p3:hola', 'p1:ostras'], ['p2:hola', 'p2:-', 'p2:-', 'p3:hola', 'p1:ostras'], ['p2:hola', 'p2:-', 'p2:-', 'p3:hola', 'p1:ostras']]);
      assert.ok(!JSON.stringify(leo.ws.messages.slice(before)).includes('"muted":["p'), 'ni una pista');
    });
    it('chocar: ni lo que manda ni con quien choca', async () => {
      await yes(eva, { em: 'choca' });
      await yes(leo, { em: 'choca', to: 'p3' });                       // Leo, a quien Ana no ve
      await yes(leo, { em: 'choca' });
      await yes(eva, { em: 'choca', to: 'p2' });                       // Eva, con Leo
      assert.deepEqual([await names(ana), await names(eva)], [['p3:choca'], ['p3:choca', 'p2:chocados', 'p2:choca', 'p3:chocados']]);
    });
    it('no se puede con una misma, con quien no está ni con cualquier cosa; y se puede volver a ver', async () => {
      const bad = async (msg, codes) => { const reply = await say(family, ana, msg); assert.ok(reply.t === 'error' && codes.includes(reply.code), JSON.stringify(reply)); };
      await bad(family.mute('p1', true), ['validation']);
      await bad(family.mute('p9', true), ['not_found', 'validation']);
      for (const msg of [family.mute(7, true), family.mute('p2', 'sí'), family.mute(undefined, true)]) await bad(msg, ['validation']);
      await mute(await mute(ana, 'p2', true, ['p2']), 'p3', true, ['p2', 'p3']);                   // repetirlo no lo apunta dos veces
      await mute(ana, 'p2', false, ['p3']);
      await heard(family, ana);
      await yes(leo, { em: 'aplauso' }); await yes(eva, { em: 'aplauso' });
      assert.deepEqual(await names(ana), ['p2:aplauso']);
      await mute(ana, 'p3', false, undefined);
      await yes(eva, { em: 'uf' });
      assert.deepEqual(await names(ana), ['p3:uf']);
    });
    it('quien se ha quejado de un mensaje suyo tampoco los ve (docs/CRUCIGRAMAS.md §12.1)', async () => {
      const { crosswordMessages } = srv.services, { isQuiet } = crosswordMessages;
      crosswordMessages.isQuiet = (from, to) => from === leo.id && to === ana.id;
      try {
        await heard(family, eva);
        await yes(leo, { em: 'encanta' }); await yes(ana, { em: 'encanta' });
        assert.deepEqual([await names(ana), await names(eva)], [['p1:encanta'], ['p2:encanta', 'p1:encanta']]);
        assert.deepEqual(you(family, ana).muted ?? [], [], 'y no sale como «No ver sus emotes»: no lo ha pedido aquí');
      } finally { crosswordMessages.isQuiet = isQuiet; }
    });
    it('sigue puesto si quien lo pide sale y vuelve a entrar, y si coinciden en otra sala; dura un día, o hasta que lo quite', async () => {
      const [mia, hugo] = await family.people(srv, 2), first = await family.open(srv, [mia, hugo]);
      const now = async () => { await heard(family, mia); await yes(hugo, { em: 'hola' }); return [(await names(mia)).length, you(family, mia).muted ?? []]; };
      const elsewhere = async () => { for (const who of [mia, hugo]) { await yes(who, { t: family.leave }); who.ws.drain(); } await family.open(srv, [hugo, mia]); };
      await mute(mia, 'p2', true, ['p2']);
      await yes(mia, { t: family.leave });
      await yes(mia, { t: family.join, code: first });
      assert.deepEqual([you(family, mia).id, await now()], ['p3', [0, ['p2']]]);
      await elsewhere();
      assert.deepEqual(await now(), [0, ['p1']]);
      assert.equal(you(family, hugo).muted?.length ?? 0, 0, 'Hugo sí ve los de Mía');
      try {
        srv.advanceTime(24 * 3_600_000);
        await elsewhere();
        assert.deepEqual(await now(), [1, []]);
        await mute(mia, 'p1', true, ['p1']);
        await mute(mia, 'p1', false, undefined);
        await elsewhere();
        assert.deepEqual(await now(), [1, []]);
      } finally { srv.resetClock(); }
    });
    it('sigue puesto si la otra persona sale y vuelve a entrar, y si el juego se actualiza; cómo acabó la última partida, también', async () => {
      await mute(ana, 'p2', true, ['p2']);
      await yes(leo, { t: family.leave });
      await yes(leo, { t: family.join, code });
      assert.equal(you(family, leo).id, 'p4', 'estrena sitio');
      await heard(family, ana);
      await yes(leo, { em: 'animo' }); await yes(eva, { em: 'choca' });
      assert.deepEqual([await names(ana), you(family, ana).muted], [['p3:choca'], ['p4']]);

      Object.assign(family.live(srv, code), { ended: { places: { [`u${ana.id}`]: 1, [`u${eva.id}`]: 2 }, partied: [`u${eva.id}`] } });
      const gone = [ana, leo, eva].map((who) => who.ws.closed);
      await srv.stop();
      await Promise.all(gone);
      await start();
      for (const who of [ana, leo, eva]) await back(family, srv, who);
      assert.deepEqual(you(family, ana).muted, ['p4']);
      assert.deepEqual([ana, leo, eva].map((who) => you(family, who).moment), [{ fase: 'espera', delante: true, fiestas: 1 }, { fase: 'espera', fiestas: 1 }, { fase: 'espera', fiestas: 0 }]);
      await yes(leo, { em: 'hola' }); await yes(leo, { em: 'choca', to: 'p3' }); await yes(eva, { em: 'ostras' });      // y la mano levantada, también
      assert.deepEqual([await names(ana), await names(eva)], [['p3:ostras'], ['p4:hola', 'p4:chocados', 'p3:ostras']]);
    });
  });
}
