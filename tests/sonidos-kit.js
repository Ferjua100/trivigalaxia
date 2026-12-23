// Utilidades de los tests de las preguntas con sonido (tests/**/sonidos*.test.js). «alfa» lleva 40 de prueba (10 por dificultad,
// ruido:1 … ruido:40) y «oidos», casi todas con sonido: sirve para que toque una seguro.
import assert from 'node:assert/strict';
import { wavHeader } from '../server/lib/audio.js';
import { startTestServer } from './helpers.js';
import { TEST_SOUNDS } from './fixtures/packs.js';
import { publicDir } from './imagenes-kit.js';
import { ok, startGame } from './solo-kit.js';

export const SOUND_PACKS = [{ id: 'alfa', soundQuestions: true, formatQuestions: true }, { id: 'beta' }];
/** Lo que manda el cliente de ahora. */
export const NOW = Object.freeze({ formats: 1, sounds: 1 });

export async function startSoundServer(t, { start = startTestServer, packs = SOUND_PACKS, config, ...opts } = {}) {
  const srv = await start({ packs, config: { PUBLIC_DIR: publicDir(t), ...config }, ...opts });
  t.after(() => srv.close());
  return srv;
}

/** Las muestras de un pitido de `ms` milisegundos (o, con `level: 0`, de un silencio). */
export function samples(ms, level = 8000) {
  const data = Buffer.alloc(Math.round(ms * 16) * 2);
  for (let i = 0; i < data.length / 2; i++) data.writeInt16LE(Math.round(Math.sin(i / 5) * level), i * 2);
  return data;
}
/** Un WAV bueno: mono, 16 kHz, 16 bits. */
export const wav = (ms = 1000, level) => { const data = samples(ms, level); return Buffer.concat([wavHeader(data.length), data]); };

/** Nada de lo que ve un jugador antes de contestar dice qué suena. */
export function assertNoSound(body) {
  assert.doesNotMatch(JSON.stringify(body), /"(snd|say)":|ruido:|audio:|Suena el ruido/, 'ha viajado lo que se oye');
}

/** El `sound` de una vista es el de su pregunta. */
export function assertSound(srv, view, q = srv.services.questions.getQuestion(view.id)) {
  if (!q.snd) return assert.equal(view.sound, null);
  const { f, ms } = TEST_SOUNDS[q.snd];
  return assert.deepEqual(view.sound, { src: `/snd/q/${f}`, ms });
}

/** Hace que a ese jugador le toquen primero las preguntas que cumplan `want`: las demás, ya vistas. */
export function onlyFresh(srv, userId, want, packId = 'alfa') {
  srv.services.questions.markSeen(userId, srv.services.packs.get(packId).questions.filter((q) => !want(q)).map((q) => q.id));
}

/** Empieza una partida con una pregunta con sonido en juego (que cumpla `want`). */
export async function gameWithSound(srv, { want = () => true, difficulty = 1, ...body } = {}) {
  const player = await srv.registerUser();
  onlyFresh(srv, player.id, (q) => Boolean(q.snd) && want(q));
  const game = await startGame(player.client, { mode: 'classic', packIds: ['alfa'], difficulty, ...NOW, ...body });
  assert.ok(srv.services.questions.getQuestion(game.question.id).snd, `ha tocado ${game.question.id}`);
  return { ...player, ...game };
}

/** Enciende o apaga las preguntas con sonido en el Panel del profe. */
export const setSounds = (profe, on) => ok(profe.client.patch('/api/teacher/control', { sounds: on }));

export const upload = (who, body, type = 'audio/wav') => who.client.post('/api/custom-sounds', body, { headers: { 'content-type': type } });
export const uploadOk = async (who, body = wav(), type) => (await ok(upload(who, body, type))).sound;
