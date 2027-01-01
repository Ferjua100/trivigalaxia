// Torres · la operación: ocupa el sitio de las cartas, nunca el campo. Cuatro respuestas, con clic o con las teclas 1 a 4.
//
//   const op = crearOperacion({ preguntas, sonar })                 op.el: donde va
//   await op.preguntar({ motivo, carta, titulo })  → { bien, cerrada }     bien: true | false | null (no ha podido salir: no cuenta)
//   op.paso(dt)       el reloj, en segundos: lo mueve el bucle de la batalla, y así se para con ella
//   op.tecla(e)       true si la tecla era suya         op.ajusta()   que la cuenta quepa en su sitio         op.soltar()
import { h, icono } from './dom.js';

const ESPERA_MS = 2000, VER = { bien: 1.1, mal: 6 };
const conPrisa = (promesa) => { let t; return Promise.race([promesa, new Promise((_, no) => { t = setTimeout(() => no(new Error('la operación no llega')), ESPERA_MS); })]).finally(() => clearTimeout(t)); };

export function crearOperacion({ preguntas, sonar }) {
  const titulo = h('p.tp-op__titulo'), cuenta = h('p.tp-op__cuenta', { tabindex: '-1' }), barra = h('i'), reloj = h('div.tp-op__reloj', { 'aria-hidden': 'true' }, barra);
  const respuestas = h('div.tp-op__respuestas', { role: 'group', aria: { label: 'Respuestas' } }), final = h('div.tp-op__final', { role: 'status' });
  const el = h('section.tp-op', { hidden: true, aria: { label: 'Operación' } }, titulo, cuenta, reloj, respuestas, final);
  let turno = 0, fase = null, quedan = 0, total = 1, elegir = null, cerrar = null, viendo = 0;

  /** La cuenta, siempre en una línea y entera: con la letra fácil o la grande se encoge lo que haga falta. */
  function ajusta() {
    cuenta.style.fontSize = '';
    for (let i = 0; i < 4 && cuenta.scrollWidth > cuenta.clientWidth; i++) cuenta.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(cuenta).fontSize) * cuenta.clientWidth / cuenta.scrollWidth) - 1}px`;
  }
  function terminar() { if (!cerrar) return; const c = cerrar; cerrar = null; fase = null; el.hidden = true; c(); }
  async function preguntar({ motivo, carta, titulo: texto }) {
    const este = ++turno, cerrada = new Promise((si) => { cerrar = si; }), nada = { bien: null, cerrada };
    titulo.textContent = texto; cuenta.textContent = '…'; respuestas.replaceChildren(); final.replaceChildren(); reloj.classList.remove('es-poco'); barra.style.transform = 'scaleX(1)';
    delete el.dataset.fin; el.hidden = false; fase = 'espera';
    try {
      const p = await conPrisa(preguntas.pedir({ motivo, carta }));
      if (este !== turno) return nada;
      cuenta.textContent = `${p.texto}${/^\p{L}/u.test(p.texto) ? '' : ' ='}`; cuenta.classList.toggle('es-larga', p.texto.length > 11); ajusta();
      const botones = p.opciones.map((valor, i) => h('button.tp-op__opcion', { type: 'button', dataset: { valor, tecla: i + 1 }, onclick: () => elegir?.(valor) }, h('kbd', { 'aria-hidden': 'true' }, i + 1), h('b', valor)));
      respuestas.replaceChildren(...botones); cuenta.focus({ preventScroll: true });
      total = quedan = Math.max(3, Number(p.segundos) || 20); fase = 'contesta';
      const valor = await new Promise((si) => { elegir = si; });
      elegir = null;
      if (este !== turno) return nada;
      fase = 'corrige'; for (const b of botones) b.disabled = true;
      const r = await conPrisa(preguntas.contestar(p.id, valor));
      if (este !== turno) return nada;
      for (const b of botones) { const v = b.dataset.valor; if (v === String(r.resultado)) b.classList.add('es-buena'); else if (v === String(valor)) b.classList.add('es-mala'); else b.classList.add('es-otra'); }
      el.dataset.fin = r.bien ? 'bien' : 'mal'; sonar(r.bien ? 'correct' : 'wrong');
      const seguir = r.bien ? null : h('button.tp-boton', { type: 'button', onclick: terminar }, 'Seguir');
      final.replaceChildren(h('p', icono(r.bien ? 'bien' : 'mal'), h('b', r.bien ? (motivo === 'poder' ? '¡Bien! Lanza su poder.' : '¡Bien! Sale con mucha más fuerza.') : `${valor == null ? 'Se acabó el tiempo. ' : ''}Era ${r.resultado}. ${motivo === 'poder' ? 'Esta vez el poder no sale.' : 'Sale con su fuerza de siempre.'}`)),
        ...(r.bien ? [] : [r.truco ? h('p.tp-op__truco', r.truco) : null, seguir].filter(Boolean)));
      seguir?.focus({ preventScroll: true }); ajusta();
      viendo = r.bien ? VER.bien : VER.mal; fase = 'fin';
      return { bien: r.bien, cerrada };
    } catch (error) {
      if (este === turno) { console.warn('[torres] operación:', error.message); terminar(); }
      return nada;
    }
  }
  return {
    el, preguntar, ajusta,
    get abierta() { return !!cerrar; },
    paso(dt) {
      if (fase === 'contesta') {
        quedan -= dt; barra.style.transform = `scaleX(${Math.max(0, quedan / total).toFixed(3)})`; reloj.classList.toggle('es-poco', quedan < 5);
        if (quedan <= 0) elegir?.(null);
      } else if (fase === 'fin' && (viendo -= dt) <= 0) terminar();
    },
    tecla(e) {
      if (!cerrar) return false;
      const botones = [...respuestas.children], n = Number(e.key), aqui = botones.indexOf(document.activeElement), paso = { ArrowRight: 1, ArrowDown: 2, ArrowLeft: -1, ArrowUp: -2 }[e.key];
      if (fase === 'contesta' && n >= 1 && n <= botones.length) { if (!e.repeat) botones[n - 1].click(); return true; }
      if (fase === 'contesta' && paso) { botones[aqui < 0 ? 0 : (aqui + paso + botones.length) % botones.length].focus(); return true; }
      if (!['Enter', ' '].includes(e.key)) return e.repeat;
      if (e.repeat) return true;                                          // la tecla con la que se colocó la carta, aún pulsada, no contesta
      if (document.activeElement?.closest('button')) return false;        // Intro sobre un botón («Salir», una respuesta) es de ese botón
      if (el.dataset.fin === 'mal') terminar();
      return true;
    },
    cancelar() { turno++; elegir?.(null); terminar(); },
    soltar() { this.cancelar(); el.remove(); },
  };
}
