// TriviGalaxia — el JEFE de un planeta (nivel 10 de la Campaña): panel de combate, entrada y final.
//
//   const boss = BossPanel(pack, { energy: 1 });     // retrato + nombre + barra de energía
//   boss.hit(nuevaEnergia)    // acierto: el jefe recibe el golpe (se sacude, pierde energía, cambia de ánimo)
//   boss.taunt()              // fallo: el jefe se ríe un poquito (nunca asusta)
//   boss.defeat()             // victoria: energía a cero y ánimo «vencido»
//   await bossIntro(ctx, { pack, game })             // entrada dramática pero simpática (el reloj aún no corre)
//   await bossOutro(ctx, { pack, won, summary })     // escena de victoria o de «casi»

import { h, animate, wait, reducedMotion, fmtNumber } from '/js/core/dom.js';
import { Button, ProgressBar, SpeechBubble, Chip } from '/js/ui/index.js';
import { bossEl, guideEl } from '/js/art/index.js';
import { bossName, shortPlanet } from './textos.js';
import { bossLine } from './jefe-frases.js';

const moodFor = (energy) => (energy <= 0 ? 'vencido' : energy <= 0.5 ? 'danado' : 'desafiante');

/**
 * Panel del jefe durante la partida. En pantallas anchas se coloca a la derecha de la zona de juego (frente a Lumi);
 * en el resto es una tira compacta encima de la pregunta (lo decide css/views/partida.css).
 */
export function BossPanel(pack, { energy = 1 } = {}) {
  let value = Math.max(0, Math.min(1, energy));
  let mood = moodFor(value);
  const art = h('div.partida-boss__art', { aria: { hidden: 'true' } }, bossEl(pack, { size: null, mood, animated: true }));
  const bar = ProgressBar({ value, color: 'bad', size: 'md', shine: false, ariaLabel: 'Energía del jefe' });
  const pct = h('span.partida-boss__pct', `${Math.round(value * 100)} %`);
  const el = h('aside.partida-boss', { aria: { label: `${bossName(pack)}. Energía: ${Math.round(value * 100)} %` } },
    art,
    h('div.partida-boss__info',
      h('span.partida-boss__kicker', 'Jefe del planeta'),
      h('strong.partida-boss__name', bossName(pack)),
      h('div.partida-boss__bar', bar, pct)));

  function setMood(m) {
    if (m === mood) return;
    mood = m;
    art.replaceChildren(bossEl(pack, { size: null, mood, animated: true }));
    animate(art, [{ transform: 'scale(.82)' }, { transform: 'scale(1.08)', offset: .6 }, { transform: 'scale(1)' }], { duration: 420, easing: 'out', fill: 'none' });
  }
  function setEnergy(v) {
    value = Math.max(0, Math.min(1, v));
    bar.setValue(value);
    pct.textContent = `${Math.round(value * 100)} %`;
    el.setAttribute('aria-label', `${bossName(pack)}. Energía: ${Math.round(value * 100)} %`);
    el.classList.toggle('is-low', value > 0 && value <= 0.25);
    setMood(moodFor(value));
  }
  el.hit = (v) => {
    animate(art, [{ transform: 'translateX(0) rotate(0)' }, { transform: 'translateX(9px) rotate(5deg)', offset: .2 }, { transform: 'translateX(-7px) rotate(-4deg)', offset: .45 }, { transform: 'translateX(4px) rotate(2deg)', offset: .7 }, { transform: 'none' }], { duration: 460, easing: 'out', fill: 'none' });
    el.classList.remove('is-hit'); void el.offsetWidth; el.classList.add('is-hit');
    setEnergy(v);
    return el;
  };
  el.taunt = () => {
    animate(art, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-10px) scale(1.07)', offset: .3 }, { transform: 'translateY(0) scale(1)', offset: .55 }, { transform: 'translateY(-5px) scale(1.03)', offset: .78 }, { transform: 'none' }], { duration: 620, easing: 'out', fill: 'none' });
    return el;
  };
  el.defeat = () => { setEnergy(0); return el; };
  el.setEnergy = setEnergy;
  el.artEl = art;
  Object.defineProperty(el, 'energy', { get: () => value });
  return el;
}

