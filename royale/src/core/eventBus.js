// EventBus: publish/subscribe desacoplado entre sistemas.
export function createEventBus() {
  const handlers = new Map();
  return {
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, new Set());
      handlers.get(evt).add(fn);
      return () => handlers.get(evt)?.delete(fn);
    },
    once(evt, fn) {
      const off = this.on(evt, (p) => { off(); fn(p); });
      return off;
    },
    off(evt, fn) { handlers.get(evt)?.delete(fn); },
    emit(evt, payload = {}) {
      const set = handlers.get(evt);
      if (set) for (const fn of [...set]) {
        try { fn(payload); } catch (e) { console.error(`[bus] handler error on ${evt}`, e); }
      }
      const any = handlers.get('*');
      if (any) for (const fn of [...any]) { try { fn({ evt, payload }); } catch (e) { console.error(e); } }
    },
  };
}
