// TriviGalaxia — OPERATION ROYALE · #/torres: el juego original, tal cual, en un marco (docs/ROYALE.md §3).
//
// El marco es de esta misma página (`srcdoc`): hereda su CSP y el juego no necesita ninguna excepción. Al quitarlo se va todo: el combate, los dibujos, la música.
// Su menú, su tutorial y sus pantallas son los suyos. De la web: la cuenta, la partida guardada (core/royale-partida.js), el volumen, el interruptor del profe y volver al mapa.
//
// Con el juego apagado por el profe no se entra; la batalla que ya está en marcha termina (IN_PLAY, en core/games.js).
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, EmptyState, Spinner, confirmDialog, toast } from '/js/ui/index.js';
import { blockedText, gameAvailable, noticesReady } from '/js/core/games.js';
import { abrir, ponClase } from '/js/core/royale-partida.js';
import { vigilaCarga } from '/js/core/carga-de-juego.js';
import { resultadoPuesto } from '/js/online/global.js';
import { roomClient } from '/js/online/room-client.js';
import { onControl } from '/js/core/control.js';
import { PREF_DEFAULTS } from '/js/core/store.js';
import { icon } from '/js/art/index.js';
import { starfield } from '/js/fx/starfield.js';
import { pantallaCompleta } from '/js/ui/pantalla-completa.js';
import { VIEWS_VERSION } from '/shared/version.js';
import { CONTRATO, PAQUETE, ROYALE, ROYALE_NAME } from '/shared/royale/contrato.js';
import { CANAL } from '/shared/royale/linea.js';

