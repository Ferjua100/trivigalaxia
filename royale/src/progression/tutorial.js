// Tutorial guiado (estado persistente en save.flags.tutorial = { step, done, chestUid, gifted, ... }).
// Pasos: bienvenida → 3 batallas de práctica → «¡Ya puedes subir copas!» → cofres → mejorar carta → mazo → paseo → hecho.
// La lógica es pura y testeable; la interfaz (entrenador, lecciones) vive en src/ui/tutorial/.
// Eventos: tutorial:step { step, prev }, tutorial:done { skipped }, tutorial:practiceWon { index, replay }.

export const TUTORIAL_FLOW = ['welcome', 'battle1', 'battle2', 'battle3', 'unlocked', 'chest', 'upgrade', 'deck', 'tour', 'done'];
export const PRACTICE_STEPS = ['battle1', 'battle2', 'battle3'];
/** Gemas de regalo al terminar el tutorial (para adelantar cofres). */
export const TUTORIAL_FINAL_GOLD = 30;
/** Carta que se mejora en la lección de mejoras (común del mazo inicial) y carta nueva para la lección de mazo. */
export const UPGRADE_CARD = 'aprendiz_escudo';
export const GIFT_CARD = 'duendes_lanceros';

const idx = (step) => TUTORIAL_FLOW.indexOf(step);

/**
 * Estado del tutorial a partir de la partida. Las partidas que ya tenían el tutorial antiguo hecho
 * (flags.tutorialDone), trofeos o victorias se consideran terminadas (no se obliga a nadie a repetirlo).
 */
export function normalizeTutorial(save = {}) {
  const t = save.flags?.tutorial;
  if (t && typeof t === 'object' && TUTORIAL_FLOW.includes(t.step)) {
    const done = !!t.done || t.step === 'done';
    return { chestUid: null, gifted: false, ...t, step: done ? 'done' : t.step, done };
  }
  const veteran = !!save.flags?.tutorialDone || (save.trophies || 0) > 0 || (save.stats?.wins || 0) > 0;
  return veteran ? { step: 'done', done: true, chestUid: null, gifted: false } : { step: 'welcome', done: false, chestUid: null, gifted: false };
}

/** Paso siguiente del flujo (o 'done'). */
export function nextStepOf(step) {
  const i = idx(step);
  return i < 0 || i >= TUTORIAL_FLOW.length - 1 ? 'done' : TUTORIAL_FLOW[i + 1];
}

/** ¿Siguen cerradas las batallas por trofeos (no se han ganado las 3 prácticas)? */
export function isRankedLocked(t) {
  if (!t || t.done) return false;
  return idx(t.step) >= 0 && idx(t.step) <= idx('battle3');
}

/** Índice (0..2) de la batalla de práctica que toca en este paso, o -1. */
export function practiceIndexOf(step) { return PRACTICE_STEPS.indexOf(step); }

/** Resultado de una batalla de práctica → { advance: bool, nextStep, reward } (puro). */
export function practiceOutcome(t, { index, result, replay = false }, practice = []) {
  const won = result === 'win';
  const current = practiceIndexOf(t?.step);
  const counts = won && !replay && !t?.done && current === index;
  return { advance: counts, nextStep: counts ? nextStepOf(t.step) : t?.step, reward: counts ? (practice[index]?.reward || null) : null };
}

