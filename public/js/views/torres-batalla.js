// TriviGalaxia — TORRES · #/torres/batalla?mazo=…&campo=…&nivel=…: carga el paquete juntado (public/torres/) y monta la batalla (docs/TORRES.md §3 y §4).
//
// El paquete solo se baja aquí. Si no llega, no arranca o es de otra versión, se dice claro y siempre hay por dónde volver.
// Con el juego apagado por el profe no se empieza ninguna; la que ya está en marcha termina (IN_PLAY, en core/games.js).
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, EmptyState, NewVersion, Spinner, confirmDialog, toast } from '/js/ui/index.js';
import { blockedText, gameAvailable, gameHome, noticesReady } from '/js/core/games.js';
import { VIEWS_VERSION } from '/shared/version.js';
import { CAMPOS, CONTRATO, NIVELES, PAQUETE, TORRES, cursoDe, eleccion } from '/shared/torres/contrato.js';
import { resultadoPuesto } from '/js/online/global.js';
import { guideEl } from '/js/art/index.js';
import { estrellas } from './torres/dibujos.js';
import { aprende, yaSabe } from './torres/guardado.js';

const ESPERA_MS = 30_000, SABE_MS = 20_000;
let vuelta = 0;        // un import() que ha fallado se queda fallado en algunos navegadores: cada intento, con otra dirección
const seAcaba = (promesa, ms) => { let t; return Promise.race([promesa, new Promise((_, no) => { t = setTimeout(() => no(new Error('ha tardado demasiado')), ms); })]).finally(() => clearTimeout(t)); };
const traer = () => import(`${PAQUETE.programa}?v=${VIEWS_VERSION}${vuelta ? `&intento=${vuelta}` : ''}`);
const quieto = () => document.documentElement.classList.contains('reduce-motion');
const volumenes = (p) => ({ efectos: p.sfxOn ? p.sfxVolume : 0, musica: p.musicOn ? p.musicVolume : 0 });

