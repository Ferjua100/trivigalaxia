// TriviGalaxia — MAQUETA DE REFERENCIA de la pantalla de pregunta · #/dev/maqueta-partida
//
// Partida jugable de ejemplo (sin servidor) hecha solo con piezas del sistema. Sirve de modelo para /partida,
// /sala/:code y /clase/:code. `?demo=acierto|fallo|tiempo` responde sola (para capturas).
//
//   GameLayout({ hud, main, bottom, side })     (ui/hud.js → section.view--full.gplay)
//     hud     GameHud: izquierda pausa + QuestionProgress · centro TimerRing · derecha ComboMeter + ScoreCounter
//     main    QuestionCard · AnswerGrid
//     bottom  PowerupBar | botón «Siguiente» (se alternan)
//     side    Lumi, que reacciona (solo en pantallas anchas)
//
// SECUENCIA AL RESPONDER (la que deben seguir las pantallas reales):
//   1. onSelect → se para el reloj; pausa dramática de ~450 ms (la respuesta elegida late)
//   2. grid.reveal({ correct, chosen })
//   3. acierto: sfx 'correct' { combo } · showVerdict(true, { points, bonus }) · ComboMeter.set · QuestionProgress.mark ·
//               estrellas que vuelan al marcador (ScoreCounter.add) · Lumi 'cheer'
//      fallo:   sfx 'wrong' · sacudida suave de la tarjeta · showVerdict(false) · ComboMeter.set(0) · Lumi 'sad-soft'
//   4. card.showExplanation(texto, { correct }) y aparece «Siguiente» (Intro)

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, useCss, wait, fx } from '../core/dom.js';
import { pointsForAnswer, POWERUP_LIMITS } from '/shared/constants.js';
import {
  GameLayout, GameHud, QuestionProgress, ScoreCounter, PowerupBar, showVerdict, QuestionCard, AnswerGrid, TimerRing, ComboMeter,
  PowerupButton, IconButton, Button, confirmDialog, toast,
} from '../ui/index.js';
import { createMascot, planetEl } from '../art/index.js';

const PACKS = {
  espacio: { id: 'espacio', name: 'Planeta Cosmos', subject: 'Espacio', colors: ['#B79CFF', '#5E60CE', '#FFD166'], style: 'rings' },
  mates: { id: 'mates', name: 'Planeta Númerix', subject: 'Matemáticas', colors: ['#4CC9F0', '#4361EE', '#B5E48C'], style: 'rings' },
  lengua: { id: 'lengua', name: 'Planeta Letralia', subject: 'Lengua', colors: ['#FF9ECD', '#F0569A', '#FFE66D'], style: 'rings' },
};
const PREGUNTAS = [
  { pack: 'espacio', difficulty: 1, text: '¿Cuál es el planeta más grande del sistema solar?', options: ['Marte', 'Júpiter', 'Saturno', 'La Tierra'], correct: 1, explanation: 'Júpiter es tan grande que dentro cabrían más de 1.300 Tierras.' },
  { pack: 'mates', difficulty: 2, text: '¿Cuánto es 7 × 8?', options: ['54', '56', '63', '48'], correct: 1, explanation: 'Truco: 5, 6, 7, 8… ¡56 = 7 × 8!' },
  { pack: 'lengua', difficulty: 1, text: '¿Cuál de estas palabras es un sustantivo?', options: ['Correr', 'Azul', 'Montaña', 'Rápidamente'], correct: 2, explanation: 'Un sustantivo nombra personas, animales, cosas o lugares, como «montaña».' },
];
const TOTAL = 10;
const SEGUNDOS = 20;

