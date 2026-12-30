// TriviGalaxia · «El Gran Viaje» · LA PREGUNTA: encima del tablero, para quien juega y para los demás, con las piezas de siempre (ui/).
//
//   QuestionPanel(env, v) → { el, open, update(game, you), close(), pause(on), resend(), destroy() }
//     update()   en `pregunta`, `solucion`, `ballena-pregunta` y `ballena-segunda` (quien falló): pinta la de `you.question`. Lo demás, close()
//
// Cada cual ve la suya: con su dificultad y su formato. De los demás solo se sabe si han contestado. La respuesta buena llega con la solución.
import { h, mount, fx, reducedMotion, wait } from '/js/core/dom.js';
import { AnswerGrid, Button, FormatBoard, NewVersion, QuestionCard, TimerRing, TrueFalse, isNewFormat, knowsQuestion, showVerdict } from '/js/ui/index.js';
import { avatarEl, icon, planetEl } from '/js/art/index.js';
import { shortName } from '/js/art/tablero.js';
import { listen } from '/js/core/listen.js';
import { explainTitle } from '/js/views/partida/textos.js';
import { BOARD_POINTS } from '/shared/tablero/online.js';
import { enterError, faceOf } from './comun.js';

const OUT = 260;                   // lo que tarda en irse el panel (.via-q.is-out)

