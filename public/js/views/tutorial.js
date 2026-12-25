// TriviGalaxia — TUTORIAL de primera vez · #/tutorial (con sesión)
//
// Lumi enseña el juego en 6 pasos cortos, todos tocables y sin servidor de partidas:
//   1 ¡Hola!      qué es TriviGalaxia
//   2 Jugar       una pregunta de ejemplo con las piezas reales (QuestionCard, AnswerGrid, TimerRing, showVerdict)
//   3 Rachas      ComboMeter + marcador: acertar seguido da más puntos
//   4 Comodines   los cinco comodines funcionando sobre una pregunta de prueba
//   5 Premios     monedas, gemas y experiencia (con los saldos reales del jugador)
//   6 Planetas    los planetas del juego (GET /api/packs) y la Campaña
// Se puede saltar. Al terminar (o saltar) la primera vez marca `tutorialDone` (POST /api/me/flags; no da premio) y va a /inicio.
// Si ya estaba hecho (se repite desde Ayuda) no toca el servidor y vuelve a donde estaba.

import { control } from '/js/core/control.js';
import { OPEN_BY_TEACHER } from '/js/core/access.js';
import { h, useCss, fx, animate, wait, fmtNumber } from '../core/dom.js';
import { POWERUPS, SCORING, ADVENTURE, pointsForAnswer } from '/shared/constants.js';
import {
  Button, LinkButton, confirmDialog, toast, QuestionCard, AnswerGrid, TimerRing, ComboMeter, ScoreCounter, PowerupBar, PowerupButton,
  showVerdict, Currency, XpBar, Chip, Skeleton,
} from '../ui/index.js';
import { icon, planetEl, coinEl, gemEl, chestEl } from '../art/index.js';
import { AuthScene, StepBar } from './registro/escena.js';

const COSMOS = { id: 'espacio', name: 'Planeta Cosmos', colors: ['#B79CFF', '#5E60CE', '#FFD166'], style: 'rings' };
const PASOS = ['¡Hola!', 'Jugar', 'Rachas', 'Comodines', 'Premios', 'Planetas'];
const SEGUNDOS = 30;
const COMO_SE_ABRE = {
  free: () => ['check', 'Gratis desde el principio'],
  coins: (u) => ['moneda', `Se consigue con ${fmtNumber(u.price)} monedas`],
  gems: (u) => ['gema', `Se consigue con ${fmtNumber(u.price)} gemas`],
  level: (u) => ['estrella', `Se abre al llegar al nivel ${u.value}`],
  stars: (u) => ['estrella', `Se abre con ${u.value} estrellas de Campaña`],
  streak: (u) => ['fuego', `Se abre con una racha de ${u.value} días`],
  achievement: () => ['logros', 'Se abre con un logro especial'],
};

