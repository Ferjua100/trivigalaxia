// Store de la partida: única fuente de verdad del progreso del jugador.
export function createStore({ saveManager, bus, initial }) {
  let data = initial;
  let timer = null;
  const persist = async () => { timer = null; try { await saveManager.save(data); } catch (e) { console.error('Error guardando', e); } };
  return {
    get() { return data; },
    update(fn, { silent = false } = {}) {
      const r = fn(data);
      if (timer) clearTimeout(timer);
      timer = setTimeout(persist, 500);
      if (!silent) bus.emit('state:changed', {});
      return r;
    },
    async saveNow() { if (timer) clearTimeout(timer); await persist(); },
    async reset(content) { const { createDefaultSave } = await import('../persistence/saveManager.js'); data = createDefaultSave(content); await persist(); bus.emit('state:changed', {}); },
    /** [web] La cambia entera, dentro de una orden. */
    cambia(newData) { data = newData; bus.emit('state:changed', {}); },
    async replace(newData) { data = newData; await persist(); bus.emit('state:changed', {}); },
    saveManager,
  };
}