export function createTutorial(ctx) {
  const content = () => ctx.content || {};
  const mode = () => content().modesById?.tutorial || null;
  const emit = (e, p) => ctx.bus?.emit?.(e, p);

  function get() { return normalizeTutorial(ctx.store.get()); }
  function patch(fn) {
    ctx.store.update((s) => {
      s.flags ||= {};
      const t = normalizeTutorial(s);
      fn(t);
      s.flags.tutorial = t;
      if (t.done) s.flags.tutorialDone = true;
    });
  }
  // Fija el estado normalizado al arrancar (las partidas antiguas quedan marcadas como terminadas).
  if (!ctx.store.get().flags?.tutorial) patch(() => {});

  function setStep(step) {
    const prev = get().step;
    if (prev === step) return;
    patch((t) => { t.step = step; if (step === 'done') t.done = true; });
    emit('tutorial:step', { step, prev });
  }

  function practiceList() { return mode()?.practice || []; }
  function practice(i) { return practiceList()[i] || null; }

  /** Parámetros para la pantalla de combate de la batalla de práctica i. */
  function battleParams(i, { replay = false } = {}) {
    const p = practice(i);
    if (!p) return null;
    const starter = content().progression?.newPlayer?.deck || [];
    const deck = p.deck === 'starter' ? starter : p.deck;
    const arenaId = content().arenas?.[0]?.id;
    return {
      modeId: 'tutorial', arenaId, difficulty: 'easy', seed: 1000 + i,
      playerDeck: deck.slice(), playerLevels: Object.fromEntries(deck.map((id) => [id, 1])),
      aiDeck: (p.aiDeck || []).slice(), modifiers: { ...(p.modifiers || {}) }, rules: { ...(p.rules || {}) },
      opponentName: p.opponent || 'Rival de prácticas',
      tutorial: { index: i, replay: !!replay, id: p.id, name: p.name, total: practiceList().length },
    };
  }

  const api = {
    TUTORIAL_FLOW,
    get, step: () => get().step, isDone: () => get().done, isActive: () => !get().done,
    rankedLocked: () => isRankedLocked(get()),
    practiceIndex: () => practiceIndexOf(get().step),
    practice, practiceList, battleParams,
    set(fields) { patch((t) => Object.assign(t, fields)); },
    setStep,
    advance() { setStep(nextStepOf(get().step)); },
    lockReason() {
      const i = practiceIndexOf(get().step);
      return `¡Primero termina las batallas de práctica del tutorial${i >= 0 ? ` (${i + 1}/${practiceList().length || 3})` : ''}! Pulsa ¡BATALLA! en el inicio.`;
    },
    /** Si las batallas por trofeos siguen cerradas, avisa y devuelve true (para cortar el lanzamiento). */
    guardRanked() {
      if (!api.rankedLocked()) return false;
      try { ctx.audio?.play?.('error'); } catch { /* nada */ }
      ctx.ui?.toast?.show?.(api.lockReason(), { icon: '🎓', type: 'warn', duration: 3500 });
      return true;
    },
    /** Lanza la batalla de práctica que toca (desde ¡BATALLA!). */
    launchPractice() {
      const i = Math.max(0, practiceIndexOf(get().step));
      if (get().step === 'welcome') setStep('battle1');
      const params = battleParams(i);
      if (params) ctx.router.go('battle', params);
      return !!params;
    },
    /** Fin de una batalla de práctica: premio (solo la primera vez), avanza el paso. → GrantedSummary con .tutorial */
    onPracticeEnd(summary, info = {}) {
      const t = get();
      const index = info.index ?? 0;
      const out = practiceOutcome(t, { index, result: summary.result, replay: !!info.replay }, practiceList());
      let granted = { gold: 0, gems: 0, xp: 0, trophies: 0, cards: [], chests: [], cosmetics: [], convertedChests: [], trophyDelta: 0, newArenas: [], items: [] };
      if (out.reward) {
        try { granted = { ...granted, ...(ctx.rewards?.grant?.(out.reward, `tutorial:practice${index + 1}`) || {}) }; } catch (e) { console.warn('[tutorial] premio', e); }
        // El cofre de la batalla de prueba es el de la lección de cofres.
        if (out.reward.chest) {
          const mine = (ctx.chests?.list?.() || []).filter((c) => String(c.source || '').startsWith('tutorial:'));
          const c = mine[mine.length - 1];
          if (c) patch((s) => { s.chestUid = c.uid; });
        }
      }
      if (out.advance) {
        setStep(out.nextStep);
        emit('tutorial:practiceWon', { index, replay: false });
      } else if (summary.result === 'win' && info.replay) emit('tutorial:practiceWon', { index, replay: true });
      const p = practice(index);
      granted.tutorial = {
        index, total: practiceList().length, name: p?.name || '', replay: !!info.replay, won: summary.result === 'win',
        advanced: out.advance, unlockedRanked: out.advance && out.nextStep === 'unlocked',
        // Se saltó el tutorial durante esta práctica: no hay premio ni «siguiente práctica».
        skipped: !info.replay && !!t.done,
      };
      try { ctx.store.saveNow?.(); } catch { /* nada */ }
      return granted;
    },
    /** Saltar el tutorial (desde la bienvenida o el entrenador). */
    skip() {
      patch((t) => { if (!t.done) t.skippedAt = t.step; t.step = 'done'; t.done = true; t.skipped = true; });
      emit('tutorial:done', { skipped: true });
      try { ctx.store.saveNow?.(); } catch { /* nada */ }
    },
    /**
     * ¿Se puede volver al tutorial guiado completo? Solo si se saltó y aún no se ha jugado por trofeos
     * (volver a cerrar la Subida de trofeos a quien ya tiene copas no tendría sentido).
     */
    canRestart() {
      const t = get(); const s = ctx.store.get() || {};
      return !!t.done && !!t.skipped && !(s.trophies > 0) && !(s.stats?.ladderBattles > 0);
    },
    /** Vuelve al tutorial guiado donde se saltó (cofres, mejoras, mazo y regalos incluidos). → bool */
    restart() {
      if (!api.canRestart()) return false;
      const from = get().skippedAt;
      const step = TUTORIAL_FLOW.includes(from) && from !== 'done' ? from : 'welcome';
      ctx.store.update((s) => {
        s.flags ||= {};
        const t = normalizeTutorial(s);
        t.step = step; t.done = false; delete t.skipped; delete t.skippedAt;
        s.flags.tutorial = t;
        s.flags.tutorialDone = false;
      });
      emit('tutorial:step', { step, prev: 'done' });
      try { ctx.store.saveNow?.(); } catch { /* nada */ }
      return true;
    },
    /** Termina el tutorial con su regalo de monedas. → GrantedSummary */
    finish() {
      if (get().done) return null;
      let g = null;
      try { g = ctx.rewards?.grant?.({ gold: TUTORIAL_FINAL_GOLD }, 'tutorial:done') || null; } catch (e) { console.warn('[tutorial] regalo final', e); }
      if (!g) { try { ctx.wallet?.add?.({ gold: TUTORIAL_FINAL_GOLD }, 'tutorial:done'); } catch { /* nada */ } }
      patch((t) => { t.step = 'done'; t.done = true; });
      emit('tutorial:step', { step: 'done', prev: 'tour' });
      emit('tutorial:done', { skipped: false });
      try { ctx.store.saveNow?.(); } catch { /* nada */ }
      return g;
    },
    /**
     * Cofre de la lección: SIEMPRE el que se ganó en la batalla de prueba si sigue ahí (aunque otros también se estén abriendo:
     * el tutorial no termina gratis cofres del jugador). Si no está, uno sin reto matemático (prefiere el que antes acaba).
     */
    lessonChest() {
      const list = ctx.chests?.list?.() || [];
      const t = get();
      const usable = (c) => !!c && !c.def?.mathLock;
      const own = list.find((c) => c.uid === t.chestUid);
      if (usable(own)) return own;
      const unlocking = list.filter((c) => c.status === 'unlocking').sort((a, b) => a.remainingSec - b.remainingSec).find(usable);
      if (usable(unlocking)) return unlocking;
      return list.find((c) => usable(c) && c.status !== 'ready') || list.find(usable) || null;
    },
    /** Regalo de la lección de mejoras: fragmentos + oro justos para una mejora y una carta nueva. Una sola vez. */
    grantGift() {
      if (get().gifted) return null;
      const cost = ctx.cards?.upgradeCost?.(UPGRADE_CARD) || { shards: 2, gold: 0 };
      const st = ctx.cards?.state?.(UPGRADE_CARD) || { shards: 0 };
      const shards = Math.max(0, cost.shards - (st.shards || 0));
      const gold = Math.max(0, cost.gold - (ctx.wallet?.get?.().gold || 0));
      const reward = { cards: [] };
      if (shards > 0) reward.cards.push({ id: UPGRADE_CARD, shards });
      if (gold > 0) reward.gold = gold;
      if (!ctx.cards?.isOwned?.(GIFT_CARD) && content().cardsById?.[GIFT_CARD]) reward.cards.push({ id: GIFT_CARD, shards: 1 });
      let g = null;
      try { g = ctx.rewards?.grant?.(reward, 'tutorial:gift') || null; } catch (e) { console.warn('[tutorial] regalo', e); }
      // Nivel de partida de la lección de mejoras: si la carta ya lo supera, la lección está hecha (aunque se recargue).
      const from = ctx.cards?.level?.(UPGRADE_CARD) || 1;
      // Se guarda qué se regaló: si se recarga con el bocadillo del regalo abierto, el Profe Búho lo vuelve a contar.
      patch((t) => { t.gifted = true; t.gift = { reward, shards, gold }; if (t.upgradeFrom == null) t.upgradeFrom = from; });
      try { ctx.store.saveNow?.(); } catch { /* nada */ }
      return { reward, granted: g, shards, gold };
    },
  };
  return api;
}
