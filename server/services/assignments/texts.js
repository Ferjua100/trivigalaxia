// Preguntas mandadas, UNA vez aunque las tengan mil personas (tabla assignment_texts, docs/DEBERES.md §5). La clave es la huella de su
// contenido: volver a mandar la misma no ocupa nada. El cuerpo lleva la SOLUCIÓN: solo servidor.
import { createHash } from 'node:crypto';

/** Clave de un texto. @param {number|null} ownerId docente, si es de un paquete propio @param {string} body el JSON tal como se guarda */
export const keyOf = (ownerId, body) => createHash('sha256').update(`${ownerId ?? ''}|${body}`).digest('base64url').slice(0, 16);

/** Cada clave de texto que nombra un JSON guardado (content, picks): 16 letras de base64url entre comillas. */
const KEYS = /"([\w-]{16})"/g;
const SWEEP = 200;

export function createTexts(ctx) {
  const { db } = ctx;
  const sql = {
    read: db.prepare('SELECT key, body FROM assignment_texts WHERE key IN (SELECT value FROM json_each(?))'),
    keep: db.prepare('INSERT INTO assignment_texts (key, owner_id, media, body) VALUES (?, ?, ?, ?) ON CONFLICT (key) DO NOTHING'),
    owners: db.prepare('SELECT DISTINCT owner_id AS id FROM assignment_texts WHERE owner_id IS NOT NULL').pluck(),
    ofOwner: db.prepare('SELECT key FROM assignment_texts WHERE owner_id = ?').pluck(),
    used: db.prepare(`SELECT k.content AS doc FROM class_groups g JOIN assignments a ON a.group_id = g.id JOIN assignment_tasks k ON k.assignment_id = a.id AND k.kind IN ('questions', 'mistakes') WHERE g.teacher_id = @owner
      UNION ALL SELECT p.picks FROM class_groups g JOIN assignments a ON a.group_id = g.id JOIN assignment_people p ON p.assignment_id = a.id AND p.picks IS NOT NULL WHERE g.teacher_id = @owner`).pluck(),
    drop: db.prepare('DELETE FROM assignment_texts WHERE key = ?'),
  };
  /** Las que no nombra ningunos deberes de su docente se borran, de 200 en 200: cada trozo es una escritura corta. */
  function sweep() {
    let gone = 0;
    for (const owner of sql.owners.all()) {
      const unused = new Set(sql.ofOwner.all(owner));
      for (const doc of sql.used.iterate({ owner })) for (const [, key] of doc.matchAll(KEYS)) unused.delete(key);
      const list = [...unused];
      for (let i = 0; i < list.length; i += SWEEP) gone += ctx.tx(() => list.slice(i, i + SWEEP).reduce((n, key) => n + sql.drop.run(key).changes, 0));
    }
    return gone;
  }
  return {
    keyOf,
    /** Las preguntas de esas claves: Map clave → pregunta ya leída (con `real` y sin `d`: se pone al servir). Las que falten, no están. @param {string[]} keys */
    read: (keys) => new Map(sql.read.all(JSON.stringify(keys)).map(({ key, body }) => [key, JSON.parse(body)])),
    /** Guarda las que no estén. @param {Array<{ ownerId: number|null, question: object }>} list la pregunta, ya con `real` y sin `d` @returns {string[]} sus claves, en el mismo orden */
    keep: (list) => list.map(({ ownerId, question }) => {
      const body = JSON.stringify(question), key = keyOf(ownerId, body);
      sql.keep.run(key, ownerId, /"(?:foto|audio):/.test(body) ? 1 : 0, body);
      return key;
    }),
    /** Una vez al día: borra, por trozos, las que tienen dueño y ya no usa nadie. @returns {number} cuántas */
    sweep,
  };
}
