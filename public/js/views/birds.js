// TriviGalaxia — MULTIPLICA BIRDS · #/birds: el juego, tal cual, en un marco (docs/BIRDS.md §3).
//
// El marco es de esta misma página (`srcdoc`): hereda su CSP y el juego no necesita ninguna excepción. Al quitarlo se va todo: el dibujo, la física, el sonido.
// Con el juego apagado por el profe no se entra; el nivel que ya está en marcha termina (IN_PLAY, en core/games.js).
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, EmptyState, Spinner, confirmDialog, toast } from '/js/ui/index.js';
import { blockedText, gameAvailable, noticesReady } from '/js/core/games.js';
import { abrir } from '/js/core/birds-partida.js';
import { resultadoPuesto } from '/js/online/global.js';
import { onControl } from '/js/core/control.js';
import { PREF_DEFAULTS } from '/js/core/store.js';
import { icon } from '/js/art/index.js';
import { starfield } from '/js/fx/starfield.js';
import { VIEWS_VERSION } from '/shared/version.js';
import { BIRDS, BIRDS_NAME, CONTRATO, PAQUETE } from '/shared/birds/contrato.js';

const ESPERA_MS = 60_000;
/** Un sonido de la web de 0 a 1: apagado, nada; como viene de serie o más alto, el juego suena como en origen; más bajo, baja con él. */
const volumenes = (p) => { const de = (si, v, serie) => (si ? Math.min(1, v / (serie || 1)) : 0); return { efectos: de(p.sfxOn, p.sfxVolume, PREF_DEFAULTS.sfxVolume), musica: de(p.musicOn, p.musicVolume, PREF_DEFAULTS.musicVolume) }; };
const pagina = () => `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${BIRDS_NAME}</title><base href="${location.origin}/birds/">
<link rel="stylesheet" href="${PAQUETE.estilos}?v=${VIEWS_VERSION}"></head><body>
<div id="splash"><div class="splash-title">MULTIPLICA<br>BIRDS</div><div class="splash-bar"><div class="splash-fill"></div></div><div class="splash-text">Cargando...</div></div>
<div id="game"></div><script src="${PAQUETE.motor}?v=${VIEWS_VERSION}"></script><script src="${PAQUETE.programa}?v=${VIEWS_VERSION}"></script></body></html>`;