/** Escena a pantalla completa (dentro de la vista). Devuelve { el, close() }. */
function scene(ctx, host, { kind, art, kicker, title, bubble, chips, extra, button }) {
  const btn = Button({ label: button.label, size: 'lg', shine: true, sound: 'clickBig', icon: button.icon, attrs: { 'data-autofocus': '' }, onClick: () => button.onClick() });
  const artBox = h('div.partida-scene__art', { aria: { hidden: 'true' } }, art);
  const body = h('div.partida-scene__body',
    kicker ? h('p.partida-scene__kicker', kicker) : null,
    h('h2.partida-scene__title', { tabindex: '-1' }, title),
    bubble ? SpeechBubble({ text: bubble, tail: 'top' }) : null,
    chips?.length ? h('div.partida-scene__chips', chips) : null,
    extra ?? null,
    h('div.partida-scene__actions', btn));
  const el = h('div', { class: ['partida-scene', `partida-scene--${kind}`], role: 'dialog', aria: { modal: 'true', label: title } }, h('div.partida-scene__box', artBox, body));
  host.appendChild(el);
  // lo de detrás no se puede tocar mientras dura la escena
  const behind = [...host.children].filter((c) => c !== el);
  behind.forEach((c) => c.setAttribute('inert', ''));
  animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  if (!reducedMotion()) {
    animate(artBox, [{ opacity: 0, transform: 'translateY(-120%) scale(.6) rotate(-10deg)' }, { opacity: 1, transform: 'translateY(6%) scale(1.08) rotate(3deg)', offset: .55 }, { opacity: 1, transform: 'translateY(-3%) scale(.97) rotate(-1deg)', offset: .78 }, { opacity: 1, transform: 'none' }], { duration: 760, easing: 'ease-out', fill: 'backwards' });
    [...body.children].forEach((c, i) => animate(c, [{ opacity: 0, transform: 'translateY(18px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 480 + i * 110, easing: 'spring', fill: 'backwards' }));
  }
  requestAnimationFrame(() => { try { btn.focus({ preventScroll: true }); } catch { /* */ } });
  let closed = false;
  return {
    el, artBox, button: btn,
    async close() {
      if (closed) return; closed = true;
      behind.forEach((c) => c.removeAttribute('inert'));
      await animate(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.04)' }], { duration: 200, easing: 'in' }).finished;
      el.remove();
    },
  };
}

/** Entrada del jefe. Resuelve cuando el jugador pulsa «¡A por él!». */
export function bossIntro(ctx, { host, pack, game }) {
  return new Promise((resolve) => {
    const total = game.total ?? 12, lives = game.maxLives ?? 3;
    const sc = scene(ctx, host, {
      kind: 'intro',
      art: bossEl(pack, { size: null, mood: 'desafiante', animated: true }),
      kicker: `Nivel 10 · ${pack?.name ?? 'Campaña'}`,
      title: `¡${bossName(pack)}!`,
      bubble: bossLine(pack, 'intro', { total }) ?? `¡Jo, jo, jo! Nadie conquista ${shortPlanet(pack)} sin superar mis ${total} preguntas.`,
      chips: [Chip({ icon: 'ayuda', label: `${total} preguntas` }), Chip({ icon: 'corazon', label: `${lives} vidas` }), Chip({ icon: 'estrella', label: 'Cada vez más difíciles' })],
      button: { label: '¡A por él!', icon: 'rayo', onClick: async () => { await sc.close(); resolve(); } },
    });
    ctx.onCleanup(() => { sc.el.remove(); resolve(); });
    ctx.sfx.play('whoosh');
    ctx.timeout(() => { if (!sc.el.isConnected) return; ctx.sfx.play('pop'); if (!reducedMotion()) ctx.fx.shake(sc.el, { intensity: 6, duration: 320 }); }, 420);
  });
}

/** Final del combate: victoria (jefe vencido, fuegos artificiales) o «casi» (el jefe resiste, Lumi anima). */
export function bossOutro(ctx, { host, pack, won, summary }) {
  return new Promise((resolve) => {
    const total = summary?.total ?? 12, correct = summary?.correct ?? 0;
    const first = !!summary?.adventure?.firstClear;
    const art = won
      ? h('div.partida-scene__duo', bossEl(pack, { size: null, mood: 'vencido', animated: true }), h('span.partida-scene__lumi', guideEl({ size: null, mood: 'celebrate', animated: true })))
      : h('div.partida-scene__duo', bossEl(pack, { size: null, mood: correct >= total / 2 ? 'danado' : 'desafiante', animated: true }), h('span.partida-scene__lumi', guideEl({ size: null, mood: 'cheer', animated: true })));
    const sc = scene(ctx, host, {
      kind: won ? 'win' : 'lose',
      art,
      kicker: won ? (first ? '¡Planeta conquistado!' : '¡Otra vez campeón!') : 'El jefe ha resistido… por ahora',
      title: won ? `¡Has vencido al ${bossName(pack)}!` : '¡Casi lo tienes!',
      bubble: won
        ? (bossLine(pack, 'won') ?? `¡Me rindo! ${shortPlanet(pack)} ya tiene quien lo cuide.`)
        : (correct > 0 ? `¡Uf! Me has dado ${fmtNumber(correct)} ${correct === 1 ? 'golpe' : 'golpes'}. ¡Otro intento y a lo mejor me ganas!` : (bossLine(pack, 'none') ?? '¡Ja! Vuelve cuando quieras, te espero.')),
      chips: won
        ? [Chip({ icon: 'check', label: `${correct} de ${total} aciertos`, variant: 'ok' }), Chip({ icon: 'corazon', label: `${summary?.lives ?? 0} ${summary?.lives === 1 ? 'vida' : 'vidas'} de sobra` })]
        : [Chip({ icon: 'check', label: `${correct} de ${total} aciertos` }), Chip({ icon: 'cerebro', label: 'Los fallos van a tu Repaso' })],
      button: { label: won ? 'Ver mis premios' : 'Continuar', icon: won ? 'regalo' : null, onClick: async () => { await sc.close(); resolve(); } },
    });
    ctx.onCleanup(() => { sc.el.remove(); resolve(); });
    if (won) {
      ctx.sfx.play('win');
      ctx.music.play('victoria', { then: 'menu' });
      ctx.timeout(() => { if (sc.el.isConnected) { ctx.particles.fireworks({ bursts: 5 }); ctx.particles.confetti({ count: 120 }); } }, 500);
    } else {
      ctx.sfx.play('lose');
      ctx.music.play('menu', { fade: 1.2 });
    }
    void wait;
  });
}
