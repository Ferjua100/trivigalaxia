// TriviGalaxia — MULTIPLICA BIRDS · #/birds: el juego, tal cual, en un marco (docs/BIRDS.md §3).
//
// El marco es de esta misma página (`srcdoc`): hereda su CSP y el juego no necesita ninguna excepción. Al quitarlo se va todo: el dibujo, la física, el sonido.
// Las monedas, los cofres, los adornos y las ayudas son de la cuenta: el juego dice qué ha pasado y pinta lo que le contestan (core/birds-cuenta.js, docs/BIRDS.md §6).
//
//   #/birds?abrir=vestir[&pajaro=red][&probar=hat_crown,acc_scarf] · ?abrir=album · ?abrir=cofres      entra por esa pantalla del juego
//
// Con el juego apagado por el profe no se entra; el nivel que ya está en marcha termina (IN_PLAY, en core/games.js).
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, EmptyState, Spinner, confirmDialog, toast } from '/js/ui/index.js';
import { blockedText, gameAvailable, noticesReady } from '/js/core/games.js';
import { abrir } from '/js/core/birds-partida.js';
import { entrar } from '/js/core/birds-cuenta.js';
import { guarda, junta } from '/js/views/dibuja/premios.js';
import { resultadoPuesto } from '/js/online/global.js';
import { onControl } from '/js/core/control.js';
import { PREF_DEFAULTS } from '/js/core/store.js';
import { icon } from '/js/art/index.js';
import { starfield } from '/js/fx/starfield.js';
import { pantallaCompleta } from '/js/ui/pantalla-completa.js';
import { VIEWS_VERSION } from '/shared/version.js';
import { bajador } from '/shared/birds/bajar.js';
import { BIRDS, BIRDS_NAME, CONTRATO, PAQUETE } from '/shared/birds/contrato.js';

/** Cuánto se aguanta una carga sin que llegue nada antes de decirlo. */
const PARADA_MS = 25_000;
/** Un sonido de la web de 0 a 1: apagado, nada; como viene de serie o más alto, el juego suena como en origen; más bajo, baja con él. */
const volumenes = (p) => { const de = (si, v, serie) => (si ? Math.min(1, v / (serie || 1)) : 0); return { efectos: de(p.sfxOn, p.sfxVolume, PREF_DEFAULTS.sfxVolume), musica: de(p.musicOn, p.musicVolume, PREF_DEFAULTS.musicVolume) }; };
const pagina = () => `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${BIRDS_NAME}</title><base href="${location.origin}/birds/">
<link rel="stylesheet" href="${PAQUETE.estilos}?v=${VIEWS_VERSION}"></head><body>
<div id="splash"><div class="splash-title">MULTIPLICA<br>BIRDS</div><div class="splash-bar"><div class="splash-fill"></div></div><div class="splash-text">Cargando...</div></div>
<div id="game"></div><script src="${PAQUETE.motor}?v=${VIEWS_VERSION}"></script><script src="${PAQUETE.programa}?v=${VIEWS_VERSION}"></script></body></html>`;