export default async function birds(ctx) {
  await useCss('/css/views/birds.css');
  if (!noticesReady()) await ctx.session.refresh();
  const alMapa = () => ctx.navigate('/juegos', { replace: true });
  if (!gameAvailable(BIRDS)) { toast(blockedText(BIRDS), { type: 'info', id: 'juego-apagado', duration: 6000 }); alMapa(); return h('div'); }

  const el = h('section.view--full.birds'), app = document.getElementById('app'), yo = ctx.session.me;
  let partida = null, mando = null, marco = null, escena = null, turno = 0, reloj = 0;
  const volver = h('button.birds__mapa', { type: 'button', dataset: { act: 'mapa' }, onClick: alMapa }, icon('juegos'), h('span', 'Mapa'));
  const jugando = () => escena === 'Game';

  const cargando = () => mount(el, h('div.birds__aviso', { role: 'status' }, Spinner({ size: 64 }), h('p', 'Preparando tu partida…')), volver);
  /** Una pantalla entera en vez del juego, con un botón para volver al mapa y otro para abrirlo. */
  function aviso(kind, title, text, label) {
    mount(el, h('div.birds__aviso', { role: 'alert' }, EmptyState({
      kind, size: 170, title, text,
      action: h('div.birds__botones', Button({ label: 'Volver al mapa', icon: 'flecha-atras', variant: 'secondary', dataset: { act: 'volver' }, onClick: alMapa }),
        Button({ label, icon: 'recargar', dataset: { act: 'otra-vez' }, attrs: { 'data-autofocus': '' }, onClick: empezar })),
    })));
    el.querySelector('[data-autofocus]').focus({ preventScroll: true });
  }
  function fallo(error) {
    console.warn('[birds] no se ha podido abrir:', error);
    if (navigator.onLine === false || error?.isNetwork) aviso('conexion', 'No hay conexión', 'Comprueba el wifi y vuelve a probar.', 'Probar otra vez');
    else aviso('error', 'El juego no se ha podido abrir', 'Prueba otra vez. Si sigue igual, vuelve al mapa y díselo a tu profe.', 'Probar otra vez');
  }
  /** Sin abrirlo solo: al abrirse guarda, y dos ordenadores encendidos se echarían el uno al otro una y otra vez. */
  function pisada() { turno++; soltar(); aviso('generico', 'Has seguido en otro ordenador', 'Tu partida más nueva está guardada. Si quieres jugar aquí, se carga esa.', 'Jugar aquí'); }
  function soltar() {
    clearTimeout(reloj); mando = null; escena = null; resultadoPuesto('birds', false);
    marco?.remove(); marco = null;
    const vieja = partida; partida = null;
    return vieja?.cerrar();
  }

  /** El nivel y su final: con el juego apagado por el profe se dejan acabar. De ahí, a ninguna otra pantalla del juego. */
  const ACABANDO = new Set(['Game', 'Victory', 'Defeat']);
  function apagado() {
    if (gameAvailable(BIRDS)) return false;
    toast(blockedText(BIRDS), { type: 'info', id: 'juego-apagado', duration: 6000 }); alMapa();
    return true;
  }
  function enEscena(nueva) {
    const antes = escena; escena = nueva;
    // en el menú del juego se ve por dónde volver al mapa; en lo demás taparía sus propios botones
    volver.hidden = !(nueva === null || ['Boot', 'Preload', 'Menu'].includes(nueva));
    resultadoPuesto('birds', !!nueva && nueva !== 'Game');      // las invitaciones, en cualquier pantalla menos en un nivel
    if (antes === 'Game') partida?.enviar();
    if (nueva && nueva !== antes && !(antes === 'Game' && ACABANDO.has(nueva))) apagado();
  }

  async function empezar() {
    const este = ++turno, sigue = () => este === turno && !ctx.signal.aborted;
    soltar(); volver.hidden = false; cargando();
    try {
      const nueva = await abrir(yo.id, {
        alPisar: () => { if (sigue()) pisada(); },
        alFallar: (si) => { if (sigue()) toast(si ? 'No se está guardando: no hay conexión. Sigue jugando, que lo volvemos a intentar.' : 'Ya hay conexión: tu partida está guardada.', { type: si ? 'warn' : 'success', id: 'birds-guardar', duration: 6000 }); },
      });
      if (!sigue()) return nueva.cerrar();
      partida = nueva;
      marco = h('iframe.birds__marco', { title: BIRDS_NAME, tabindex: '0', allow: 'autoplay; fullscreen' });
      marco.puente = {
        contrato: CONTRATO, nombre: yo.username, partida: nueva.texto, volumen: volumenes(ctx.settings.all()),
        guardar: (texto) => nueva.guardar(texto),
        listo: (m) => { if (!sigue()) return; clearTimeout(reloj); mando = m; tapada(); marco.contentWindow.focus(); },
        escena: (cual) => { if (sigue()) enEscena(cual); },
      };
      marco.srcdoc = pagina();
      // si un archivo no llega, el juego no puede decirlo: se le acaba el tiempo
      reloj = setTimeout(() => { if (sigue() && !mando) { turno++; soltar(); fallo(new Error('ha tardado demasiado')); } }, ESPERA_MS);
      marco.addEventListener('load', () => { if (sigue() && !mando && marco) { turno++; soltar(); fallo(new Error('no ha llegado el programa')); } });
      mount(el, marco, volver);
    } catch (error) { if (sigue()) { turno++; fallo(error); } }
    return undefined;
  }

  ctx.setLeaveGuard(async () => {
    if (!jugando() || !ctx.session.authed) return true;      // con la sesión caducada no hay nada que elegir: lo ganado queda apuntado y se manda al volver a entrar
    return confirmDialog({ title: '¿Salir del nivel?', message: 'Este nivel no se guarda. Todo lo demás, sí.', confirmLabel: 'Salir', cancelLabel: 'Seguir jugando', focus: 'cancel', signal: ctx.signal });
  });
  // con cualquier ventana delante el juego se para: lo de debajo queda inerte (ui/modal.js, ui/rewards.js). Con la pestaña escondida, también
  function tapada() { const si = app.inert || document.hidden; mando?.pausar(si); if (!si) marco?.contentWindow?.focus(); }
  const mira = new MutationObserver(tapada); mira.observe(app, { attributes: true, attributeFilter: ['inert'] }); ctx.onCleanup(() => mira.disconnect());
  ctx.on(document, 'visibilitychange', tapada);
  ctx.on(window, 'beforeunload', (e) => { if (jugando()) { e.preventDefault(); e.returnValue = ''; } });
  ctx.onCleanup(ctx.settings.subscribe((todos) => mando?.volumen(volumenes(todos))));
  onControl(ctx, () => { if (!ACABANDO.has(escena)) apagado(); });
  ctx.onCleanup(() => { turno++; soltar(); });
  ctx.music.stop();
  starfield.hold(true); ctx.onCleanup(() => starfield.hold(false));      // el juego lo tapa entero
  cargando();
  return { el, onShow: empezar };
}
