// QUIÉN ES cada uno y EN QUÉ CLASE entra (docs/ROYALE-EN-LINEA.md §6). Sale de la cuenta con la que se ha abierto la conexión, nunca de lo que diga el juego.
import { ROYALE } from '../../../shared/royale/contrato.js';
import { uidDe } from '../../../shared/royale/linea.js';

const LARGO = 12;      // el juego y sus reglas no admiten más

/** El nombre de la web, como lo admite el juego: letras, números y espacios, de 2 a 12. Una letra con un acento que el juego no conoce se queda sin él. */
export function aApodo(nombre) {
  const conocidas = nombre.normalize('NFC').replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]/gu, (letra) => letra.normalize('NFD').replace(/\p{M}/gu, ''));
  const apodo = conocidas.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+/g, ' ').trim().slice(0, LARGO).trim();
  return apodo.length >= 2 ? apodo : `${apodo || 'Alumno'} 1`;
}

/** @param {{ abierto: () => boolean }} linea */
export function creaIdentidad(ctx, { abierto }) {
  const sql = {
    gente: ctx.db.prepare('SELECT u.id, u.username FROM class_group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? ORDER BY m.joined_at, u.id'),
    profe: ctx.db.prepare('SELECT u.id, u.username FROM class_groups g JOIN users u ON u.id = g.teacher_id WHERE g.id = ?'),
  };
  /** Las clases en las que puede jugar: las suyas, si es profe; si no, en las que está. */
  const clasesDe = (user) => (user.isTeacher ? ctx.services.groups.list(user.id) : ctx.services.groups.ofStudent(user.id)).map(({ id, name }) => ({ id, nombre: name }));

  /** clase → uid → apodo: lo que ya se ha repartido. No cambia aunque se vaya otro que se llamaba igual: su pantalla escribe con el que le dimos al entrar. */
  const repartidos = new Map();

  return {
    /**
     * @param {number} userId @param {unknown} pedida el número de la clase que ha elegido
     * @returns {{ motivo: string, clases?: object[] } | { uid: string, userId: number, groupId: number, nombre: string, profe: boolean }}
     */
    quien(userId, pedida) {
      const user = ctx.services.users.getById(userId);
      if (!abierto()) return { motivo: 'cerrado' };
      if (!ctx.services.control.isModeOn(ROYALE)) return { motivo: 'apagado' };
      if (!user || user.onlinePermission === 'off') return { motivo: 'permiso' };
      const clases = clasesDe(user), clase = clases.find(({ id }) => id === pedida) ?? (clases.length === 1 ? clases[0] : null);
      if (!clases.length) return { motivo: 'sin-clase' };
      if (!clase) return { motivo: 'elige', clases };
      return { uid: uidDe(userId), userId, groupId: clase.id, nombre: clase.nombre, profe: Boolean(user.isTeacher), varias: clases.length > 1 };
    },

    /** ¿Puede seguir donde está? Tras cambiarle un adulto el permiso, sacarle de la clase o apagar el juego. */
    sigue(userId, groupId) {
      return this.quien(userId, groupId).groupId === groupId;
    },

    /** El apodo de cada uno en esa clase: uid → apodo. Dos que al recortarlos quedan iguales llevan un número. */
    apodos(groupId) {
      const antes = repartidos.get(groupId), gente = [sql.profe.get(groupId), ...sql.gente.all(groupId)].filter(Boolean), apodos = new Map();
      const vistos = new Set(gente.map(({ id }) => antes?.get(uidDe(id))?.toLowerCase()));
      for (const { id, username } of gente) {
        const base = aApodo(username);
        let apodo = antes?.get(uidDe(id)) ?? base;
        if (!antes?.has(uidDe(id))) for (let n = 2; vistos.has(apodo.toLowerCase()); n++) apodo = `${base.slice(0, LARGO - 1 - String(n).length).trim()} ${n}`;
        vistos.add(apodo.toLowerCase());
        apodos.set(uidDe(id), apodo);
      }
      repartidos.set(groupId, apodos);
      return apodos;
    },
    /** Los uid de toda la clase, con su profe. */
    clase: (groupId) => new Set([sql.profe.get(groupId), ...sql.gente.all(groupId)].filter(Boolean).map(({ id }) => uidDe(id))),
    /** El aula se ha cerrado: la próxima vez se reparten de nuevo. */
    olvida(groupId) { repartidos.delete(groupId); },
    profeDe: (groupId) => sql.profe.get(groupId)?.id ?? null,
  };
}