export default async function maquetaPartida(ctx) {
  await useCss('/css/views/dev-maquetas.css');
  ctx.setTitle('Partida');

  let n = 3;                         // pregunta actual (base 0): vamos por la 4 de 10
  let racha = 3, puntos = 345, usados = 0, doble = false, escudo = false, abierta = true;
  const q = () => PREGUNTAS[n % PREGUNTAS.length];

  /* ---------- cabecera ---------- */
  const progreso = QuestionProgress({ total: TOTAL, index: n, results: [true, true, true] });
  const marcador = ScoreCounter({ value: puntos });
  const combo = ComboMeter({ value: racha });
  const ring = TimerRing({ size: '5.6rem', seconds: SEGUNDOS, warnAt: 5, onEnd: () => corregir(null) });
  const pausa = IconButton({ icon: 'pausa', label: 'Pausa', size: 'sm', round: true, onClick: pausar });
  const hud = GameHud({ left: [pausa, progreso], center: ring, right: [combo, marcador] });

  /* ---------- pregunta y respuestas ---------- */
  const datos = (p) => ({ text: p.text, category: PACKS[p.pack].name, categoryIcon: planetEl(PACKS[p.pack], { size: 30, animated: false }), difficulty: p.difficulty });
  const card = QuestionCard({ ...datos(q()), onSpeak: () => ctx.tts.speakQuestion(q().text, q().options, { force: true }) });
  const grid = AnswerGrid({ options: q().options, onSelect: (i) => corregir(i) });

  /* ---------- comodines y «siguiente» ---------- */
  const inventario = { fifty: 2, freeze: 1, double: 1, shield: 1, skip: 0 };
  const comodines = Object.fromEntries(Object.keys(inventario).map((id) => [id, PowerupButton({ id, count: inventario[id], onUse: usar })]));
  const bandeja = PowerupBar({ items: Object.values(comodines) });
  const siguiente = Button({ label: 'Siguiente', iconRight: 'next', size: 'lg', shine: true, onClick: avanzar });
  siguiente.hidden = true;

  /* ---------- Lumi ---------- */
  const lumi = createMascot({ size: 170, mood: 'idle', bubble: 'top' });
  ctx.onCleanup(() => lumi.destroy());

  function usar(id) {
    if (!abierta) return;
    const b = comodines[id];
    if (usados >= POWERUP_LIMITS.perGame) { toast('Ya has usado todos los comodines de esta partida.', { type: 'info', id: 'comodin', icon: 'info' }); return; }
    usados++; inventario[id]--; b.use(); b.setCount(inventario[id]);
    Object.values(comodines).forEach((x) => x.setDisabled(true));          // uno por pregunta
    lumi.setMood('surprised', 1200);
    if (id === 'fifty') { const malas = q().options.map((_, i) => i).filter((i) => i !== q().correct).slice(0, 2); grid.eliminate(malas); }
    if (id === 'freeze') ring.freeze(10000);
    if (id === 'double') { doble = true; b.setActive(true); }
    if (id === 'shield') { escudo = true; b.setActive(true); }
    if (id === 'skip') avanzar(true);
  }

  async function corregir(elegida) {
    if (!abierta) return;
    abierta = false;
    const restante = Math.max(0, ring.remaining / (SEGUNDOS * 1000));
    ring.stop(); grid.lock();
    Object.values(comodines).forEach((x) => x.setDisabled(true));
    const p = q();
    const acierto = elegida === p.correct;
    try {
      if (elegida != null) await wait(450, ctx.signal);                     // 1. pausa dramática
      if (!acierto && elegida != null && escudo) {                         // escudo: otra oportunidad
        escudo = false; comodines.shield.setActive(false);
        ctx.sfx.play('shield'); grid.buttons[elegida].setState('eliminated'); showVerdict(null, { text: '¡Escudo! Otra vez', at: card, duration: 900 });
        grid.unlock(); ring.start(Math.max(6000, restante * SEGUNDOS * 1000)); abierta = true;
        return;
      }
      grid.reveal({ correct: p.correct, chosen: elegida });                // 2. corrección
      if (acierto) {                                                       // 3a. acierto
        racha++;
        const pts = pointsForAnswer({ difficulty: p.difficulty, remainingRatio: restante, streak: racha, doublePoints: doble });
        ctx.sfx.play('correct', { combo: racha });
        combo.set(racha);
        progreso.mark(n, true);
        lumi.setMood(racha >= 5 ? 'celebrate' : 'cheer', 2200);
        showVerdict(true, { points: pts, bonus: doble ? '¡Doble!' : racha >= 3 ? `Racha ×${racha}` : null, at: card });
        puntos += pts;
        marcador.add(pts, { from: grid.buttons[elegida] });
      } else {                                                             // 3b. fallo o tiempo agotado
        racha = 0;
        ctx.sfx.play(elegida == null ? 'timeUp' : 'wrong');
        if (elegida != null) ctx.fx.shake(card, { intensity: 5 });
        combo.set(0);
        progreso.mark(n, false);
        lumi.setMood('sad-soft', 2400);
        showVerdict(elegida == null ? null : false, { at: card });
      }
      doble = false; comodines.double.setActive(false);
      await wait(acierto ? 650 : 500, ctx.signal);
      card.showExplanation(p.explanation, { correct: acierto });           // 4. explicación + siguiente
      bandeja.hidden = true; siguiente.hidden = false;
      siguiente.setLabel(n + 1 >= TOTAL ? 'Ver resultados' : 'Siguiente');
      fx.popIn(siguiente, { duration: 380 });
      siguiente.focus({ preventScroll: true });
    } catch { /* la vista se cerró */ }
  }

  async function avanzar(saltada = false) {
    if (saltada !== true && abierta) return;
    n++;
    if (n >= TOTAL) { n = 0; puntos = 0; racha = 0; usados = 0; marcador.set(0, { animate: false }); combo.set(0, { sound: false }); progreso.reset({ total: TOTAL, index: 0 }); toast('Maqueta: aquí irían los resultados. Empezamos otra partida.', { type: 'info', id: 'maqueta', icon: 'info' }); }
    progreso.setCurrent(n);
    siguiente.hidden = true; bandeja.hidden = false;
    card.hideExplanation();
    await card.setQuestion(datos(q()));
    grid.setOptions(q().options);
    Object.entries(comodines).forEach(([id, b]) => b.setDisabled(usados >= POWERUP_LIMITS.perGame || inventario[id] <= 0));
    ring.start(SEGUNDOS * 1000);
    abierta = true;
  }

  async function pausar() {
    if (!abierta) return;
    ring.pause();
    const salir = await confirmDialog({ title: 'Partida en pausa', message: '¿Quieres seguir jugando?', confirmLabel: 'Salir', cancelLabel: 'Seguir jugando', danger: true, hero: createMascot({ size: 120, mood: 'think' }).el });
    if (salir) ctx.navigate('/dev/maqueta-inicio'); else ring.resume();
  }

  ctx.keys({ Enter: () => { if (!siguiente.hidden) siguiente.press(); }, Escape: pausar });
  ctx.onCleanup(() => ring.stop());
  ctx.fx.starfield.setIntensity(.55);
  ctx.onCleanup(() => ctx.fx.starfield.setIntensity(1));

  /* ---------- controles de la maqueta ---------- */
  const forzar = (tipo) => { if (!abierta) return; if (tipo === 'tiempo') corregir(null); else grid.press(tipo === 'acierto' ? q().correct : (q().correct + 1) % 4); };
  const dev = h('div.mq-dev', h('span', 'Maqueta:'),
    Button({ label: 'Acertar', size: 'sm', variant: 'ghost', onClick: () => forzar('acierto') }),
    Button({ label: 'Fallar', size: 'sm', variant: 'ghost', onClick: () => forzar('fallo') }),
    Button({ label: 'Agotar tiempo', size: 'sm', variant: 'ghost', onClick: () => forzar('tiempo') }),
    h('a', { href: '#/dev/kit' }, 'Kit'), h('a', { href: '#/dev/maqueta-inicio' }, 'Inicio'));

  const el = GameLayout({ hud, main: [card, grid], bottom: [bandeja, siguiente], side: lumi.el, foot: dev });

  return {
    el,
    onShow() {
      ring.start(SEGUNDOS * 1000);
      if (ctx.query.demo) ctx.timeout(() => forzar(ctx.query.demo), 900);
    },
  };
}
