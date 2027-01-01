// Multiplica Birds en la web · APUNTAR SIN ARRASTRAR (docs/BIRDS.md §6). Se añade a lo de siempre, que no cambia: los tres modos pasan por el mismo
// `updatePull` y el mismo `fire` del tirachinas, así que la fuerza, la física y la línea de puntos son las de arrastrar.
//
// · Dos clics (ratón y panel táctil, no el dedo): un clic junto al pájaro lo coge, se mueve sin apretar y otro clic lo lanza. Junto al sitio del que salió, lo deja.
// · Teclado: arriba y abajo, el ángulo; derecha e izquierda, la fuerza; espacio lanza y, en el aire, usa el poder. 1 a 4 responden y Escape para (del juego).
import Slingshot from '../src/entities/Slingshot.js';
import GameScene from '../src/scenes/GameScene.js';
import SaveManager from '../src/core/SaveManager.js';
import AudioManager from '../src/core/AudioManager.js';
import Toast from '../src/ui/Toast.js';
import { COLORS, MAX_STRETCH } from '../src/config/constants.js';

const QUIETO = 12, CLIC_MS = 350, DOBLE_MS = 500;         // px del juego que aún son «sin moverse» · lo que dura un clic · dos clics seguidos sin moverse son uno
const MINIMO = 22;                                        // estiramiento con el que ya sale (Slingshot.onUp)
const ANGULO = [-45, 90], FUERZA = [0.2, 1], ESPERA = 0.22;
const tope = (v, [a, b]) => Math.min(b, Math.max(a, v));

// ---------------------------------------------------------------------------------------------------------------- dos clics
const T = Slingshot.prototype, { onDown, onMove, onUp, disable, fire } = T;
T.onDown = function (p) {
  if (!this.cogido) {
    onDown.call(this, p);
    if (this.dragging) { this.conTeclas = false; this.recorrido = 0; }
    return;
  }
  if (p.id !== this.pointerId || this.scene.paused || this.scene.isUiBlocking(p)) return;      // el clic era para un botón
  this.segundo = true; this.updatePull(p.worldX, p.worldY);
};
T.onMove = function (p) {
  if (this.cogido && this.scene.paused) return;
  if (this.dragging && p.id === this.pointerId) this.recorrido = Math.max(this.recorrido, Math.hypot(p.x - p.downX, p.y - p.downY));
  onMove.call(this, p);
};
T.onUp = function (p) {
  if (!this.dragging || p.id !== this.pointerId) return;
  if (!this.cogido) {
    // apretar lejos del pájaro, mirar los puntos y soltar sigue lanzando, como siempre; encima de él no hacía nada, así que ahí da igual lo que dure el clic
    const lanza = p.upTime - p.downTime > CLIC_MS && Math.hypot(this.pull.x, this.pull.y) >= MINIMO;
    if (p.wasTouch || this.recorrido >= QUIETO || lanza) return onUp.call(this, p);
    this.cogido = true; this.segundo = false; this.cuando = p.upTime; this.desde = { x: p.x, y: p.y };
    return;
  }
  if (!this.segundo) return;
  this.segundo = false;
  if (p.upTime - this.cuando < DOBLE_MS && Math.hypot(p.x - this.desde.x, p.y - this.desde.y) < QUIETO) return;
  this.cogido = false;
  onUp.call(this, p);
};
T.disable = function () { this.cogido = this.conTeclas = false; disable.call(this); };
/** El último tiro, se haga como se haga, es por donde se empieza a apuntar con las flechas. */
T.fire = function () {
  const { x, y } = this.pull;
  if (this.bird && Math.hypot(x, y) >= MINIMO) this.ultimo = medida(this.pull);
  fire.call(this);
};

const medida = ({ x, y }) => ({ angulo: tope(Math.atan2(y, -x) * 180 / Math.PI, ANGULO), fuerza: tope(Math.hypot(x, y) / MAX_STRETCH, FUERZA) });