export default async function torresBatalla(ctx) {
  await useCss('/css/views/torres.css');
  if (!noticesReady()) await ctx.session.refresh();
  const menu = () => ctx.navigate(gameAvailable(TORRES) ? '/torres' : '/inicio', { replace: true });
  if (!gameAvailable(TORRES)) { toast(blockedText(TORRES), { type: 'info', id: 'juego-apagado', duration: 6000 }); ctx.navigate(gameHome(), { replace: true }); return h('div'); }

  const elegido = eleccion(ctx.query), el = h('section.view--full.torres-pantalla'), yo = ctx.session.me?.id;
  let mando = null, jugando = false, turno = 0, reloj = 0;
  const app = document.getElementById('app'), avisar = (si) => resultadoPuesto('torres-batalla', si);      // las invitaciones, solo con el resultado puesto

  const cargando = () => mount(el, h('div.torres-aviso', { role: 'status' }, Spinner({ size: 64 }), h('p', 'Preparando la batalla…')));
  function fallo(error) {
    console.warn('[torres] no se ha podido abrir la batalla:', error);
    const sinRed = navigator.onLine === false;
    mount(el, h('div.torres-aviso', { role: 'alert' }, EmptyState({
      kind: sinRed ? 'conexion' : 'error', size: 170, title: sinRed ? 'No hay conexión' : 'La batalla no se ha podido abrir',
      text: sinRed ? 'Comprueba el wifi y vuelve a probar.' : 'Prueba otra vez. Si sigue igual, vuelve y díselo a tu profe.',
      action: h('div.torres-aviso__botones', Button({ label: 'Volver', icon: 'flecha-atras', variant: 'secondary', dataset: { act: 'volver' }, onClick: menu }),
        Button({ label: 'Probar otra vez', icon: 'recargar', dataset: { act: 'otra-vez' }, attrs: { 'data-autofocus': '' }, onClick: () => { vuelta++; empezar(); } })),
    })));
    el.querySelector('[data-autofocus]').focus({ preventScroll: true });
  }
  function soltar() {
    jugando = false; clearTimeout(reloj);
    const viejo = mando; mando = null;
    try { viejo?.desmontar(); } catch (e) { console.error('[torres] al desmontar', e); }
  }

  async function empezar() {
    const este = ++turno, sigue = () => este === turno && !ctx.signal.aborted;
    soltar(); avisar(false); cargando();
    const hueco = h('div.torres');
    try {
      const [paquete, estilos] = await seAcaba(Promise.all([traer(), useCss(`${PAQUETE.estilos}?v=${VIEWS_VERSION}`)]), ESPERA_MS);
      if (!sigue()) return;
      if (!estilos.isConnected) throw new Error('faltan los estilos');
      if (paquete.CONTRATO !== CONTRATO) { mount(el, NewVersion()); return; }
      mount(el, hueco);
      const nuevo = await seAcaba(paquete.montar(hueco, {
        ...elegido, curso: cursoDe(ctx.session.me?.grade), semilla: crypto.getRandomValues(new Uint32Array(1))[0],
        version: VIEWS_VERSION, sonido: volumenes(ctx.settings.all()), menosMovimiento: quieto(), explicar: !yaSabe(yo),
        alAcabar: (r) => { if (sigue()) acabar(r); }, alSalir: () => { if (sigue()) menu(); },
        alSonido: (si) => ctx.settings.set({ sfxOn: si, musicOn: si, ...(si && !ctx.settings.get('sfxVolume') && { sfxVolume: 0.5 }) }),
      }).then((m) => { if (!sigue()) m.desmontar(); return m; }), ESPERA_MS);
      if (!sigue()) return;
      mando = nuevo; jugando = true; if (app.inert) tapada();
      // con un rato de batalla ya se sabe jugar: la explicación no vuelve a salir, tampoco si se recarga o se cierra
      reloj = setTimeout(() => aprende(yo), SABE_MS);
    } catch (error) { if (sigue()) { turno++; fallo(error); } }
  }

  /** Lo justo: cómo ha quedado, los aciertos y otra. */
  function acabar(r) {
    soltar(); avisar(true);
    const { bien = 0, mal = 0 } = r?.preguntas ?? {}, puede = gameAvailable(TORRES), como = r?.resultado ?? 'fin';
    const titulo = { gana: '¡Has ganado!', pierde: 'Esta vez ha ganado la máquina', empate: '¡Empate!' }[como] ?? 'Fin de la batalla', de = (lista, id) => lista.find((x) => x.id === id).name;
    // con las mismas estrellas no se entiende quién gana si no se dice por qué
    const porVida = r?.motivo === 'towerHp' && { gana: 'Mismas estrellas, pero a tus torres les quedaba más vida.', pierde: 'Mismas estrellas, pero a sus torres les quedaba más vida.' }[como];
    const bando = (cls, nombre, n) => h(`div.torres-fin__bando.${cls}`, h('strong', nombre), estrellas(n));
    mount(el, h('div.torres-aviso', h('div.torres-fin', { dataset: { como } },
      guideEl({ size: 116, mood: como === 'gana' ? 'cheer' : 'happy' }),
      h('h1', titulo), h('p.torres-fin__donde', `${de(CAMPOS, elegido.campo)} · ${de(NIVELES, elegido.nivel)}`),
      h('p.sr-only', `Estrellas: tú ${r?.estrellas ?? 0}, la máquina ${r?.estrellasRival ?? 0}`),
      h('div.torres-fin__marcador', { 'aria-hidden': 'true' }, bando('es-mio', 'Tú', r?.estrellas ?? 0), bando('es-otro', 'La máquina', r?.estrellasRival ?? 0)),
      porVida ? h('p.torres-fin__vida', porVida) : null,
      h('p.torres-fin__aciertos', bien + mal ? `Has acertado ${bien} de ${bien + mal} operaciones.` : 'En esta batalla no ha salido ninguna operación.'), puede ? null : h('p', blockedText(TORRES)),
      h('div.torres-aviso__botones', Button({ label: 'Volver', icon: 'flecha-atras', variant: 'secondary', dataset: { act: 'volver' }, onClick: menu }),
        puede ? Button({ label: 'Otra vez', icon: 'recargar', dataset: { act: 'otra' }, onClick: empezar }) : null))));
    el.querySelector('.torres-aviso__botones .btn:last-child').focus({ preventScroll: true });
  }

  ctx.setLeaveGuard(async () => {
    if (!jugando) return true;
    return confirmDialog({ title: '¿Salir de la batalla?', message: 'Esta batalla se acaba y no se guarda.', confirmLabel: 'Salir', cancelLabel: 'Seguir jugando', focus: 'cancel', signal: ctx.signal });
  });
  // con cualquier ventana delante la batalla se para: lo de debajo queda inerte (ui/modal.js, ui/rewards.js)
  function tapada() { mando?.pausar(app.inert); }
  const mira = new MutationObserver(tapada); mira.observe(app, { attributes: true, attributeFilter: ['inert'] }); ctx.onCleanup(() => mira.disconnect());
  // recargar o cerrar pierde la batalla: el navegador lo pregunta (en el iPhone no lo hace)
  ctx.on(window, 'beforeunload', (e) => { if (jugando) { e.preventDefault(); e.returnValue = ''; } });
  ctx.onCleanup(ctx.settings.subscribe((todos) => mando?.ajustar({ sonido: volumenes(todos), menosMovimiento: quieto() })));
  ctx.onCleanup(() => { turno++; soltar(); avisar(false); });
  ctx.music.stop();
  cargando();
  return { el, onShow: empezar };
}