export default async function birds(ctx) {
  await Promise.race([Promise.all(['/css/pantalla-completa.css', '/css/views/birds.css'].map(useCss)), new Promise((r) => { setTimeout(r, 8000); })]);      // si los estilos no contestan, mejor feo que nada
  if (!noticesReady()) await ctx.session.refresh();
  const alMapa = () => ctx.navigate('/juegos', { replace: true });
  if (!gameAvailable(BIRDS)) { toast(blockedText(BIRDS), { type: 'info', id: 'juego-apagado', duration: 6000 }); alMapa(); return h('div'); }

  const pantalla = pantallaCompleta(ctx, { alCambiar: () => marco?.contentWindow?.focus() }), zona = h('div.pc__juego'), el = h('section.view--full.pc.birds', pantalla.barra, zona), app = document.getElementById('app'), yo = ctx.session.me;
  let bajando = null, partida = null, cuenta = null, premios = null, pagado = false, mando = null, marco = null, escena = null, turno = 0, espera = false, avance = 0, tic = Date.now();
  const volver = h('button.birds__mapa', { type: 'button', dataset: { act: 'mapa' }, onClick: alMapa }, icon('juegos'), h('span', 'Mapa'));
  // en el móvil y la tableta, en la barra de al lado y siempre a mano. Con ratón no hay barra: encima del juego, y solo en su menú
  pantalla.barra?.prepend(volver);
  const suVolver = () => (pantalla.barra ? null : volver);
  const jugando = () => escena === 'Game';

  const cargando = () => mount(zona, h('div.birds__aviso', { role: 'status' }, Spinner({ size: 64 }), h('p', 'Preparando tu partida…')), suVolver());
  const botones = (label) => h('div.birds__botones', Button({ label: 'Volver al mapa', icon: 'flecha-atras', variant: 'secondary', dataset: { act: 'volver' }, onClick: alMapa }),
    Button({ label, icon: 'recargar', dataset: { act: 'otra-vez' }, attrs: { 'data-autofocus': '' }, onClick: empezar }));
  /** Una pantalla entera en vez del juego, con un botón para volver al mapa y otro para abrirlo. */
  function aviso(kind, title, text, label) {
    espera = false; mount(zona, h('div.birds__aviso', { role: 'alert' }, EmptyState({ kind, size: 170, title, text, action: botones(label) })));
    el.querySelector('[data-autofocus]').focus({ preventScroll: true });
  }
  function fallo(error) {
    console.warn('[birds] no se ha podido abrir:', error);
    if (navigator.onLine === false || error?.isNetwork) aviso('conexion', 'No hay conexión', 'Comprueba el wifi y vuelve a probar.', 'Probar otra vez');
    else aviso('error', 'El juego no se ha podido abrir', 'Espera un momento y prueba otra vez. Si sigue igual, vuelve al mapa y díselo a tu profe.', 'Probar otra vez');
  }
  /** La carga no avanza: se dice por encima, sin quitar nada, porque debajo se sigue intentando. En cuanto llega algo, se va solo. */
  function parada(si) {
    const puesta = el.querySelector('.birds__parada');
    if (si === !!puesta) return;
    if (!si) { puesta.remove(); marco?.contentWindow?.focus(); return; }
    zona.append(h('div.birds__aviso.birds__parada', { role: 'alert' }, EmptyState({ kind: 'conexion', size: 170, title: 'El juego tarda en cargar', text: 'Internet va muy lento o se ha cortado. Espera un poco: si vuelve, el juego sigue solo.', action: botones('Probar otra vez') })));
    el.querySelector('.birds__parada [data-autofocus]').focus({ preventScroll: true });
  }
  const avanza = () => { avance = Date.now(); };
  /** El rato con la pestaña escondida, con una ventana delante o con el ordenador dormido no cuenta. */
  ctx.interval(() => {
    const ahora = Date.now(), pasado = ahora - tic; tic = ahora;
    if (document.hidden || app.inert || pasado > 5000) avance = Math.min(ahora, avance + pasado);
    parada(espera && ahora - avance >= PARADA_MS);
  }, 1000);
  /** El programa, con las reglas de los dibujos: una petición colgada se corta y se repite. Queda en la caché del navegador, y el marco lo coge de ahí. */
  const baja = bajador({ alAvanzar: avanza });
  const programa = (signal) => Promise.all([PAQUETE.estilos, PAQUETE.motor, PAQUETE.programa].map((f) => baja(`${f}?v=${VIEWS_VERSION}`, { signal })));
  /** Sin abrirlo solo: al abrirse guarda, y dos ordenadores encendidos se echarían el uno al otro una y otra vez. */
  function pisada() { turno++; soltar(); aviso('generico', 'Has seguido en otro ordenador', 'Tu partida más nueva está guardada. Si quieres jugar aquí, se carga esa.', 'Jugar aquí'); }
  function soltar() {
    espera = false; bajando?.abort(); mando?.dejar(); mando = null; escena = null; resultadoPuesto('birds', false);      // un nivel a medias se cierra antes de quitarlo: lo contestado le sirve al profe
    marco?.remove(); marco = null;
    const viejas = [partida, cuenta]; partida = cuenta = null;
    return Promise.allSettled(viejas.map((x) => x?.cerrar()));
  }

  // ---------- Lo que paga ----------
  /** Ha contestado el servidor. Las monedas y los cofres los enseña el juego; un logro o una subida de nivel, la web, y nunca encima de un nivel ni de su final. */
  function alPagar(r, aTiempo) {
    const suyo = r.pago?.rewards ?? r.rewards;
    if (suyo) premios = premios ? junta(premios, suyo) : suyo;
    pagado = true; ctx.session.patch({ coins: r.cuenta.monedas });
    if (!aTiempo) {
      mando?.cuenta(r.cuenta);
      if (r.pago?.monedas) toast(`Ya están apuntadas las ${r.pago.monedas} monedas que ganaste sin conexión.`, { type: 'success', id: 'birds-apuntado', duration: 6000 });
    }
    celebra();
  }
  const TRANQUILA = new Set(['Menu', 'WorldMap', 'LevelSelect', 'Challenges', 'EndgameHub', 'Album', 'Wardrobe']);
  function celebra() { if (premios && (!marco || TRANQUILA.has(escena))) { guarda(premios); premios = null; } }
  /** Por dónde se entra, si la dirección lo dice. */
  function porDonde() {
    const { abrir: cual, pajaro, probar } = ctx.query ?? {};
    return ['vestir', 'album', 'cofres'].includes(cual) ? { cual, pajaro: pajaro ?? null, probar: (probar ?? '').split(',').filter(Boolean).slice(0, 9) } : null;
  }
  const aLaTienda = ({ ver, articulo } = {}) => ctx.navigate(`/tienda?${new URLSearchParams({ juego: BIRDS, ...(ver && { ver }), ...(articulo && { articulo }) })}`);

  /** El nivel y su final: con el juego apagado por el profe se dejan acabar. De ahí, a ninguna otra pantalla del juego. */
  const ACABANDO = new Set(['Game', 'Victory', 'Defeat']);
  function apagado() {
    if (gameAvailable(BIRDS)) return false;
    toast(blockedText(BIRDS), { type: 'info', id: 'juego-apagado', duration: 6000 }); alMapa();
    return true;
  }
  /** Empieza un nivel, también al reiniciarlo desde la pausa, que no cambia de pantalla: con el juego apagado, al mapa sin preguntar por él. */
  function empieza(que) {
    if (gameAvailable(BIRDS)) return cuenta.empezar(que);
    escena = null; apagado();
    return null;
  }
  function enEscena(nueva) {
    const antes = escena; escena = nueva;
    // en el menú del juego se ve por dónde volver al mapa; en lo demás taparía sus propios botones
    volver.hidden = !(pantalla.barra || nueva === null || ['Boot', 'Preload', 'Menu'].includes(nueva));
    if (nueva === 'Menu') pantalla.consejo(zona); else pantalla.quitaConsejo();
    resultadoPuesto('birds', !!nueva && nueva !== 'Game');      // las invitaciones, en cualquier pantalla menos en un nivel
    if (antes === 'Game') partida?.enviar();
    celebra();
    if (nueva && nueva !== antes && !(antes === 'Game' && ACABANDO.has(nueva))) apagado();
  }

  async function empezar() {
    const este = ++turno, sigue = () => este === turno && !ctx.signal.aborted;
    soltar(); volver.hidden = false; cargando(); espera = true; avanza();
    bajando = new AbortController();
    try {
      const nueva = await abrir(yo.id, {
        alPisar: () => { if (sigue()) pisada(); },
        alFallar: (si) => { if (sigue()) toast(si ? 'No se está guardando: no hay conexión. Sigue jugando, que lo volvemos a intentar.' : 'Ya hay conexión: tu partida está guardada.', { type: si ? 'warn' : 'success', id: 'birds-guardar', duration: 6000 }); },
      });
      if (!sigue()) return nueva.cerrar();
      partida = nueva;
      const suya = await entrar(yo.id, { alPagar: (r, aTiempo) => { if (ctx.session.me?.id === yo.id) alPagar(r, aTiempo); } });
      if (!sigue()) { suya.cerrar(); return undefined; }
      cuenta = suya;
      await programa(bajando.signal);      // después de la partida: a la vez, con la red lenta le quitaría el sitio y se le acabaría el tiempo
      if (!sigue()) return undefined;
      marco = h('iframe.birds__marco', { title: BIRDS_NAME, tabindex: '0', allow: 'autoplay; fullscreen' });
      marco.puente = {
        contrato: CONTRATO, nombre: yo.username, partida: nueva.texto, volumen: volumenes(ctx.settings.all()),
        cuenta: suya.datos, abrir: porDonde(), pruebas: !!window.__birdsPruebas && ['localhost', '127.0.0.1'].includes(location.hostname),
        guardar: (texto) => nueva.guardar(texto),
        empezar: empieza, acabar: suya.acabar, contar: suya.contar, cofre: suya.cofre, gastar: suya.gastar, tienda: aLaTienda,
        listo: (m) => { if (!sigue()) return; avanza(); mando = m; tapada(); marco.contentWindow.focus(); },
        escena: (cual) => { if (sigue()) enEscena(cual); },
        avanza, carga: (si) => { if (sigue()) { espera = si; avanza(); } },
      };
      marco.srcdoc = pagina();
      marco.addEventListener('load', () => { if (sigue() && !mando && marco) { turno++; soltar(); fallo(new Error('no ha llegado el programa')); } });
      mount(zona, marco, suVolver());
    } catch (error) { if (sigue()) { turno++; soltar(); fallo(error); } }
    return undefined;
  }

  ctx.setLeaveGuard(async () => {
    if (!jugando() || !ctx.session.authed) return true;      // con la sesión caducada no hay nada que elegir: lo ganado queda apuntado y se manda al volver a entrar
    return confirmDialog({ title: '¿Salir del nivel?', message: 'Si sales ahora, este nivel no cuenta. Todo lo demás está guardado.', confirmLabel: 'Salir', cancelLabel: 'Seguir jugando', focus: 'cancel', signal: ctx.signal });
  });
  // con cualquier ventana delante el juego se para: lo de debajo queda inerte (ui/modal.js, ui/rewards.js). Con la pestaña escondida, también
  function tapada() { const si = app.inert || document.hidden; mando?.pausar(si); if (!si) marco?.contentWindow?.focus(); }
  const mira = new MutationObserver(tapada); mira.observe(app, { attributes: true, attributeFilter: ['inert'] }); ctx.onCleanup(() => mira.disconnect());
  ctx.on(document, 'visibilitychange', tapada);
  ctx.on(window, 'pagehide', (e) => { if (!e.persisted) mando?.dejar(); });
  ctx.on(window, 'beforeunload', (e) => { if (jugando()) { e.preventDefault(); e.returnValue = ''; } });
  ctx.onCleanup(ctx.settings.subscribe((todos) => mando?.volumen(volumenes(todos))));
  onControl(ctx, () => { if (!ACABANDO.has(escena)) apagado(); });
  ctx.onCleanup(() => { turno++; const fuera = soltar(); celebra(); fuera.then(() => { if (pagado && ctx.session.me?.id === yo.id) return ctx.session.refresh(); return undefined; }).catch(() => {}); });
  ctx.music.stop();
  starfield.hold(true); ctx.onCleanup(() => starfield.hold(false));      // el juego lo tapa entero
  cargando();
  return { el, onShow: empezar };
}
