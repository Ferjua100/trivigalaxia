// Puntos de extensión para que cada área se «apunte» al cargarse, sin tocar archivos ajenos:
//   - avisos/contadores de GET /api/me (recompensa diaria disponible, cofres, misiones reclamables...)
//   - tareas de cierre (temporizadores, salas...) para que el servidor y los tests terminen limpios.
// Los oyentes de eventos de juego se registran en ctx.services.events.on(...), no aquí.

export function createRegistry(log) {
  /** @type {Map<string, (user: object) => any>} */
  const meNotices = new Map();
  const closers = [];
  const lastClosers = [];
  /** Las ejecuta en orden inverso al de registro. El fallo de una no impide las demás. */
  async function run(list) {
    for (const fn of list.splice(0).reverse()) {
      try {
        await fn();
      } catch (err) {
        log.error('fallo al cerrar:', err);
      }
    }
  }

  return {
    /**
     * Añade una clave a `notices` de GET /api/me. `fn(user)` recibe el User interno (services.users.getById)
     * y devuelve un valor JSON pequeño: número (contador), booleano (hay algo disponible) u objeto breve.
     * Debe ser barata: se ejecuta en cada carga de la pantalla principal.
     */
    addMeNotice(key, fn) {
      if (typeof key !== 'string' || !key || typeof fn !== 'function') throw new TypeError('addMeNotice(key, fn)');
      if (meNotices.has(key)) throw new Error(`El aviso de /api/me «${key}» ya está registrado`);
      meNotices.set(key, fn);
    },

    /** Calcula todos los avisos. Un fallo en uno no rompe /api/me: vale null y se registra el error. */
    collectMeNotices(user) {
      const notices = {};
      for (const [key, fn] of meNotices) {
        try {
          notices[key] = fn(user) ?? null;
        } catch (err) {
          log.error(`aviso de /api/me «${key}» ha fallado:`, err);
          notices[key] = null;
        }
      }
      return notices;
    },

    /** Registra una función (puede ser async) que se ejecuta al cerrar el servidor. */
    onClose(fn) {
      closers.push(fn);
    },

    /** Lo último del cierre: ya no hay WebSockets ni HTTP (nadie puede jugar), y la base de datos sigue abierta. */
    onLastClose(fn) {
      lastClosers.push(fn);
    },

    runClosers: () => run(closers),
    runLastClosers: () => run(lastClosers),
  };
}
