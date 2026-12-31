// Torres · lo que rodea al campo: marcador a un lado; cartas, energía y consejo al otro. En el móvil, arriba y abajo. Solo pinta; quien manda es partida.js.
//
//   const m = crearMesa({ content, nivel, salir, callar, poder })      m.raiz, m.canvas, m.cartas (4 botones), m.colgar(op.el)
//   m.pinta(estado, { elegida, operacion })                    en cada fotograma: solo toca lo que cambia
//   m.consejo(texto) · m.aviso(texto, ms, clase) · m.guia({ … } | null) · m.final(titulo, clase, mias, suyas)
import { h, icono, anima } from './dom.js';

const reloj = (t) => { const s = Math.max(0, Math.ceil(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const estrellas = () => h('span.tp-estrellas', { role: 'img' }, [0, 1, 2].map(() => icono('estrella')));
const encender = (el, n) => { [...el.children].forEach((x, i) => x.classList.toggle('es-si', i < n)); el.setAttribute('aria-label', `${n} de 3 estrellas`); };

export function crearMesa({ content, nivel, salir, callar, poder, luego }) {
  const defDe = (id) => content.cardsById[id], maxima = 10;
  const canvas = h('canvas.tp-lienzo', { tabindex: '0', role: 'application', aria: { label: 'Campo de batalla. Elige una carta con las teclas 1 a 4, mueve el sitio con las flechas y colócala con Intro.' } });
  const avisos = h('div.tp-avisos', { 'aria-live': 'polite' }), campo = h('div.tp-campo', canvas, avisos);

  const suyas = estrellas(), mias = estrellas(), hora = h('b'), horaTexto = h('span', 'Tiempo'), tiempo = h('div.tp-reloj', { role: 'timer' }, horaTexto, hora);
  const aciertos = h('b', '0'), puntos = h('span.tp-puntos', { 'aria-hidden': 'true' }, [0, 1, 2].map(() => h('i')));
  const sonido = callar && h('button.tp-boton.tp-sonido', { type: 'button', aria: { label: 'Sonido' }, onclick: () => callar(sonido.getAttribute('aria-pressed') !== 'true') });
  const racha = h('div.tp-racha', h('p', 'Operaciones bien: ', aciertos), h('p', puntos, h('span', 'Cada 3, energía de regalo')));
  const lado = h('aside.tp-lado',
    h('div.tp-mandos', h('button.tp-boton.tp-salir', { type: 'button', onclick: salir, aria: { label: 'Salir de la batalla' } }, icono('salir'), h('span', 'Salir')), sonido),
    h('div.tp-marcador',
      h('div.tp-bando.es-otro', h('strong', 'La máquina'), h('small', nivel), suyas), tiempo, h('div.tp-bando.es-mio', h('strong', 'Tú'), mias)),
    racha,
    h('p.tp-teclas', h('span', h('kbd', '1'), ' a ', h('kbd', '4'), ' carta'), h('span', h('kbd', '←'), h('kbd', '↑'), h('kbd', '↓'), h('kbd', '→'), ' mover'), h('span', h('kbd', 'Intro'), ' colocar')));

  const consejo = h('p.tp-consejo', { role: 'status' }), guia = h('div.tp-guia', { hidden: true, role: 'status' });
  const cartas = [0, 1, 2, 3].map((i) => h('button.tp-carta', { type: 'button', dataset: { hueco: i }, aria: { pressed: 'false' } }));
  const mano = h('div.tp-mano', { role: 'group', aria: { label: 'Tus cartas' } }, cartas);
  const siguiente = h('div.tp-siguiente', h('span', 'Siguiente'), h('div.tp-siguiente__carta')), poderes = h('div.tp-poderes');
  const cuanta = h('b', '0'), tramos = h('div.tp-energia__tramos', { 'aria-hidden': 'true' }, Array.from({ length: maxima }, () => h('i')));
  const energia = h('div.tp-energia', { role: 'img' }, h('span.tp-energia__n', icono('rayo'), cuanta), tramos);
  const jugar = h('div.tp-jugar', h('div.tp-diles', consejo, guia), mano, h('div.tp-extra', siguiente, poderes));
  const mesa = h('section.tp-mesa', jugar, energia);
  const raiz = h('div.tp', lado, campo, mesa);

  const dibujo = (d) => { const img = new Image(); img.alt = ''; img.decoding = 'async'; img.draggable = false; img.onerror = () => img.remove(); img.src = d.art; return img; };
  const nombre = (d) => h(`span.tp-carta__nombre${/\S{10}/.test(d.name) ? '.es-larga' : ''}`, d.name);
  function ponCarta(boton, d) {
    boton.replaceChildren(...(d ? [h('span.tp-carta__dibujo', dibujo(d)), h('span.tp-carta__falta'), h('span.tp-carta__precio', icono('rayo'), h('b', d.cost)), ...(d.mathGate ? [h('span.tp-carta__op', icono('operacion'))] : []), nombre(d), h('kbd', { 'aria-hidden': 'true' }, Number(boton.dataset.hueco) + 1)] : []));
    boton.setAttribute('aria-label', d ? `${d.name}. Cuesta ${d.cost} de energía${d.mathGate ? '. Trae una operación' : ''}` : 'Hueco vacío');
    anima(boton, 'es-nueva');
  }

  const ya = { mano: [], siguiente: null, energia: -1, hora: '', estrellas: [-1, -1], consejo: null }, botones = new Map();
  function pinta(st, { elegida, conOperacion }) {
    const p = st.players[0];
    cartas.forEach((b, i) => {
      const id = p.hand[i] ?? null, d = id && defDe(id);
      if (ya.mano[i] !== id) { ya.mano[i] = id; ponCarta(b, d); }
      if (!d) return;
      const falta = Math.max(0, 1 - p.elixir / d.cost);
      b.classList.toggle('es-cara', falta > 1e-6); b.classList.toggle('es-elegida', elegida === i); b.classList.toggle('es-lista', conOperacion && !!d.mathGate);
      b.style.setProperty('--falta', falta.toFixed(2)); if (b.getAttribute('aria-pressed') !== String(elegida === i)) b.setAttribute('aria-pressed', String(elegida === i));
    });
    const sig = p.queue[0] ?? null;
    if (ya.siguiente !== sig) { ya.siguiente = sig; siguiente.lastChild.replaceChildren(...(sig ? [dibujo(defDe(sig))] : [])); siguiente.lastChild.title = sig ? defDe(sig).name : ''; }
    const e = Math.floor(p.elixir * 10 + 1e-6) / 10;
    if (ya.energia !== e) {
      const entera = Math.floor(e); if (entera !== Math.floor(ya.energia)) { cuanta.textContent = entera; energia.setAttribute('aria-label', `${entera} de energía, de ${maxima}`); }
      ya.energia = e; [...tramos.children].forEach((t, i) => t.style.setProperty('--lleno', Math.min(1, Math.max(0, e - i)).toFixed(1)));
    }
    energia.classList.toggle('es-doble', !!(st.doubleElixir || st.overtime));
    const queda = st.overtime ? st.overtimeLeft : st.timeLeft, t = reloj(queda);
    if (ya.hora !== t) { ya.hora = t; hora.textContent = t; tiempo.classList.toggle('es-poco', queda <= 10); if (st.overtime) horaTexto.textContent = 'Tiempo extra'; }
    [[0, mias], [1, suyas]].forEach(([l, el]) => { const n = st.players[l].crowns; if (ya.estrellas[l] !== n) { if (ya.estrellas[l] >= 0) anima(el, 'es-otra'); ya.estrellas[l] = n; encender(el, n); } });
    pintaPoderes(st);
  }
  /** El botón de cada tropa que tiene un poder que se lanza a mano (tecla 5, el primero). */
  function pintaPoderes(st) {
    const vivos = new Set();
    for (const u of st.entities) {
      if (u.side !== 0 || !u.active || !u.alive || u.deployTimer > 0) continue;
      vivos.add(u.id); let b = botones.get(u.id);
      if (!b) { b = h('button.tp-poder', { type: 'button', onclick: () => poder(u) }, dibujo(defDe(u.defId) ?? u.def), h('span', h('b', u.active.def.label), h('small'))); botones.set(u.id, b); poderes.append(b); }
      const cd = Math.ceil(u.active.cd - 0.05), texto = cd > 0 ? `Listo en ${cd} s` : '¡Lánzalo!', s = b.querySelector('small');
      if (s.textContent !== texto) { s.textContent = texto; b.classList.toggle('es-listo', cd <= 0); b.disabled = cd > 0; }
    }
    for (const [id, b] of botones) if (!vivos.has(id)) { b.remove(); botones.delete(id); }
  }

  /** El consejo tiene un hueco fijo, para que las cartas no se muevan al elegir: si es largo, la letra encoge. */
  function encaja() { consejo.style.fontSize = ''; for (let i = 0; i < 6 && consejo.scrollHeight > consejo.clientHeight + 1; i++) consejo.style.fontSize = `${parseFloat(getComputedStyle(consejo).fontSize) * 0.93}px`; }

  return {
    raiz, abajo: mesa, canvas, cartas, pinta,
    colgar(el) { jugar.append(el); },
    pulsaPoder() { [...botones.values()].find((b) => !b.disabled)?.click(); },
    consejo(texto) { if (ya.consejo !== texto) { ya.consejo = texto; consejo.textContent = texto; encaja(); } },
    acierto(n) { aciertos.textContent = n; [...puntos.children].forEach((x, i) => x.classList.toggle('es-si', i < (n % 3 || (n ? 3 : 0)))); },
    faltaEnergia(i) { anima(energia, 'es-aviso'); if (cartas[i]) anima(cartas[i], 'es-no'); },
    aviso(texto, ms = 1600, clase = '') {
      avisos.querySelector('.tp-aviso')?.remove();
      const el = h('p.tp-aviso', texto); if (clase) el.classList.add(clase); avisos.append(el); luego(() => el.remove(), ms); return el;
    },
    /** La primera vez: una frase cada paso, en el sitio del consejo, con «Saltar». */
    guia(paso) {
      guia.hidden = !paso; consejo.hidden = !!paso; mano.classList.toggle('es-mira', paso?.mira === 'mano'); energia.classList.toggle('es-mira', paso?.mira === 'energia'); campo.classList.toggle('es-mira', paso?.mira === 'campo');
      guia.replaceChildren(...(paso ? [h('p', h('b', paso.texto)), h('button.tp-boton', { type: 'button', onclick: paso.pulsa }, paso.boton)] : []));
    },
    final(titulo, clase, yo, otro) {
      avisos.replaceChildren(); const a = estrellas(), b = estrellas(); encender(a, yo); encender(b, otro);
      avisos.append(h(`div.tp-final.${clase}`, h('b', titulo), h('p', h('span', 'Tú'), a), h('p', h('span', 'La máquina'), b)));
    },
    /** El botón de callar todo: solo si la vista lo quiere. */
    suena(si) { if (!sonido) return; sonido.replaceChildren(icono(si ? 'sonido' : 'callado')); sonido.setAttribute('aria-pressed', String(si)); sonido.title = si ? 'Quitar el sonido' : 'Poner el sonido'; },
    /** El campo, lo más grande que quepa: con todo a los lados si hay sitio; si no, arriba y abajo. Las cartas, lo que dejen el alto y el ancho: nunca pisan el campo. */
    reparte(ancho, alto) {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, pon = (n, v) => raiz.style.setProperty(n, `${v}px`);
      const anchoDe = (altura) => Math.round((altura - 8) / 32 * 18 + 12), entero = anchoDe(alto), sobra = ancho - entero, enano = alto < 26 * rem;      // enano: un móvil tumbado
      const [marcador, fijo, encima] = (enano ? [9, 7, 7.4] : [12.5, 10, 12.6]).map((n) => n * rem);      // lo menos para el marcador; lo que no son cartas, a lo ancho y a lo alto
      const aLosLados = sobra >= marcador + fijo + (enano ? 7 : 10) * rem;
      raiz.dataset.forma = aLosLados ? 'lados' : 'columna'; raiz.classList.toggle('es-bajo', alto < 34 * rem && aLosLados); raiz.classList.toggle('es-enano', enano && aLosLados);
      if (aLosLados) {
        const carta = Math.min(14.5 * rem, (alto - encima) / 2) * 0.75, derecha = Math.min(sobra - marcador, Math.max(sobra / 2, fijo + 2 * carta));
        pon('--campo-ancho', entero); pon('--campo-alto', alto); pon('--derecha', Math.floor(derecha)); pon('--ancha', Math.floor(Math.min(carta, (derecha - fijo) / 2)));
        raiz.classList.toggle('es-estrecho', sobra - derecha < 19 * rem);
        const sobran = [lado.lastChild, racha.lastChild, racha];      // con la letra grande puede no quedar sitio: se van por este orden
        for (const e of sobran) e.hidden = false; for (const e of sobran) if (lado.scrollHeight > lado.clientHeight + 1) e.hidden = true;
        return encaja();
      }
      pon('--campo-ancho', 0); pon('--campo-alto', 0);
      const libre = alto - lado.offsetHeight - mesa.offsetHeight, altura = Math.max(120, Math.min(libre, (ancho - 12) / 18 * 32 + 8));
      pon('--campo-ancho', Math.min(ancho, anchoDe(altura))); pon('--campo-alto', Math.floor(altura)); encaja();
    },
  };
}
