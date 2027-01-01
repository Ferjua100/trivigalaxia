// Router de pantallas con historial simple y transiciones.
export function createRouter({ root, ctx, screens, onChange }) {
  let current = null; let currentId = null; let currentParams = {};
  const history = [];
  const router = {
    get current() { return currentId; },
    get params() { return currentParams; },
    has(id) { return screens.has(id); },
    async go(id, params = {}, { replace = false } = {}) {
      const screen = screens.get(id);
      if (!screen) { console.error(`Pantalla desconocida: ${id}`); return; }
      // Alias de pantallas antiguas (p. ej. 'decks' → Cartas › Mazos): { id, redirect(params) → { id, params } }.
      if (typeof screen.redirect === 'function') {
        const to = screen.redirect(params || {}) || {};
        if (to.id && to.id !== id) return this.go(to.id, to.params || {}, { replace });
      }
      if (current) { try { current.unmount?.(); } catch (e) { console.error(e); } if (!replace) history.push({ id: currentId, params: currentParams }); }
      root.innerHTML = '';
      const el = document.createElement('div');
      el.className = `screen screen-${id}`;
      el.dataset.screen = id;
      root.appendChild(el);
      current = screen; currentId = id; currentParams = params;
      onChange?.(screen, params);
      ctx.bus.emit('ui:navigate', { screen: id, params });
      try { await screen.mount(el, params, ctx); }
      catch (e) { console.error(`Error montando ${id}`, e); el.innerHTML = `<div class="panel error-panel"><h2>¡Ups!</h2><p>Algo ha fallado en esta pantalla.</p><button class="btn" data-home>Volver al inicio</button></div>`; el.querySelector('[data-home]').onclick = () => router.go('home', {}, { replace: true }); }
      requestAnimationFrame(() => el.classList.add('screen-in'));
    },
    back(fallback = 'home') {
      const prev = history.pop();
      if (prev) this.go(prev.id, prev.params, { replace: true });
      else this.go(fallback, {}, { replace: true });
    },
    /** Cambia los parámetros de la pantalla actual sin volver a montarla (p. ej. la pestaña interna de Cartas),
     *  para que «Atrás» y los enlaces profundos recuerden dónde estabas. Emite ui:navigate con `inPlace: true`. */
    setParams(params = {}) {
      if (!currentId) return;
      currentParams = params;
      ctx.bus.emit('ui:navigate', { screen: currentId, params, inPlace: true });
    },
    refresh() { if (currentId) this.go(currentId, currentParams, { replace: true }); },
  };
  // ---- Botón «Atrás» del navegador / gesto de volver de la tableta ----
  // [web] El historial lo lleva la página: antes de salir pregunta aquí. true: lo ha gastado el juego, que vuelve a la pantalla anterior.
  router.atras = () => {
    const ventanas = ctx.ui?.modal?.count || 0;
    // Hay una ventana abierta: Atrás la cierra (como Escape). Si no se deja cerrar (la bienvenida), se sale al mapa.
    if (ventanas > 0) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return ctx.ui.modal.count < ventanas;
    }
    // Una pregunta de mates flotante: Atrás equivale a cerrarla (si se puede cerrar), nunca a cambiar de pantalla debajo.
    if (document.querySelector('.mp-overlay:not(.closing)') && currentId !== 'battle') {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return true;
    }
    if (current?.blockBack || currentId === 'battle') return false;   // la página pregunta si se quiere dejar el combate
    const prev = history.pop();
    if (prev) router.go(prev.id, prev.params, { replace: true });
    else if (currentId !== 'home') router.go('home', {}, { replace: true });
    else return false;
    return true;
  };
  return router;
}
