// Proceso aparte que prepara la copia de seguridad que descarga un profe. Lo lanza services/backup.js con fork(): SQLite
// trabaja de forma síncrona y, con una base de cientos de MB, dentro del servidor pararía el juego entero. Se usa un
// proceso y no un hilo porque a un hilo no se le puede cortar en mitad de una llamada a SQLite (el servidor no podría cerrarse).
//
//   fork(este archivo, [base de datos, archivo de destino])  →  un solo mensaje:
//     { ok: true, bytes, users }  |  { ok: false, reason, message, needed, free }
import { setPriority } from 'node:os';
import { dirname } from 'node:path';
import { makeCleanCopy, removeCopy } from './dbCopy.js';

const [source, target] = process.argv.slice(2);
process.umask(0o077);                                          // la copia solo la lee el usuario del juego
try { setPriority(10); } catch { /* el juego va primero, si el sistema deja decirlo */ }

let answer;
try {
  answer = { ok: true, ...makeCleanCopy({ source, target, dir: dirname(target) }) };
} catch (err) {
  answer = { ok: false, reason: err.reason ?? 'failed', message: err.message, needed: err.needed, free: err.free };
}
process.send(answer, (err) => {
  if (err) removeCopy(target);                                 // el servidor ya no está: nadie la va a recoger
  if (process.connected) process.disconnect();
});
