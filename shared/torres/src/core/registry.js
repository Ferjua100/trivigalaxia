// Registro genérico para comportamientos extensibles (habilidades, modos, generadores, pantallas...).
export function createRegistry(kind) {
  const items = new Map();
  return {
    kind,
    register(id, impl) {
      if (items.has(id)) console.warn(`[registry:${kind}] overriding "${id}"`);
      items.set(id, impl);
      return impl;
    },
    get(id) { return items.get(id); },
    has(id) { return items.has(id); },
    require(id) {
      const it = items.get(id);
      if (!it) throw new Error(`[registry:${kind}] "${id}" no está registrado`);
      return it;
    },
    ids() { return [...items.keys()]; },
    entries() { return [...items.entries()]; },
  };
}