/** Un sonido de la web de 0 a 1: apagado, nada; como viene de serie o más alto, el juego suena como en origen; más bajo, baja con él. */
const volumenes = (p) => { const de = (si, v, serie) => (si ? Math.min(1, v / (serie || 1)) : 0); return { efectos: de(p.sfxOn, p.sfxVolume, PREF_DEFAULTS.sfxVolume), musica: de(p.musicOn, p.musicVolume, PREF_DEFAULTS.musicVolume) }; };
/** La página del juego: el cuerpo de su index.html. Con `base`, sus 'assets/…' salen de donde están los dibujos. */
const pagina = () => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${ROYALE_NAME}</title><base href="${location.origin}${PAQUETE.fijo}">
<link rel="stylesheet" href="${PAQUETE.estilos}?v=${VIEWS_VERSION}"></head><body>
<div id="loading"><div class="loading-logo">${ROYALE_NAME.replace(' ', '<br><span>')}</span></div><div class="loading-spinner"></div><div class="loading-text">Preparando el reino…</div></div>
<div id="app"></div><div id="modal-layer"></div><div id="toast-layer"></div><script src="${PAQUETE.programa}?v=${VIEWS_VERSION}"></script></body></html>`;

/** Un combate en marcha: salir pregunta, y con el juego apagado por el profe se deja acabar, hasta su pantalla de premios. */
const COMBATE = new Set(['battle', 'touchdownBattle', 'onlineBattle', 'duoBattle']), FINAL = new Set(['results', 'touchdownResults']);
/** Llevan sus secciones en una columna a la izquierda: el botón del mapa, debajo. */
const EN_COLUMNA = new Set(['online', 'clan']);

export default async function royale(ctx) {
  await Promise.race([Promise.all(['/css/pantalla-completa.css', '/css/views/royale.css'].map(useCss)), new Promise((r) => { setTimeout(r, 8000); })]);      // si los estilos no contestan, mejor feo que nada
  if (!noticesReady()) await ctx.session.refresh();
  let saliendo = false;
  /** Salir a propósito: la guarda no lo toma por un «Atrás». */
  const alMapa = () => { saliendo = true; return ctx.navigate('/juegos', { replace: true }).finally(() => { saliendo = false; }); };
  if (!gameAvailable(ROYALE)) { toast(blockedText(ROYALE), { type: 'info', id: 'juego-apagado', duration: 6000 }); alMapa(); return h('div'); }

  // el juego ya se coloca solo de pie y tumbado: no se gira ni se le quita sitio. El botón va en el hueco de arriba de su inicio, y en lo demás no está: taparía
  const pantalla = pantallaCompleta(ctx, { gira: false, alCambiar: () => marco?.contentWindow?.focus() }), zona = h('div.pc__juego'), el = h('section.view--full.pc.royale', zona), app = document.getElementById('app'), yo = ctx.session.me, antes = history.state?.from ?? null;
  let bajando = null, partida = null, mando = null, marco = null, escena = null, turno = 0, dicho = false, aprendido = false;
  /** Quien llega desde la tienda de la web (?abrir=tienda) vuelve a ella. */
  const deLaTienda = ctx.query?.abrir === 'tienda', aLaTienda = () => ctx.navigate(`/tienda?juego=${ROYALE}`, { replace: true });
  const tienda = h('button.royale__mapa.royale__tienda', { type: 'button', hidden: true, dataset: { act: 'tienda' }, onClick: aLaTienda }, icon('tienda'), h('span', 'Otras tiendas'));
  const volver = h('button.royale__mapa', { type: 'button', dataset: { act: 'mapa' }, onClick: alMapa }, icon('juegos'), h('span', 'Volver al mapa'));      // a un lado, donde en Birds: siempre menos en un combate. Donde no cabe (CSS), el del inicio del juego

  const botones = (label) => h('div.royale__botones', Button({ label: 'Volver al mapa', icon: 'flecha-atras', variant: 'secondary', dataset: { act: 'volver' }, onClick: alMapa }),
    Button({ label, icon: 'recargar', dataset: { act: 'otra-vez' }, attrs: { 'data-autofocus': '' }, onClick: () => empezar() }));
  const carga = vigilaCarga(ctx, { clase: 'royale', donde: () => zona, botones, alSeguir: () => marco?.contentWindow?.focus() });
  /** Una pantalla entera en vez del juego, con un botón para volver al mapa y otro para abrirlo. */
  function aviso(kind, title, text, label) {
    carga.espera(false); mount(zona, h('div.royale__aviso', { role: 'alert' }, EmptyState({ kind, size: 170, title, text, action: botones(label) })));
    el.querySelector('[data-autofocus]').focus({ preventScroll: true });
  }
  function fallo(error) {
    turno++; soltar();
    console.warn('[royale] no se ha podido abrir:', error);
    if (navigator.onLine === false || error?.isNetwork) aviso('conexion', 'No hay conexión', 'Comprueba el wifi y vuelve a probar.', 'Probar otra vez');
    else aviso('error', 'El juego no se ha podido abrir', 'Espera un momento y prueba otra vez. Si sigue igual, vuelve al mapa y díselo a tu profe.', 'Probar otra vez');
  }
  /** Sin abrirlo solo: al abrirse guarda, y dos ordenadores encendidos se echarían el uno al otro una y otra vez. */
  function pisada() { turno++; soltar(); aviso('generico', 'Has seguido en otro ordenador', 'Tu partida más nueva está guardada. Si quieres jugar aquí, se carga esa. Lo que hayas hecho en este ordenador sin conexión no cuenta.', 'Jugar aquí'); }
  /** Su profe ha puesto la partida a cero. Se dice una vez, esté jugando o llegue después: si no, no sabría por qué sale otra vez el tutorial. */
  function aCero() { dicho = true; turno++; soltar(); aviso('generico', '¡Empiezas de nuevo!', `Tu profe ha puesto a cero tu partida de ${ROYALE_NAME}. Tus monedas siguen siendo tuyas. Los premios de monedas que ya cobraste no se pagan otra vez.`, '¡A jugar!'); }
  function soltar() {
    carga.espera(false); bajando?.abort(); mando?.dejar(); mando = null; escena = null; pantalla.muestra(false); pantalla.quitaConsejo(); resultadoPuesto('royale', false);
    marco?.remove(); marco = null;
    const vieja = partida; partida = null;
    return vieja?.cerrar();
  }
  function apagado() {
    if (gameAvailable(ROYALE)) return false;
    toast(blockedText(ROYALE), { type: 'info', id: 'juego-apagado', duration: 6000 }); escena = null; alMapa();
    return true;
  }
  function enEscena(nueva) {
    const deDonde = escena; escena = nueva;
    pantalla.muestra(nueva === 'home');
    volver.hidden = COMBATE.has(nueva); volver.classList.toggle('en-inicio', nueva === 'home'); volver.classList.toggle('en-columna', EN_COLUMNA.has(nueva));
    if (nueva === 'home' && aprendido) pantalla.consejo(zona); else pantalla.quitaConsejo();
    tienda.hidden = !(deLaTienda && nueva === 'shop');
    resultadoPuesto('royale', !COMBATE.has(nueva));      // las invitaciones, en cualquier pantalla menos en un combate
    if (COMBATE.has(deDonde)) partida?.enviar();
    if (!(COMBATE.has(deDonde) && FINAL.has(nueva))) apagado();      // también al empezar otro combate: el que acaba, acaba
  }

  /** `ensena`: un profe quiere ver el tutorial, y se le abre una partida nueva, sin guardar. */
  async function empezar({ ensena = false } = {}) {
    const este = ++turno, sigue = () => este === turno && !ctx.signal.aborted;
    soltar(); volver.hidden = false; volver.classList.remove('es-fija', 'en-inicio'); let programa = false; bajando = new AbortController(); carga.espera(true); mount(zona, h('div.royale__aviso', { role: 'status' }, Spinner({ size: 64 }), h('p', 'Preparando tu partida…')), volver);
    try {
      const nueva = await carga.insiste(() => abrir(yo.id, {
        alGuardar: (r) => { if (r.cuenta) ctx.session.patch({ coins: r.cuenta.estado.saldo }); if (sigue()) mando?.contestado(r); },
        alPisar: (cero) => { if (sigue()) (cero ? aCero : pisada)(); },
        alFallar: (si) => { if (sigue()) toast(si ? 'No se está guardando: no hay conexión. Sigue jugando, que lo volvemos a intentar.' : 'Ya hay conexión: tu partida está guardada.', { type: si ? 'warn' : 'success', id: 'royale-guardar', duration: 6000 }); },
      }), sigue);
      if (!sigue()) return nueva.cerrar();
      partida = nueva; aprendido = !!nueva.texto && !!JSON.parse(nueva.texto).flags?.tutorialDone;      // con el tutorial delante, ningún consejo
      if (nueva.ademas.cero && !dicho) return aCero();
      await carga.programa([PAQUETE.estilos, PAQUETE.programa, PAQUETE.contenido], bajando.signal);      // después de la partida: a la vez, con la red lenta le quitaría el sitio
      if (!sigue()) return undefined;
      const profe = nueva.ademas.cuenta.estado.profe;      // lo dice el servidor: suya es la partida con todo abierto, que no se guarda
      marco = h('iframe.royale__marco', { title: ROYALE_NAME, tabindex: '0', allow: 'autoplay; fullscreen; clipboard-write' });
      marco.puente = {
        contrato: CONTRATO, version: VIEWS_VERSION, nombre: yo.username, profe, ensena, tutorial: () => { if (sigue()) empezar({ ensena: true }); }, partida: ensena ? null : nueva.texto ?? (nueva.ademas.nueva ? JSON.stringify(nueva.ademas.nueva) : null), clase: nueva.ademas.clase ?? null, volumen: volumenes(ctx.settings.all()),
        abrir: deLaTienda && !ensena ? 'tienda' : null, cuenta: nueva.ademas.cuenta ?? null, linea: nueva.ademas.linea ? { url: `${location.origin.replace(/^http/, 'ws')}/ws?canal=${CANAL}` } : null,      // las monedas: docs/ROYALE.md §6
        pruebas: !!window.__royalePruebas && ['localhost', '127.0.0.1'].includes(location.hostname),
        guardar: (texto) => { if (!profe) nueva.guardar(texto); }, enviar: () => nueva.enviar(),
        ponClase: (ajustes) => { ponClase(yo.id, ajustes).catch(() => { if (sigue()) toast.error('No se ha podido guardar lo que has puesto para tus clases. Vuelve a probar.', { id: 'royale-clase' }); }); },
        avanza: () => { programa = true; carga.avanza(); },
        listo: (m) => { if (!sigue()) return; carga.espera(false); mando = m; volver.classList.add('es-fija'); tapada(); marco.contentWindow.focus(); },
        escena: (cual) => { if (sigue()) enEscena(cual); },
        ocupada: (si) => { if (sigue()) volver.hidden = si || COMBATE.has(escena); },
        mapa: alMapa,
        recargar: () => { if (sigue()) empezar(); },
        fallo: (error) => { if (sigue()) fallo(error); },
      };
      marco.srcdoc = pagina();
      marco.addEventListener('load', () => { if (sigue() && !programa) fallo(new Error('no ha llegado el programa')); });
      mount(zona, marco, volver, tienda, pantalla.barra);
    } catch (error) { if (sigue()) fallo(error); }
    return undefined;
  }

  ctx.setLeaveGuard(async ({ to }) => {
    if (!ctx.session.authed) return true;      // con la sesión caducada no hay nada que elegir
    // el «Atrás» del navegador, dentro del juego, es el del juego: cierra la ventana o vuelve a su pantalla de antes
    if (!saliendo && (to === antes || to === '/juegos') && tienda.hidden && !COMBATE.has(escena) && mando?.atras()) return false;
    if (!COMBATE.has(escena)) return true;
    return confirmDialog({ title: '¿Salir de la batalla?', message: 'Si sales ahora, cuenta como derrota. Todo lo demás está guardado.', confirmLabel: 'Salir', cancelLabel: 'Seguir jugando', focus: 'cancel', signal: ctx.signal });
  });
  // con cualquier ventana delante el juego se para: lo de debajo queda inerte (ui/modal.js, ui/rewards.js). Con la pestaña escondida, también
  function tapada() { const si = app.inert || document.hidden; mando?.pausar(si); if (!si) marco?.contentWindow?.focus(); }
  const mira = new MutationObserver(tapada); mira.observe(app, { attributes: true, attributeFilter: ['inert'] }); ctx.onCleanup(() => mira.disconnect());
  ctx.on(document, 'visibilitychange', tapada);
  ctx.on(window, 'pagehide', (e) => { if (!e.persisted) mando?.dejar(); });
  ctx.on(window, 'beforeunload', (e) => { if (COMBATE.has(escena)) { e.preventDefault(); e.returnValue = ''; } });
  ctx.onCleanup(ctx.settings.subscribe((todos) => mando?.volumen(volumenes(todos))));
  onControl(ctx, () => { if (!COMBATE.has(escena) && !FINAL.has(escena)) apagado(); });
  ctx.onCleanup(roomClient.on('royale_cero', () => { if (partida) aCero(); }));
  ctx.onCleanup(() => { turno++; soltar(); });
  ctx.music.stop();
  starfield.hold(true); ctx.onCleanup(() => starfield.hold(false));      // el juego lo tapa entero
  return { el, onShow: empezar };
}