// ---------------------------------------------------------------------------------------------------------------- teclado
const ventana = (escena) => escena.systems.get('PickupsSystem')?.lockUi;      // el candado matemático
function puede(escena) {
  const t = escena.slingshot;
  return escena.state === 'AIM' && !escena.paused && t.enabled && !!t.bird && !ventana(escena) && (!t.dragging || t.cogido);
}
function pon(t) {
  const a = t.mira.angulo * Math.PI / 180, largo = t.mira.fuerza * MAX_STRETCH;
  t.updatePull(t.rest.x - Math.cos(a) * largo, t.rest.y + Math.sin(a) * largo);
}
/** Coge el pájaro con las teclas. Si ya estaba cogido con el ratón, desde donde esté. */
function coge(escena) {
  const t = escena.slingshot;
  if (t.conTeclas) return;
  t.mira = t.cogido && Math.hypot(t.pull.x, t.pull.y) >= MINIMO ? medida(t.pull) : { ...(t.ultimo ?? { angulo: 35, fuerza: 0.75 }) };
  t.dragging = t.cogido = false; t.conTeclas = true;
  t.stopHint(); escena.tweens.killTweensOf(t.bird.sprite);
  pon(t);
}
function espacio(escena) {
  if (escena.paused) return;
  const explica = escena.explanation ?? ventana(escena)?.explanation, t = escena.slingshot;
  if (escena.state === 'INTRO') escena.endIntro();
  else if (explica) { if (!explica.resultShown) explica.skip(); else if (explica.btn.input?.enabled) explica.close(); }
  else if (puede(escena)) {
    if (!t.conTeclas && !t.cogido) return coge(escena);
    if (Math.hypot(t.pull.x, t.pull.y) < MINIMO) return;
    t.dragging = false; t.fire();
  }
}
function teclas(escena) {
  const { keyboard } = escena.input;
  if (!keyboard) return;
  const k = keyboard.addKeys('UP,DOWN,LEFT,RIGHT');
  // con la tecla dada de alta, tenerla apretada cuenta una vez: ni la pausa parpadea ni el poder sale con el mismo espacio que lanza
  keyboard.addKeys('SPACE,ENTER,ESC,P');
  const MANDOS = [['UP', 'angulo', 1], ['DOWN', 'angulo', -1], ['RIGHT', 'fuerza', 0.02], ['LEFT', 'fuerza', -0.02]];
  const mueve = (que, cuanto) => { const t = escena.slingshot; t.mira[que] = tope(t.mira[que] + cuanto, que === 'angulo' ? ANGULO : FUERZA); pon(t); };
  const lleva = {};
  // un toque, un paso; si se deja apretada, sigue cada vez más deprisa
  for (const [tecla, que, paso] of MANDOS) keyboard.on(`keydown-${tecla}`, () => { AudioManager.unlock(); lleva[tecla] = 0; if (puede(escena)) { const nuevo = !escena.slingshot.conTeclas; coge(escena); if (!nuevo) mueve(que, paso); } });
  // después del suyo (usar el poder), que con el pájaro aún en la goma no hace nada
  keyboard.on('keydown-SPACE', () => espacio(escena));
  keyboard.on('keydown-ENTER', () => { if (escena.state !== 'AIM') espacio(escena); });
  const cadaVez = (_, delta) => {
    for (const [tecla, que, paso] of MANDOS) {
      if (!k[tecla].isDown || !escena.slingshot.conTeclas || !puede(escena)) continue;
      const s = Math.min(delta, 100) / 1000;
      lleva[tecla] = (lleva[tecla] ?? 0) + s;
      if (lleva[tecla] > ESPERA) mueve(que, paso * s * Math.min(55, 20 + 35 * (lleva[tecla] - ESPERA)));
    }
  };
  escena.events.on('update', cadaVez);
  escena.events.once('shutdown', () => escena.events.off('update', cadaVez));
}

// ---------------------------------------------------------------------------------------------------------------- la primera vez
/** Se dice una vez por cuenta. Con el dedo no hace falta. */
function pista(escena, cual, texto, y) {
  if (!matchMedia('(any-pointer: fine)').matches || SaveManager.get().web?.pistas?.[cual]) return;
  SaveManager.update((s) => { ((s.web ??= {}).pistas ??= {})[cual] = 1; });
  const estado = escena.state, aviso = Toast.show(escena, texto, { color: COLORS.blue, duration: 6000, y, size: 32 });
  // se va en cuanto pasa a otra cosa: ni encima de la explicación ni del menú de la pausa
  const mira = () => {
    if (escena.paused) return void aviso.setVisible(false);      // solo esconderlo: la pausa guarda sus animaciones para reanudarlas y quitarle una la deja a medias
    if (escena.state !== estado) { escena.events.off('update', mira); Toast.dismiss(escena, aviso); }
  };
  escena.events.on('update', mira);
  escena.events.once('shutdown', () => escena.events.off('update', mira));
}

const G = GameScene.prototype, { create, openPause, closePause, askQuestion } = G;
G.create = function () {
  create.call(this);
  teclas(this);
  const { slingshot } = this, enable = slingshot.enable.bind(slingshot);
  slingshot.enable = () => { enable(); pista(this, 'apuntar', 'Arrastra y suelta. O clic, mueve y otro clic.\nCon teclas: flechas y espacio.', 320); };
};
G.askQuestion = function (o) {
  askQuestion.call(this, o);
  if (this.state === 'QUESTION') pista(this, 'responder', 'Puedes responder con las teclas 1, 2, 3 y 4', 66);
};
/** Al parar, el pájaro cogido con dos clics vuelve a la goma: el clic de «Continuar» no lo lanza. */
G.openPause = function () {
  const t = this.slingshot;
  if (!this.paused && t?.cogido) { t.cogido = t.dragging = false; t.returnToRest(); t.enable(); }
  openPause.call(this);
};
/** El juego reanuda las animaciones que paró, y se rompe con las que ya no existen: la del propio botón de la pausa, que se quita al soltarlo. El menú se quedaba puesto. */
G.closePause = function (saliendo) {
  if (this.summaryRoot) return this.closeTrainingSummary();
  this.pausedTweens = this.pausedTweens?.filter((t) => !t.isDestroyed());
  closePause.call(this, saliendo);
};