export function QuestionPanel(env, v) {
  const { ctx, br } = env;
  let q = null, key = '', kind = 'multiple', sent = null, restoring = false, timeUp = false, revealed = false, lost = false, clockKey = '', turn = 0, dead = false, open = false, goodbye = 0, closed = 0;

  const ring = TimerRing({ size: '4.4rem', warnAt: 5, sound: true, onEnd: onTimeEnd });
  const card = QuestionCard({ text: '', onSpeak: () => { if (q) { listen.stop(); speak({ force: true }); } } });
  const grid = AnswerGrid({ options: [], onSelect: (i) => submit(i) }), tf = TrueFalse({ onSelect: (x) => { if (!restoring) submit(x); } }), fmt = FormatBoard({ onSelect: (x) => submit(x) });
  const planet = h('span.tb-q__planet'), small = h('small'), title = h('b'), prize = h('span.tb-q__prize');
  const who = h('div.tb-q__who', planet, h('div.tb-q__txt', small, title), prize);
  const faces = h('ul.via-contestan', { aria: { label: 'Quién ha contestado' } }), status = h('p.via-estado', { role: 'status', aria: { live: 'polite' } });
  const next = h('div.tb-q__next.via-seguir'), before = h('p.via-antes', { hidden: true });
  const exit = h('button.via-volver.via-q__salir', { type: 'button', aria: { label: 'Salir de la partida' }, 'on:click': () => { ctx.sfx.play('back'); env.exit(); } }, icon('atras', { size: 24 }));
  // se desplaza solo lo de en medio: arriba quién juega y el reloj, abajo los botones, y nada queda debajo de nada
  const answers = h('div.via-respuestas', grid, tf, fmt), body = h('div.via-q__cuerpo', before, card, answers);
  const col = h('div.tb-q__col', h('div.via-q__alto', exit, who, ring), body, h('div.via-q__abajo', h('div.via-q__pie', fmt.actions, status, faces), next));
  /** Si queda algo por debajo (letra grande, pantalla baja), se dice: con una flecha, que se quita al bajar. Cuenta lo que hay que ver, no el aire del final. */
  const below = () => { const end = body.getBoundingClientRect().bottom + 8; return [card, card.querySelector('.qcard__explain'), answers].some((n) => n && n.getBoundingClientRect().bottom > end); };
  let again = 0; const more = () => { if (!below()) body.classList.remove('hay-mas'); clearTimeout(again); again = setTimeout(() => body.classList.toggle('hay-mas', below()), 500); };      // se pone con todo quieto: lo que entra dando un salto cuenta como más alto
  body.addEventListener('scroll', more, { passive: true });
  const watch = 'ResizeObserver' in window ? new ResizeObserver(more) : null; for (const n of [body, ...body.children]) watch?.observe(n);
  const el = h('div.tb-q.via-q', { role: 'region', aria: { label: 'Pregunta' } }, h('div.tb-q__veil'), col);

  /* ---------- voz y sonido ---------- */
  const hush = () => { turn++; listen.stop(); ctx.tts.cancel?.(); };
  const speak = (opts) => (isNewFormat(q.t) ? ctx.tts.speakFormat(q, opts) : ctx.tts.speakQuestion(q.q, q.options ?? ['Verdadero', 'Falso'], { ...opts, pictures: !!q.optionImages }));
  /** Primero el sonido y luego la voz: nunca a la vez. */
  async function present() {
    const mine = ++turn, here = () => !dead && open && mine === turn && !revealed && chosen() == null;
    await wait(60);
    if (!here()) return;
    if (q.sound?.src) { if (await card.sound.auto() !== 'stopped' && here()) speak(); } else speak();
  }

  /* ---------- contestar ---------- */
  /** Lo que he mandado (null: nada). `false`: he pasado, porque el mapa no baja (ui/map.js). */
  const chosen = () => (kind === 'format' ? sent : kind === 'truefalse' ? tf.chosen : grid.chosen);
  const lock = () => { grid.lock(); tf.lock(); fmt.lock(); };
  function restore(answer) {
    if (answer == null && kind !== 'format') return;
    if (kind === 'format') { sent = answer ?? false; if (sent) fmt.setValue(sent); fmt.lock(); fmt.actions.classList.add('is-done'); } else if (kind === 'multiple') grid.select(answer);
    else if (typeof answer === 'boolean' && tf.chosen === null) { restoring = true; try { tf.press(answer); } finally { restoring = false; } }
  }
  function setAnswers() {
    kind = isNewFormat(q.t) ? 'format' : q.t === 'truefalse' ? 'truefalse' : 'multiple';
    grid.hidden = kind !== 'multiple'; tf.hidden = kind !== 'truefalse'; fmt.hidden = fmt.actions.hidden = kind !== 'format'; fmt.actions.classList.remove('is-done');
    sent = null;
    if (kind === 'format') fmt.setQuestion(q, { animate: true }); else if (kind === 'multiple') grid.setOptions(q.options ?? [], { animate: true, images: q.optionImages }); else { tf.reset(); fx.popIn(tf); }
  }
  async function submit(answer) {
    if (dead || !open || revealed) return;
    const was = key;
    hush(); lost = false;
    if (kind === 'format') { sent = answer ?? false; fmt.lock(); fmt.actions.classList.add('is-done'); }
    paintStatus();
    try { await br.act('answer', { answer: kind === 'format' ? answer || null : answer }); } catch (e) {
      if (dead || was !== key || revealed) return;
      if (e.isNetwork || e.code === 'timeout') { lost = true; paintStatus(); return; }          // se manda otra vez al volver
      enterError(ctx, e, env.go);
      if (!timeUp) setAnswers();
    }
    if (was === key) paintStatus();
  }
  function onTimeEnd() {
    if (dead || !open || revealed || br.updating || br.room?.restart) return;
    timeUp = true; card.closeZoom();
    if (chosen() == null) {
      lock();
      const done = kind === 'format' ? fmt.value() : null;          // unir, ordenar y escribir: cuenta lo que haya hecho
      if (done != null) { submit(done); return; }
    }
    paintStatus();
  }

  /* ---------- quién y cómo va ---------- */
  function paintWho({ question: x, turn: whose }) {
    const pack = v.packOf(x.packId ?? q.packId), p = v.pawns[whose], me = p && whose === v.index, whale = x.kind === 'whale';
    el.style.setProperty('--c0', pack?.colors[0] ?? '#7BE7F7'); el.style.setProperty('--pc', p?.color ?? '#7BE7F7');
    mount(planet, pack ? planetEl(pack, { size: null, face: true, animated: false }) : null);
    small.textContent = whale ? (x.try > 1 ? 'La ballena · otra oportunidad' : 'Si aciertas, viajas en la ballena') : x.try > 1 ? 'Segunda pregunta' : x.why === 'final' ? 'Gran Estrella · pregunta final' : x.why === 'emblema' ? `Emblema de ${pack ? shortName(pack) : ''}` : x.why === 'lumi' ? 'Casilla de Lumi' : pack ? `Pregunta de ${shortName(pack)}` : 'Pregunta';
    mount(title, whale ? '¡Contestáis todos!' : me ? [face(p), '¡Contestas tú!'] : [face(p), h('span', `Juega ${p?.name ?? ''}`)]);
    who.classList.toggle('es-mio', !!me);
    mount(prize, !whale && x.why === 'emblema' && pack ? v.icon('station', { pack, size: null }) : x.why === 'final' ? v.icon('star', { size: null }) : null);
  }
  const face = (p) => (p ? h('span.tb-q__av', avatarEl(p.avatar, { size: null })) : null);
  let facesKey = '';
  function paintFaces({ question: x }) {
    const here = v.pawns.map((p, i) => ({ p, i })).filter(({ p }) => !p.gone && !p.away), k = `${here.map(({ p }) => p.id)}|${x.answered}`;
    if (k === facesKey) return;
    facesKey = k;
    mount(faces, here.map(({ p, i }) => { const ok = x.answered.includes(p.id); return h('li', { class: { 'ha-contestado': ok }, aria: { label: `${p.name}: ${ok ? 'ya ha contestado' : 'pensando'}` } }, faceOf(p, { i }), ok ? h('i', { aria: { hidden: 'true' } }, icon('check', { size: 14 })) : null); }));
  }
  function paintStatus() {
    const game = br.game, x = game?.question;
    if (!x || revealed) return;
    const mineTurn = game.turn === v.index && x.kind === 'turn', p = v.pawns[game.turn];
    const text = lost ? 'Sin conexión: tu respuesta se mandará al volver.' : chosen() === false && kind === 'format' ? 'No pasa nada: seguimos enseguida.' : chosen() != null ? (timeUp && kind === 'format' ? '¡Tiempo! Cuenta lo que has hecho.' : br.you?.question?.taken ? '¡Respuesta enviada!' : 'Enviando tu respuesta…') : timeUp ? '¡Tiempo! Vamos a ver la respuesta…'
      : x.closing && !mineTurn ? `${x.kind === 'turn' && p ? `${p.name} ya ha contestado.` : 'Casi todos han contestado.'} ¡Date prisa!` : mineTurn ? (x.why === 'emblema' ? '¡Si aciertas, el emblema es tuyo!' : x.why === 'final' ? '¡Si aciertas, ganas el viaje!' : `Si aciertas, +${BOARD_POINTS.turn} puntos.`) : x.kind === 'whale' ? 'Piensa con calma.' : `Contesta tú también: +${BOARD_POINTS.others} puntos.`;
    if (status.textContent !== text) status.textContent = text;
    status.classList.toggle('es-enviada', chosen() != null);
  }
  function syncClock(game) {
    const k = `${key}|${game.endsAt}|${!!br.room?.restart}`;
    if (k === clockKey) return;
    clockKey = k;
    if (br.room?.restart || br.updating) { ring.stop(); return; }
    const left = br.left(game.endsAt);
    if (left > 300) timeUp = false;
    if (revealed || left <= 0) { ring.set(0, game.ms); if (!revealed && !timeUp) onTimeEnd(); return; }
    ring.start(Math.max(game.ms, left), { endsAt: br.toLocal(game.endsAt) });
  }

  /* ---------- la solución ---------- */
  function reveal(game, you, live) {
    const { solution: s, correct, answer } = you.question, x = game.question, p = v.pawns[game.turn], mineTurn = game.turn === v.index && x.kind === 'turn';
    revealed = true; hush(); ring.stop(); ring.set(0, game.ms || 1); card.closeZoom(); lost = false;
    if (kind === 'format') { fmt.reveal({ correct: s.correctAnswer, chosen: answer, ok: !!correct, near: false, texts: s.texts, animate: live }); fmt.actions.hidden = true; } else if (kind === 'multiple') { if (answer != null && grid.chosen == null) grid.select(answer); grid.reveal({ correct: s.correctAnswer, chosen: answer, texts: s.texts }); } else tf.reveal({ correct: s.correctAnswer, chosen: answer });
    lock();
    const verdict = answer == null ? null : !!correct, points = x.kind === 'whale' ? BOARD_POINTS.whale : mineTurn ? BOARD_POINTS.turn : BOARD_POINTS.others;
    if (live) {
      if (verdict) { ctx.sfx.play('correct', { combo: 1 }); showVerdict(true, { points, at: card }); } else { if (verdict === null) ctx.sfx.play('timeUp'); else ctx.sfx.play('wrong'); showVerdict(verdict, { at: card, ...(verdict === null ? you.question.taken && { text: '¡Seguimos!' } : ['write', 'tap', 'clock', 'pay'].includes(q.t) && { text: '¡La próxima sale!' }) }); }
    }
    const explain = () => { if (!dead && revealed) card.showExplanation(s.explanation || 'Mira cómo era.', { correct: verdict, say: s.say, title: verdict === false && kind === 'format' ? explainTitle({ correct: false, share: null, points: 0 }, q) ?? undefined : undefined }); el.classList.add('is-explained'); };
    if (live) wait(650).then(explain); else explain();
    // qué pasa con quien juega: sin reñir y sin quitar nada
    const pack = v.packOf(x.packId ?? q.packId), planetName = pack ? shortName(pack) : '', name = p?.name;
    const again = x.next === 'segunda';
    status.classList.toggle('es-enviada', !!x.right);
    status.textContent = x.kind === 'whale' ? '' : x.right
      ? (x.why === 'emblema' ? (mineTurn ? `¡El emblema de ${planetName} es tuyo!` : `¡${name} gana el emblema de ${planetName}!`) : x.why === 'final' ? (mineTurn ? '¡Has llegado a lo más alto!' : `¡${name} ha conquistado la Gran Estrella!`) : mineTurn ? '¡Bien hecho!' : `${name} suma puntos.`)
      : again ? (mineTurn ? '¡No pasa nada! Tienes otra pregunta.' : `${name} tiene otra pregunta. ¡Tú también!`) : x.why === 'emblema' ? (mineTurn ? 'El emblema te espera: en tu próximo turno, otra vez.' : `El emblema de ${planetName} sigue ahí.`) : '¡Seguimos el viaje!';
    const first = again && v.learn('segunda'); if (first) status.textContent = first;
    mount(next, mineTurn && game.phase === 'solucion' ? Button({ label: again ? '¡Otra pregunta!' : 'Seguir', size: 'lg', dataset: { act: 'seguir' }, onClick: (ev) => { ev?.currentTarget?.blur?.(); br.act('next').catch(() => {}); mount(next); } }) : null);
    if (v.keys) next.querySelector('button')?.focus({ preventScroll: true });
  }

  function show() {
    if (open) return;
    open = true; clearTimeout(goodbye); el.classList.remove('is-out'); v.app.append(el); v.cover(true);
    ctx.sfx.play('pop');
  }
  return {
    el,
    get open() { return open; },
    /** Lo que le queda para acabar de irse, en ms: lo que venga detrás no se ve hasta entonces. */
    get leaving() { return el.isConnected && !open ? Math.max(0, OUT - (performance.now() - closed)) : 0; },
    update(game, you) {
      const mine = you.question;
      if (!mine?.q) { this.close(); return; }
      const k = `${game.id}:${mine.q.id}:${game.question?.try ?? 1}`;
      if (!knowsQuestion(mine.q)) { mount(col, NewVersion({ text: 'Recarga la página para seguir jugando. Tu sitio está guardado.' })); show(); return; }
      const fresh = k !== key;
      if (fresh) {
        key = k; q = mine.q; timeUp = revealed = lost = false; clockKey = ''; facesKey = ''; el.classList.remove('is-explained'); mount(next);
        before.hidden = !mine.before; mount(before, mine.before ? [h('b', 'La de antes: '), mine.before] : null);
        const pack = v.packOf(q.packId);
        card.hideExplanation?.();
        card.setQuestion({ text: q.q, image: q.image, category: pack?.name ?? null, categoryIcon: pack ? planetEl(pack, { size: 30, animated: false }) : null, difficulty: null, sound: q.sound, soundTyping: q.t === 'write', soundId: k }, { animate: false });          // sin fundido: se vería un instante el enunciado de antes
        const format = isNewFormat(q.t), cortas = q.image && !q.optionImages && q.options?.every((o) => String(o).length <= 22 && String(o).split(/\s+/).every((word) => word.length <= 11));      // como setMedia() (ui/hud.js)
        for (const [c, on] of [['has-qimg', q.image], ['has-oimg', q.optionImages], ['has-format', format], ['has-cortas', cortas], ['va-al-lado', format ? q.t === 'write' && q.kind === 'number' : q.image]]) el.classList.toggle(c, !!on);
        el.dataset.format = q.t;
        setAnswers(); show(); body.scrollTop = 0;
        if (v.keys) { const t = card.querySelector('.qcard__text'); t?.setAttribute('tabindex', '-1'); t?.focus({ preventScroll: true }); }
        if (!mine.solution && !br.room?.restart) present();
      }
      paintWho(game); paintFaces(game);
      if (mine.taken && chosen() == null) restore(mine.answer);
      if (mine.solution) { if (!revealed) reveal(game, you, !fresh); } else {
        // tras una caída o una actualización el servidor puede no tener lo que contesté: se manda otra vez
        if (!mine.taken && chosen() != null && (lost || br.room?.restart)) { lost = true; if (!br.room?.restart && br.left(game.endsAt) > 0) submit(chosen()); }
        paintStatus(); if (br.room?.restart) lock(); else if (chosen() == null && !timeUp) { grid.unlock(); tf.unlock(); fmt.unlock(); }
      }
      syncClock(game);
    },
    /** Un mensaje ligero: alguien ha contestado. */
    answered(game) { if (!open || !game.question || revealed) return; paintFaces(game); syncClock(game); paintStatus(); },
    pause(on) { card.inert = on; if (on) { hush(); ring.stop(); lock(); clockKey = ''; } },
    close({ now = false } = {}) {
      if (!open) return;
      open = false; key = ''; hush(); ring.stop(); card.closeZoom();
      v.cover(false);
      clearTimeout(goodbye);
      if (now || reducedMotion()) { el.remove(); return; }
      // el panel se usa otra vez en la pregunta siguiente: la despedida es solo una clase (tb-fadeout), que show() quita. Con animate() se quedaba
      // en opacidad 0 para siempre (fill «both») y desde la segunda pregunta no se veía nada
      el.classList.add('is-out');
      closed = performance.now(); goodbye = setTimeout(() => { if (!open) el.remove(); }, OUT);
    },
    destroy() { dead = true; watch?.disconnect(); clearTimeout(again); clearTimeout(goodbye); hush(); ring.stop(); open = false; el.remove(); },
  };
}