export default async function tutorial(ctx) {
  await Promise.all([useCss('/css/views/registro.css'), useCss('/css/views/tutorial.css')]);
  const me = ctx.session.me ?? {};
  const yaHecho = !!me.flags?.tutorialDone;
  let paso = 0, terminando = false;

  /* ================================================================ */
  /* 1 · ¡Hola!                                                        */
  /* ================================================================ */
  function pasoHola() {
    const tarjeta = (ico, titulo, texto) => h('div.tutorial-tile', h('span.tutorial-tile__icon', ico), h('b', titulo), h('span', texto));
    const el = h('div.tutorial-tiles',
      tarjeta(icon('cerebro', { size: null }), 'Responde preguntas', 'De mates, lengua, ciencias… ¡y mucho más!'),
      tarjeta(coinEl({ size: null }), 'Gana premios', 'Monedas, gemas, cofres y avatares nuevos.'),
      tarjeta(planetEl(COSMOS, { size: null, animated: false }), 'Explora la galaxia', 'Cada planeta es un tema distinto.'));
    return { el, enter: () => fx.stagger(el.children, { step: 90 }) };
  }

  /* ================================================================ */
  /* 2 · Una pregunta de ejemplo (local)                               */
  /* ================================================================ */
  function pasoPregunta() {
    const P = { text: '¿Cuántos planetas tiene el sistema solar?', options: ['Seis', 'Ocho', 'Diez', 'Doce'], correct: 1, explanation: 'Son ocho: Mercurio, Venus, la Tierra, Marte, Júpiter, Saturno, Urano y Neptuno.' };
    let abierta = true, resuelta = false, avisado = false;
    const ring = TimerRing({ size: '3.7rem', seconds: SEGUNDOS, warnAt: 5, onEnd: () => corregir(null) });
    ctx.onCleanup(() => ring.stop());
    const card = QuestionCard({ guide: 'lumi', text: P.text, category: COSMOS.name, categoryIcon: planetEl(COSMOS, { size: 30, animated: false }), difficulty: 1, onSpeak: () => ctx.tts.speakQuestion(P.text, P.options, { force: true }) });
    const grid = AnswerGrid({ options: P.options, onSelect: (i) => corregir(i) });
    const otra = Button({ label: 'Otra vez', icon: 'recargar', ariaLabel: 'Probar otra vez', variant: 'secondary', size: 'lg', class: 'tutorial-retry', onClick: reiniciar });
    otra.hidden = true;

    async function corregir(elegida) {
      if (!abierta) return;
      abierta = false;
      const restante = Math.max(0, ring.remaining / (SEGUNDOS * 1000));
      ring.stop(); grid.lock();
      const acierto = elegida === P.correct;
      try {
        if (elegida != null) await wait(450, ctx.signal);
        grid.reveal({ correct: P.correct, chosen: elegida });
        if (acierto) {
          resuelta = true;
          ctx.sfx.play('correct', { combo: 1 });
          showVerdict(true, { points: pointsForAnswer({ difficulty: 1, remainingRatio: restante, streak: 1 }), at: card });
          escena.say('¡Genial! Así de fácil. Y si respondes rápido, ¡ganas más puntos!', 'cheer', 2600);
        } else {
          ctx.sfx.play(elegida == null ? 'timeUp' : 'wrong');
          if (elegida != null) ctx.fx.shake(card, { intensity: 4 });
          showVerdict(elegida == null ? null : false, { at: card });
          escena.say(elegida == null ? '¡Se acabó el tiempo! Tranqui: aquí puedes probar otra vez.' : '¡Casi! No pasa nada: de los fallos también se aprende.', 'sad-soft', 2600);
        }
        await wait(acierto ? 650 : 500, ctx.signal);
        card.showExplanation(P.explanation, { correct: acierto });
        otra.hidden = acierto;
        if (!acierto) fx.popIn(otra, { duration: 320 });
        siguiente.focus({ preventScroll: true });
      } catch { /* la vista se cerró */ }
    }
    function reiniciar() {
      abierta = true; otra.hidden = true;
      card.hideExplanation(); grid.setOptions(P.options);
      ring.start(SEGUNDOS * 1000);
      escena.say('¡Vamos otra vez! Lee con calma y toca la respuesta.', 'happy', 1800);
    }
    return {
      el: h('div.tutorial-play', card, grid),
      slot: ring, extra: otra,
      enter() { if (abierta) ring.start(Math.max(8000, ring.remaining || SEGUNDOS * 1000)); },
      leave() { if (abierta) ring.pause?.(); },
      /** Si aún no ha probado a responder, Lumi le anima una vez antes de dejarle pasar. */
      canLeave() {
        if (resuelta || !abierta || avisado) return true;
        avisado = true;
        escena.say('¡Prueba a responder! Toca la respuesta que creas correcta. (O pulsa «Siguiente» otra vez).', 'point', 2600);
        fx.wiggle(grid);
        return false;
      },
    };
  }

  /* ================================================================ */
  /* 3 · Rachas                                                        */
  /* ================================================================ */
  function pasoRachas() {
    let racha = 0;
    const tope = SCORING.comboStart + Math.round(SCORING.comboMax / SCORING.comboStep) - 1;
    const combo = ComboMeter({ value: 0 });
    const marcador = ScoreCounter({ value: 0 });
    const vale = h('span.tutorial-streak__worth', { role: 'status' });
    const pintaVale = () => { vale.replaceChildren('Tu próximo acierto vale ', h('b', `${pointsForAnswer({ difficulty: 1, remainingRatio: 0, streak: racha + 1 })} puntos`)); };
    const acierto = Button({
      label: '¡Acierto!', icon: 'check', variant: 'success', size: 'lg', sound: false,
      onClick: () => {
        racha++;
        const pts = pointsForAnswer({ difficulty: 1, remainingRatio: 0, streak: racha });
        ctx.sfx.play('correct', { combo: racha });
        combo.set(racha); marcador.add(pts, { from: acierto });
        ctx.fx.floatText(`+${pts}`, acierto, { size: 'lg' });
        pintaVale(); fx.bump(vale, { duration: 300 });
        if (racha === SCORING.comboStart) escena.say('¡Racha encendida! Ahora cada acierto vale más puntos.', 'cheer', 2200);
        else if (racha === tope) escena.say('¡Racha al máximo! Cada acierto vale un 50 % más.', 'celebrate', 2400);
        else if (racha > tope) escena.lumi.setMood('celebrate', 900);
        else escena.lumi.setMood('happy', 700);
      },
    });
    const fallo = Button({
      label: 'Fallo', icon: 'cross', variant: 'ghost', size: 'lg', sound: false,
      onClick: () => {
        if (racha >= SCORING.comboStart) escena.say('Si fallas, la racha vuelve a empezar. ¡No pasa nada, a por otra!', 'sad-soft', 2400);
        racha = 0; ctx.sfx.play('wrong'); combo.set(0); pintaVale();
      },
    });
    pintaVale();
    const dato = (ico, ...texto) => h('li', icon(ico, { size: 30 }), h('span', ...texto));
    const el = h('div.tutorial-streak',
      h('div.tutorial-streak__board', combo, marcador),
      h('div.tutorial-streak__btns', acierto, fallo),
      vale,
      h('ul.tutorial-facts',
        dato('fuego', h('b', `${SCORING.comboStart} aciertos seguidos`), ' encienden la racha. ¡Pulsa «¡Acierto!» varias veces!'),
        dato('calendario', 'También hay ', h('b', 'racha de días'), ': entra a jugar cada día y tu regalo diario será cada vez mejor.')));
    return { el };
  }

  /* ================================================================ */
  /* 4 · Comodines                                                     */
  /* ================================================================ */
  function pasoComodines() {
    const PREGUNTAS = [
      { text: '¿Qué planeta se conoce como «el planeta rojo»?', options: ['Venus', 'Marte', 'Júpiter', 'Saturno'], correct: 1 },
      { text: '¿Cómo se llama el satélite natural de la Tierra?', options: ['El Sol', 'Marte', 'La Luna', 'Una estrella'], correct: 2 },
    ];
    const FRASES = {
      fifty: '50/50: quita dos respuestas que no son. ¡Ahora es más fácil!',
      freeze: 'Congelar: para el reloj 10 segundos para que pienses con calma.',
      double: 'Doble: si aciertas esta pregunta, vale el doble de puntos.',
      shield: 'Escudo: si fallas, tienes otra oportunidad.',
      skip: 'Saltar: cambia la pregunta por otra distinta.',
    };
    let n = 0, abierta = true, doble = false, escudo = false;
    const q = () => PREGUNTAS[n % PREGUNTAS.length];
    const ring = TimerRing({ size: '3.7rem', seconds: 20, warnAt: 0, sound: false, onEnd: () => ring.start(20000) });
    ctx.onCleanup(() => ring.stop());
    const card = QuestionCard({ guide: 'lumi', text: q().text, category: COSMOS.name, categoryIcon: planetEl(COSMOS, { size: 30, animated: false }), difficulty: 1 });
    const grid = AnswerGrid({ options: q().options, layout: 'compact', onSelect: (i) => corregir(i) });
    const botones = Object.fromEntries(Object.keys(POWERUPS).map((id) => [id, PowerupButton({ id, count: 1, onUse: usar })]));
    const bandeja = PowerupBar({ items: Object.values(botones), label: 'Comodines de prueba' });
    const tuyos = Object.entries(me.powerups ?? {}).filter(([id, c]) => c > 0 && POWERUPS[id]).map(([id, c]) => `${c} de ${POWERUPS[id].name}`);
    const nota = h('p.tutorial-note', icon('regalo', { size: 28 }),
      h('span', tuyos.length ? ['Tú ya tienes de regalo ', h('b', tuyos.join(', ').replace(/, ([^,]*)$/, ' y $1')), '. '] : null, control.modeOn('wheel') ? 'Consigue más en la Tienda, en los cofres y en la ruleta diaria.' : 'Consigue más en la Tienda y en los cofres.'));

    function usar(id) {
      const b = botones[id];
      b.use(); b.setCount(0);
      escena.say(FRASES[id] ?? POWERUPS[id].desc, 'surprised', 1400);
      if (id === 'fifty' && abierta) grid.eliminate(q().options.map((_, i) => i).filter((i) => i !== q().correct).slice(0, 2));
      if (id === 'freeze') ring.freeze(10000);
      if (id === 'double') { doble = true; b.setActive(true); }
      if (id === 'shield') { escudo = true; b.setActive(true); }
      if (id === 'skip') cambiar();
    }
    async function cambiar() {
      n++; abierta = true;
      await card.setQuestion({ text: q().text, category: COSMOS.name, categoryIcon: planetEl(COSMOS, { size: 30, animated: false }), difficulty: 1 });
      grid.setOptions(q().options);
    }
    async function corregir(elegida) {
      if (!abierta) return;
      abierta = false; grid.lock();
      const acierto = elegida === q().correct;
      try {
        await wait(400, ctx.signal);
        if (!acierto && escudo) {
          escudo = false; botones.shield.setActive(false);
          ctx.sfx.play('shield'); grid.buttons[elegida].setState('eliminated'); showVerdict(null, { text: '¡Escudo! Otra vez', at: card, duration: 900 });
          grid.unlock(); abierta = true;
          return;
        }
        grid.reveal({ correct: q().correct, chosen: elegida });
        if (acierto) {
          const pts = pointsForAnswer({ difficulty: 1, remainingRatio: .5, streak: 1, doublePoints: doble });
          ctx.sfx.play('correct', { combo: 1 }); showVerdict(true, { points: pts, bonus: doble ? '¡Doble!' : null, at: card });
          escena.say(doble ? '¡Toma ya! Con el Doble, el doble de puntos.' : '¡Muy bien! Los comodines te echan una mano cuando dudas.', 'cheer', 2400);
        } else {
          ctx.sfx.play('wrong'); showVerdict(false, { at: card });
          escena.say('¡Casi! Con un Escudo habrías tenido otra oportunidad.', 'sad-soft', 2400);
        }
        doble = false; botones.double.setActive(false);
      } catch { /* la vista se cerró */ }
    }
    return {
      el: h('div.tutorial-play.tutorial-play--powerups', card, grid, bandeja, nota),
      slot: ring,
      enter() { ring.start(Math.max(6000, ring.remaining || 20000)); },
      leave() { ring.pause?.(); },
    };
  }

  /* ================================================================ */
  /* 5 · Monedas, gemas y experiencia                                  */
  /* ================================================================ */
  function pasoPremios() {
    const monedas = Currency({ kind: 'coin', value: 0, size: 'lg' });
    const gemas = Currency({ kind: 'gem', value: 0, size: 'lg' });
    const xp = XpBar({ level: me.level ?? 1, xpInLevel: me.xpInLevel ?? 0, xpToNext: me.xpToNext ?? 100, size: 'md' });
    const fila = (cls, arte, titulo, texto, extra) => h('div', { class: ['tutorial-prize', cls] }, h('span.tutorial-prize__art', arte),
      h('div.tutorial-prize__text', h('b', titulo), h('span', texto)), h('div.tutorial-prize__extra', extra));
    const el = h('div.tutorial-prizes',
      fila('tutorial-prize--coin', coinEl({ size: null, animated: true }), 'Monedas', 'Las ganas en cada partida, con las misiones y con el regalo diario. Sirven para comprar en la Tienda: avatares, planetas, comodines…', [h('small', 'Ahora tienes'), monedas]),
      fila('tutorial-prize--gem', gemEl({ size: null, animated: true }), 'Gemas', 'Son más difíciles de conseguir: al subir de nivel, con logros y en los cofres. Sirven para cosas muy especiales.', [h('small', 'Ahora tienes'), gemas]),
      fila('tutorial-prize--xp', chestEl('wood', { size: null }), 'Experiencia y niveles', 'Cada partida te da experiencia (XP) para subir de nivel. Cada nivel trae un premio distinto, ¡y cada 10 niveles subes de rango!', xp));
    return {
      el,
      enter() {
        fx.stagger(el.children, { step: 90 });
        monedas.setValue(0, { animate: false }); gemas.setValue(0, { animate: false });
        ctx.timeout(() => { monedas.setValue(me.coins ?? 0, { animate: true, sound: true }); gemas.setValue(me.gems ?? 0, { animate: true }); }, 350);
      },
    };
  }

  /* ================================================================ */
  /* 6 · Planetas (GET /api/packs)                                     */
  /* ================================================================ */
  function pasoPlanetas() {
    const lista = h('div.tutorial-planets__list');
    const ficha = h('div.tutorial-planets__info', { role: 'status' });
    const el = h('div.tutorial-planets', lista, ficha);
    let cargado = false, cargando = false;

    function elegir(pack, btn, sonido = true) {
      for (const b of lista.children) b.setAttribute('aria-pressed', String(b === btn));
      const [ico, texto] = (COMO_SE_ABRE[pack.unlock?.type] ?? COMO_SE_ABRE.achievement)(pack.unlock ?? {});
      ficha.replaceChildren(
        h('span.tutorial-planets__big', planetEl(pack, { size: null, animated: true, face: true })),
        h('div.tutorial-planets__text', h('b', pack.name), h('span.tutorial-planets__subject', pack.subject), h('span', pack.description),
          Chip({ icon: pack.owned ? 'check' : ico, label: pack.byTeacher ? OPEN_BY_TEACHER : pack.owned ? '¡Ya es tuyo!' : texto, variant: pack.owned || pack.unlock?.type === 'free' ? 'ok' : undefined })));
      if (sonido) { ctx.sfx.play('select'); fx.popIn(ficha.firstChild, { duration: 320 }); }
    }
    async function cargar() {
      if (cargado || cargando) return;
      cargando = true;
      lista.replaceChildren(...Array.from({ length: 12 }, () => Skeleton({ variant: 'circle', width: '3.2rem', height: '3.2rem' })));
      ficha.replaceChildren(Skeleton({ variant: 'block', height: '5.5rem' }));
      try {
        const { packs } = await ctx.api.get('/packs', { signal: ctx.signal });
        cargado = true;
        const ordenados = packs.filter((p) => !p.off).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        lista.replaceChildren(...ordenados.map((p) => {
          const b = h('button.tutorial-planet', { type: 'button', aria: { label: `${p.name}: ${p.subject}`, pressed: 'false' }, 'on:click': () => elegir(p, b) }, planetEl(p, { size: null, animated: false }));
          return b;
        }));
        if (ordenados.length) elegir(ordenados[0], lista.firstChild, false);
        escena.setTitle(`${ordenados.length} planetas por explorar`);
        fx.stagger(lista.children, { step: 28 });
      } catch (e) {
        if (e.name === 'AbortError') return;
        lista.replaceChildren();
        ficha.replaceChildren(icon('sin-conexion', { size: 44 }),
          h('div.tutorial-planets__text', h('b', 'No he podido traer los planetas'), h('span', 'No pasa nada: los verás dentro del juego. También puedes probar otra vez.')),
          Button({ label: 'Reintentar', icon: 'recargar', variant: 'secondary', onClick: () => cargar() }));
      } finally { cargando = false; }
    }
    const campana = h('p.tutorial-note', icon('aventura', { size: 28 }),
      !control.modeOn('adventure') ? h('span', 'Toca un planeta para saber de qué va.') : h('span', 'En la ', h('b', 'Campaña'), ` viajas de planeta en planeta: ${ADVENTURE.levelsPerPlanet} niveles en cada uno, ¡y un jefe final! Toca un planeta para saber de qué va.`));
    el.append(campana);
    return { el, enter: cargar };
  }

  /* ================================================================ */
  /* Escena y navegación                                               */
  /* ================================================================ */
  const DEFS = [
    { titulo: `¡Hola, ${me.username ?? 'explorador'}!`, frase: 'Soy Lumi, tu copiloto. En un minuto te enseño cómo se juega. ¿Despegamos?', mood: 'wave', crear: pasoHola },
    { titulo: 'Así se juega', frase: 'Lee la pregunta y toca la respuesta correcta antes de que se acabe el tiempo. ¡Prueba!', mood: 'point', crear: pasoPregunta },
    { titulo: 'Las rachas', frase: 'Si aciertas varias seguidas, ¡se enciende la racha y ganas más puntos! Pruébalo.', mood: 'happy', crear: pasoRachas },
    { titulo: 'Los comodines', frase: 'Los comodines son ayudas para las preguntas difíciles. ¡Toca uno y mira lo que hace!', mood: 'think', crear: pasoComodines },
    { titulo: 'Monedas, gemas y niveles', frase: 'Jugando ganas premios. ¡Mira lo que ya tienes para empezar!', mood: 'cheer', crear: pasoPremios },
    { titulo: 'Planetas por explorar', frase: 'Cada planeta es un tema: mates, lengua, animales, espacio… ¿Cuál te apetece visitar?', mood: 'happy', crear: pasoPlanetas },
  ];
  const vistas = [];
  const vista = (i) => (vistas[i] ??= DEFS[i].crear());

  const barra = StepBar({ steps: PASOS, current: 0, label: 'Pasos del tutorial' });
  const atras = Button({ label: 'Atrás', icon: 'back', variant: 'ghost', size: 'lg', sound: 'back', onClick: () => ir(paso - 1) });
  const siguiente = Button({ label: 'Siguiente', iconRight: 'next', size: 'lg', shine: true, onClick: () => avanzar() });
  const saltar = Button({ label: yaHecho ? 'Salir' : 'Saltar', iconRight: 'saltar', variant: 'ghost', size: 'sm', class: 'tutorial-skip', ariaLabel: yaHecho ? 'Salir del tutorial' : 'Saltar el tutorial', onClick: () => salir() });
  const hueco = h('span.tutorial-slot');

  const escena = AuthScene(ctx, {
    class: 'tutorial', mood: DEFS[0].mood, say: DEFS[0].frase, steps: barra, settings: false, logoHref: '#/inicio',
    back: () => (paso > 0 ? ir(paso - 1) : salir()),
    title: DEFS[0].titulo, content: [vista(0).el], footer: [atras, siguiente],
  });
  escena.top.lastChild.replaceWith(saltar);
  escena.titleEl.parentElement.append(hueco);
  atras.hidden = true;

  async function ir(i, { animar = true } = {}) {
    i = Math.max(0, Math.min(DEFS.length - 1, i));
    if (i === paso) return;
    const prev = paso; paso = i;
    vista(prev).leave?.();
    barra.setCurrent(i);
    escena.setTitle(DEFS[i].titulo);
    escena.say(DEFS[i].frase, DEFS[i].mood, 0);
    atras.hidden = i === 0;
    siguiente.setLabel(i === DEFS.length - 1 ? (yaHecho ? '¡Entendido!' : '¡A jugar!') : 'Siguiente');
    const viejo = vista(prev).el, nuevo = vista(i).el, dir = i > prev ? 1 : -1;
    if (animar && viejo.isConnected) await animate(viejo, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-28 * dir}px)` }], { duration: 120, easing: 'in', fill: 'none' }).finished;
    if (paso !== i) return;
    escena.body.replaceChildren(nuevo);
    hueco.replaceChildren(vista(i).slot ?? '');
    escena.footer.querySelector('.tutorial-retry')?.remove();
    if (vista(i).extra) siguiente.before(vista(i).extra);
    if (animar) animate(nuevo, [{ opacity: 0, transform: `translateX(${36 * dir}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'spring', fill: 'none' });
    vista(i).enter?.();
    escena.el.closest('.view')?.scrollIntoView?.({ block: 'start' });
    window.scrollTo({ top: 0 });
  }

  function avanzar() {
    if (terminando) return;
    if (vista(paso).canLeave?.() === false) return;
    if (paso < DEFS.length - 1) return ir(paso + 1);
    return terminar(true);
  }

  /** Marca el tutorial como visto (solo la primera vez) y sale. `celebrar`: llegó hasta el final. */
  async function terminar(celebrar) {
    if (terminando) return;
    terminando = true;
    vista(paso).leave?.();
    if (celebrar) { ctx.sfx.play('win'); ctx.particles.confetti({ count: 90 }); escena.say(yaHecho ? '¡Repaso terminado! Ya lo sabes todo.' : '¡Ya sabes jugar al Trivial! ¡A conquistar la galaxia!', 'celebrate', 0); }
    if (!yaHecho) {
      try {
        const res = await ctx.api.post('/me/flags', { key: 'tutorialDone', value: true });
        ctx.session.patch({ flags: res.flags });
      } catch (e) {
        if (e.name === 'AbortError') return;
        if (ctx.api.is(e, 'unauthorized')) return;                         // la app ya cierra la sesión y lleva a la portada
        toast.warn('No he podido guardar que ya has visto el tutorial. Puede que te lo vuelva a enseñar.', { id: 'tutorial' });
      }
    }
    if (celebrar) { try { await wait(700, ctx.signal); } catch { return; } }
    await ctx.navigate(yaHecho ? (ctx.query.volver === 'ayuda' ? '/ayuda' : '/inicio') : '/inicio', { replace: true, transition: 'zoom' });
  }

  async function salir() {
    if (terminando) return;
    if (yaHecho) return terminar(false);
    const ok = await confirmDialog({
      title: '¿Saltar el tutorial?', icon: 'saltar',
      message: 'Podrás verlo cuando quieras desde Ayuda.',
      confirmLabel: 'Sí, saltar', cancelLabel: 'Seguir aprendiendo',
    });
    if (ok) return terminar(false);
  }

  ctx.keys({
    ArrowRight: () => { if (!document.activeElement?.closest?.('[role=radiogroup], .answers, .powerup-bar')) siguiente.press(); },
    ArrowLeft: () => { if (paso > 0 && !document.activeElement?.closest?.('[role=radiogroup], .answers, .powerup-bar')) atras.press(); },
    Escape: () => salir(),
  });

  vista(0).enter?.();
  return {
    el: escena.el,
  };
}
