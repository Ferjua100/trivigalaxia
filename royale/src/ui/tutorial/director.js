// Director del tutorial fuera de las batallas: bienvenida, ¡BATALLA! de las prácticas, «¡Ya puedes subir copas!»,
// lección de cofres (el reloj empieza solo y los 4 huecos cuentan a la vez, gemas y avance rápido del tiempo), mejora de carta, mazo y paseo final.
// Cada lección se deduce del estado (paso + pantalla + partida), así que el tutorial se puede retomar tras recargar.
import { puente } from '../../../casa/puente.js';
import { clear } from '../dom.js';
import { h, rewardPills, sparkles, burst, sfx, imgWithFallback } from '../components/shell.js';
import { createCoach } from '../components/coach.js';
import { formatChestTime, formatCountdown } from '../../economy/chests.js';
import { UPGRADE_CARD, GIFT_CARD, TUTORIAL_FINAL_GOLD } from '../../progression/tutorial.js';

// La gema del texto del Profe Búho es el mismo icono que el contador de arriba (y no el emoji 💎, que es azul).
const GEM = '<span class="gem-ico"><img src="assets/icons/moneda.webp" alt="monedas" draggable="false"></span>';

const LESSON_MODALS = ['.chest-modal', '.card-detail-modal'];
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (sel) => document.querySelector(sel);

export function installTutorialDirector(ctx) {
  if (!ctx.tutorial || ctx.tutorialUi) return ctx.tutorialUi;
  const coach = createCoach(ctx);
  let token = 0;
  let running = false;
  let welcomeOpen = false;
  coach.setOnSkip(() => {
    // Consejo suelto con el tutorial ya terminado: solo se cierra (nunca se marca el tutorial como «saltado»).
    if (ctx.tutorial.isDone()) { coach.hide(); return; }
    ctx.tutorial.skip(); stop(); ctx.ui.toast.show('Tutorial saltado. ¡Ya puedes jugar batallas por trofeos!', { icon: '⏭️', type: 'info', duration: 3500 }); });

  const screen = () => ctx.router?.current;
  const hasNav = () => ctx.shell?.currentScreen?.showNav !== false;
  const t = () => ctx.tutorial.get();
  function stop() { token++; running = false; coach.hide(); }

  /** Programa la lección de la pantalla actual (tras montarse). */
  function schedule(delay = 380) {
    const my = ++token;
    coach.hide();
    running = false;
    setTimeout(() => { if (my === token) runLesson(my); }, delay);
  }
  const live = (my, scr) => my === token && !ctx.tutorial.isDone() && (!scr || screen() === scr);

  async function waitUntil(my, pred, maxMs = Infinity) {
    const t0 = performance.now();
    while (my === token && !pred()) { if (performance.now() - t0 > maxMs) return false; await sleep(120); }
    return my === token;
  }
  /** Espera a que no haya ventanas ajenas a la lección (celebraciones, avisos…). */
  const freeOfModals = () => (ctx.ui.modal?.count || 0) === 0 || LESSON_MODALS.some((s) => $(s));

  async function runLesson(my) {
    if (!live(my)) return;
    const scr = screen();
    if (!scr || scr === 'battle' || scr === 'results' || scr === 'mathChallenge' || scr === 'training') return;
    if (!(await waitUntil(my, freeOfModals))) return;
    if (!live(my, scr)) return;
    running = true;
    try {
      const step = t().step;
      if (step === 'welcome') await welcome(my, scr);
      else if (step === 'battle1' || step === 'battle2' || step === 'battle3') await practiceCall(my, scr);
      else if (step === 'unlocked') await unlockedCelebration(my, scr);
      else if (step === 'chest') await chestLesson(my, scr);
      else if (step === 'upgrade') await upgradeLesson(my, scr);
      else if (step === 'deck') await deckLesson(my, scr);
      else if (step === 'tour') await tour(my, scr);
    } catch (e) { console.warn('[tutorial] lección', e); }
    if (my === token) running = false;
  }

  /** Un paso del entrenador; si la pantalla cambia por debajo, se cancela solo. */
  async function say(my, scr, opts) {
    if (!live(my, scr)) return 'cancel';
    const r = await coach.step(opts);
    return live(my, scr) ? r : 'cancel';
  }
  /** Si un paso se perdió o se canceló sin cambiar de pantalla, vuelve a evaluar la lección. */
  function retry(my, r) { if (my === token && (r === 'lost' || r === 'cancel') && !ctx.tutorial.isDone()) schedule(300); }

  // ------------------------------------------------------------ Bienvenida
  function welcome(my, scr) {
    if (scr !== 'home' || welcomeOpen) return;
    welcomeOpen = true;
    return new Promise((resolve) => {
      openWelcome(ctx, {
        onStart: () => { welcomeOpen = false; ctx.tutorial.setStep('battle1'); resolve(); },
        onSkip: () => { welcomeOpen = false; ctx.tutorial.skip(); resolve(); },
        // «Ya tengo cuenta» (dispositivo nuevo): a entrar con la cuenta SIN marcar el tutorial (si vuelve sin entrar, la
        // bienvenida sale otra vez; si entra, la página se recarga con el progreso de su cuenta).
        onAccount: () => { welcomeOpen = false; resolve(); ctx.router.go('account', { view: 'login' }); },
      });
    });
  }

  // ------------------------------------------------------------ ¡BATALLA! (batallas de práctica)
  async function practiceCall(my, scr) {
    const i = ctx.tutorial.practiceIndex();
    const p = ctx.tutorial.practice(i);
    if (!p) return;
    if (scr === 'home') {
      const first = i === 0;
      // El botón «Batalla» de la barra de abajo también vale: para un niño, «Pulsa ¡BATALLA!» es cualquiera de los dos.
      const navSel = '.bottom-nav [data-nav="home"]';
      let navTapped = false;
      const onNav = () => { navTapped = true; };
      const navEl = $(navSel);
      navEl?.addEventListener('click', onNav, true);
      const r = await say(my, scr, { mode: 'tap', targets: ['.home-play-btn', navSel],
        title: `${p.icon || '🎓'} Batalla de práctica ${i + 1} de ${ctx.tutorial.practiceList().length}`,
        text: first ? '¡Vamos a aprender a jugar con una <b>batalla de práctica</b>! Pulsa el gran botón <b>¡BATALLA!</b>'
          : `¡Muy bien! Ahora toca la práctica <b>«${p.name}»</b>. Pulsa <b>¡BATALLA!</b>`,
        hint: '👆 Pulsa ¡BATALLA!' });
      navEl?.removeEventListener('click', onNav, true);
      if (r === 'tap' && navTapped && screen() === 'home') { $('.home-play-btn')?.click(); return; }
      retry(my, r);
      return;
    }
    if (!hasNav()) return;
    const r = await say(my, scr, { mode: 'tap', targets: ['.bottom-nav [data-nav="home"]'], text: 'Tu siguiente <b>batalla de práctica</b> te espera. Toca <b>Batalla</b> (abajo, en el centro) para volver al inicio.' });
    retry(my, r);
  }

  // ------------------------------------------------------------ ¡Ya puedes subir copas!
  function unlockedCelebration(my, scr) {
    if (!hasNav()) return;
    return new Promise((resolve) => {
      const arenas = (ctx.content.arenas || []).slice(0, 4);
      const hero = h('div.celebrate-hero.celebrate-level.tut-unlock-hero', {}, h('div.celebrate-rays'), h('div.celebrate-star', {}, h('span', {}, '🏆')));
      sparkles(hero, 8);
      const body = h('div.celebrate', {}, hero,
        h('div.ribbon.ribbon-gold.celebrate-ribbon', {}, '¡Prácticas superadas!'),
        h('h2.celebrate-title', {}, '¡Ya puedes subir copas!'),
        h('p.celebrate-text', {}, 'Ahora el botón ¡BATALLA! te lleva a la 🏆 Subida de trofeos: si ganas, consigues trofeos (si pierdes, bajan unos pocos). ¡Con trofeos llegas a nuevas arenas con cartas nuevas! Cuantos más tengas, más listos serán tus rivales.'),
        h('div.tut-ladder', {}, arenas.map((a) => h('span', {}, `${a.trophiesRequired ? `🏆 ${a.trophiesRequired}` : '🏁'} · ${a.name}`))),
        h('p.celebrate-text', {}, 'Pero antes… ¡vamos a abrir el cofre que has ganado! 🎁'));
      sfx(ctx, 'levelUp');
      ctx.ui.modal.open({ content: body, className: 'celebrate-modal.tut-unlock-modal', dismissable: false,
        onClose: () => { if (ctx.tutorial.step() === 'unlocked') ctx.tutorial.setStep('chest'); resolve(); },
        actions: [{ label: '¡Genial! 🎁', primary: true, className: 'tut-unlock-ok' }] });
      requestAnimationFrame(() => burst(hero, { count: 30 }));
    });
  }

  // ------------------------------------------------------------ Cofres
  async function giftStep(my, scr) {
    const fresh = ctx.tutorial.grantGift();
    // Regalo ya dado pero sin contar (se recargó con el bocadillo abierto): se vuelve a contar.
    const g = fresh || (t().gift && !t().giftShown ? t().gift : null);
    const up = ctx.content.cardsById?.[UPGRADE_CARD]; const gift = ctx.content.cardsById?.[GIFT_CARD];
    const pills = g?.reward ? h('div.coach-gifts', {}, rewardPills(ctx, g.reward, { max: 4 })) : null;
    if (g) {
      if (fresh) sfx(ctx, 'coin');
      const giftNew = g.reward.cards?.some((c) => c.id === GIFT_CARD);
      const parts = [g.shards > 0 ? `<b>fragmentos 🧩</b> de <b>${up?.name || 'tu carta'}</b>` : null, g.gold > 0 ? 'las <b>monedas 💰</b> justas para mejorarla' : null].filter(Boolean);
      const text = parts.length
        ? `Para la próxima lección te regalo ${parts.join(' y ')}${giftNew && gift ? `… ¡y una carta nueva: <b>${gift.name}</b>!` : '.'}`
        : `¡Tu cofre ya te ha dado fragmentos 🧩 de <b>${up?.name || 'tu carta'}</b> para mejorarla!${giftNew && gift ? ` Y yo te regalo una carta nueva: <b>${gift.name}</b>.` : ''}`;
      await say(my, scr, { mode: 'next', title: '🎁 ¡Regalo del Profe Búho!', text,
        extra: pills, nextLabel: '¡Gracias!', skippable: false });
      if (my !== token) return;
    }
    ctx.tutorial.set({ giftShown: true });
    ctx.tutorial.setStep('upgrade');
  }

  async function fastForward(my, scr, uid) {
    const start = Math.max(1, ctx.chests.remainingSec(uid));
    const timeEl = h('span.coach-ff-time', {}, formatCountdown(start));
    const ff = h('div.coach-ff.is-running', {}, h('span.coach-ff-clock', {}, '⏰'), timeEl, h('span.coach-ff-arrows', {}, '⏩'));
    let done = false;
    const p = say(my, scr, { mode: 'wait', targets: ['.chest-modal .chest-modal-timer'], text: '¡<b>En el tutorial el tiempo vuela!</b> Mira el reloj…', extra: ff, until: () => done, skippable: false, pointer: false });
    const reduced = document.body.classList.contains('reduced-motion');
    const dur = reduced ? 1200 : 3000;
    const t0 = performance.now();
    $('.chest-modal .chest-modal-box')?.classList.add('is-fastforward');
    sfx(ctx, 'whoosh');
    let lastTick = 0;
    while (my === token) {
      const k = Math.min(1, (performance.now() - t0) / dur);
      const left = Math.round(start * (1 - (k * k * (3 - 2 * k))));
      const txt = formatCountdown(left);
      timeEl.textContent = txt;
      const cd = $('.chest-modal .js-chest-cd'); if (cd) cd.textContent = txt;
      const fill = $('.chest-modal .js-chest-fill'); if (fill) fill.style.width = `${Math.round((1 - left / start) * 100)}%`;
      if (performance.now() - lastTick > 260) { lastTick = performance.now(); sfx(ctx, 'tick'); }
      if (k >= 1) break;
      await frame();
    }
    if (my !== token) return;
    ctx.chests.finishNow(uid, { free: true });
    ff.classList.remove('is-running'); ff.classList.add('is-done');
    timeEl.textContent = '¡LISTO!';
    sfx(ctx, 'unlock');
    await sleep(900);
    done = true;
    await p;
  }

  async function chestLesson(my, scr) {
    const st = t();
    if (st.chestOpened) { if (hasNav()) await giftStep(my, scr); return; }
    const chest = ctx.tutorial.lessonChest();
    if (!chest) { ctx.tutorial.set({ chestOpened: true }); schedule(200); return; }
    const uid = chest.uid;
    if (scr === 'chestOpen') return;
    // En el Inicio la lección también vale con la ventana del cofre abierta desde «Tus cofres».
    const onHomeModal = () => scr === 'home' && !!$('.chest-modal');
    if (scr !== 'chests' && !onHomeModal()) {
      if (!hasNav()) return;
      // Tocar el propio cofre en «Tus cofres» del Inicio es lo más natural para «abrirlo»: también vale.
      const homeChest = scr === 'home' && $(`.home-chest[data-chest-uid="${uid}"]`) ? `.home-chest[data-chest-uid="${uid}"]` : null;
      const r = await say(my, scr, { mode: 'tap', targets: ['.bottom-nav [data-nav="chests"]', ...(homeChest ? [homeChest] : [])],
        text: homeChest ? '¡Has ganado un <b>cofre</b> 🎁 en la batalla de prueba! Vamos a abrirlo: toca <b>el cofre</b> o <b>Cofres</b>.'
          : '¡Has ganado un <b>cofre</b> 🎁 en la batalla de prueba! Vamos a abrirlo: toca <b>Cofres</b>.' });
      if (r === 'tap' && homeChest && (await waitUntil(my, () => onHomeModal() || screen() !== 'home', 1500)) && onHomeModal()) await sleep(250);
      else { retry(my, r); return; }
    }
    let r;
    if (!$('.chest-modal') && scr === 'chests') {
      const status = ctx.chests.status(uid);
      // La mano viene de abajo: desde arriba caería sobre la etiqueta del cofre de la fila de encima (y parecería que hay
      // que tocar ese).
      r = await say(my, scr, { mode: 'tap', targets: [`.chest-slot[data-chest-uid="${uid}"]`], pointerFrom: 'below',
        text: status === 'ready' ? (ctx.chests.timersOff?.()
          ? `Normalmente los cofres <b>tardan un rato en abrirse</b> (y se puede adelantar el tiempo con <b>monedas ${GEM}</b>), pero tu profe ha activado el <b>modo clase</b>: ¡este ya está listo! Tócalo para abrirlo.`
          : '¡Este cofre ya está listo! Tócalo para abrirlo.')
          : 'Este es el cofre que has ganado. Los cofres <b>tardan un rato en abrirse</b>, pero su reloj <b>ya está contando</b>: empieza solo en cuanto lo ganas. ¡Tócalo!' });
      if (r !== 'tap') { retry(my, r); return; }
      if (status === 'ready') return; // abre la pantalla del cofre
      if (!(await waitUntil(my, () => !!$('.chest-modal'), 3000))) { retry(my, 'lost'); return; }
      await sleep(250);
    }
    if (!live(my, scr)) return;
    // (Partida antigua con un cofre aún 'locked': tick() pone en marcha su reloj; ya no hay botón «Empezar a abrir».)
    if (ctx.chests.status(uid) === 'locked') ctx.chests.tick?.();
    if (ctx.chests.status(uid) === 'unlocking') {
      r = await say(my, scr, { mode: 'next', targets: ['.chest-modal .chest-modal-timer'],
        text: `Este cofre tarda <b>${formatChestTime(ctx.chests.remainingSec(uid))}</b> en abrirse y su reloj <b>ya está en marcha</b>… ¡aunque cierres el juego! Caben <b>${ctx.chests.max || 4} cofres</b> y sus relojes cuentan <b>todos a la vez</b>. Cuando abras uno, su hueco queda libre para otro.`, nextLabel: 'Siguiente ▶' });
      if (r !== 'next') { retry(my, r); return; }
      if (!live(my, scr)) return;
    }
    if (ctx.chests.status(uid) === 'unlocking') {
      const cost = ctx.chests.speedUpCost(uid);
      r = await say(my, scr, { mode: 'next', targets: ['.chest-modal .js-chest-gems'], avoid: ['.chest-modal .chest-modal-timer'],
        text: `Si no quieres esperar, puedes terminarlo ya con <b>monedas ${GEM}</b>: ahora costaría <b>${cost} ${cost === 1 ? 'moneda' : 'monedas'}</b>. Cuanto menos tiempo falte, ¡menos monedas cuesta!`, nextLabel: '¡Entendido!' });
      if (r !== 'next') { retry(my, r); return; }
      r = await say(my, scr, { mode: 'next', targets: ['.chest-modal .chest-modal-timer'],
        text: 'Pero hoy no gastarás nada, porque… ¡<b>en el tutorial el tiempo vuela</b>! ⏩', nextLabel: '⏩ ¡Adelantar el tiempo!' });
      if (r !== 'next') { retry(my, r); return; }
      await fastForward(my, scr, uid);
      if (!live(my, scr)) return;
      await waitUntil(my, () => !!$('.chest-modal .js-chest-open'), 2500);
    }
    if (ctx.chests.status(uid) === 'ready') {
      const target = $('.chest-modal .js-chest-open') ? '.chest-modal .js-chest-open' : `.chest-slot[data-chest-uid="${uid}"]`;
      r = await say(my, scr, { mode: 'tap', targets: [target], pointerFrom: 'below', avoid: ['.chest-modal .chest-modal-ready'], text: '¡Listo! ✨ Ahora pulsa <b>«¡Abrir!»</b> para ver qué hay dentro.' });
      if (r !== 'tap') retry(my, r);
    }
  }

  // ------------------------------------------------------------ Mejorar una carta
  async function upgradeLesson(my, scr) {
    const def = ctx.content.cardsById?.[UPGRADE_CARD];
    if (!def || !ctx.cards?.isOwned?.(UPGRADE_CARD)) { ctx.tutorial.setStep('deck'); return; }
    if (!t().gifted) ctx.tutorial.grantGift();
    // Ya mejorada (p. ej. se recargó antes de «¡Genial!») o sin forma de mejorarla: la lección está hecha, al mazo.
    const st0 = t();
    const from = st0.upgradeFrom ?? 1;
    if (st0.upgraded || ctx.cards.level(UPGRADE_CARD) > from || !ctx.cards.canUpgrade?.(UPGRADE_CARD)) {
      ctx.tutorial.set({ upgraded: true });
      ctx.tutorial.setStep('deck');
      return;
    }
    if (scr !== 'cards') {
      if (!hasNav()) return;
      const r = await say(my, scr, { mode: 'tap', targets: ['.bottom-nav [data-nav="cards"]'], text: 'Ahora vamos a <b>mejorar una carta</b> para que sea más fuerte. Toca <b>Cartas</b>.' });
      retry(my, r); return;
    }
    let r;
    // Cartas › Mazos (si estaba en Colección, primero la pestaña Mazos).
    if (!$('.card-detail-modal') && !$('.ch-grid8')) {
      if (!(await waitUntil(my, () => !!$('[data-cards-tab="decks"]'), 2000))) return;
      r = await say(my, scr, { mode: 'tap', targets: ['[data-cards-tab="decks"]'], text: 'Toca <b>Mazos</b>: ahí están todas tus cartas.' });
      retry(my, r); return;
    }
    const sel = `.ch-page .mrc[data-card-id="${UPGRADE_CARD}"]`;
    const popBtn = '.ch-pop .cpop-info';
    if (!$('.card-detail-modal')) {
      if (!$(popBtn)) {
        if (!(await waitUntil(my, () => !!$(sel), 3000))) return;
        $(sel)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        await sleep(450);
        r = await say(my, scr, { mode: 'tap', targets: [sel], text: `Cuando la barra de una carta se pone <b>verde con ⬆</b>, ¡se puede mejorar! Toca a <b>${def.name}</b>.` });
        if (r !== 'tap') { retry(my, r); return; }
        if (!(await waitUntil(my, () => !!$(popBtn), 2000))) { retry(my, 'lost'); return; }
        await sleep(200);
      }
      r = await say(my, scr, { mode: 'tap', targets: [popBtn], text: 'Al tocar una carta salen <b>sus botones</b>. Pulsa <b>Info</b> para ver cómo se mejora.' });
      if (r !== 'tap') { retry(my, r); return; }
      if (!(await waitUntil(my, () => !!$('.card-detail-modal .cd-upgrade'), 3000))) { retry(my, 'lost'); return; }
      await sleep(300);
    }
    const cost = ctx.cards.upgradeCost(UPGRADE_CARD) || { shards: 0, gold: 0 };
    r = await say(my, scr, { mode: 'next', targets: ['.card-detail-modal .cd-shards'], text: `Para mejorar una carta necesitas <b>fragmentos 🧩</b> de esa carta (salen en los cofres). Para el nivel ${ctx.cards.level(UPGRADE_CARD) + 1} hacen falta <b>${cost.shards}</b>.` });
    if (r !== 'next') { retry(my, r); return; }
    r = await say(my, scr, { mode: 'next', targets: ['.card-detail-modal .cd-stats'], text: `…y <b>${cost.gold} monedas 💰</b>. <b>Fragmentos + monedas = ¡un nivel más!</b> Los números <b>verdes</b> son lo que mejorará: más vida ❤️ y más daño ⚔️.` });
    if (r !== 'next') { retry(my, r); return; }
    const before = ctx.cards.level(UPGRADE_CARD);
    r = await say(my, scr, { mode: 'tap', targets: ['.card-detail-modal .cd-upgrade'], text: 'Pulsa <b>⬆ Mejorar</b>.' });
    if (r !== 'tap') { retry(my, r); return; }
    await waitUntil(my, () => ctx.cards.level(UPGRADE_CARD) > before, 2000);
  }
  // Tras mejorarla: lo celebra y pasa al mazo (escucha global, así vale también si la mejora se hace por otro camino).
  async function afterUpgrade() {
    const my = ++token;
    coach.hide();
    await sleep(900);
    if (!live(my)) return;
    const scr = screen();
    if ($('.card-detail-modal .cd-stats')) {
      await say(my, scr, { mode: 'next', targets: ['.card-detail-modal .cd-stats'], text: `¡Nivel ${ctx.cards.level(UPGRADE_CARD)}! 🎉 Ahora tiene <b>más vida y más daño</b>. Cuanto más mejores tus cartas, ¡más fuertes serán en las batallas!`, nextLabel: '¡Genial!' });
    }
    if (my !== token) return;
    ctx.tutorial.setStep('deck');
  }

  // ------------------------------------------------------------ Mazo
  // En horizontal ancho (cardsDeck.js) la lista de cartas es la columna de la derecha, no está debajo del mazo.
  const wideCards = () => { try { return window.matchMedia('(orientation: landscape) and (min-width: 900px)').matches; } catch { return false; } };
  async function deckLesson(my, scr) {
    const active = () => { try { return ctx.decks.getActive() || []; } catch { return []; } };
    if (!ctx.cards?.isOwned?.(GIFT_CARD)) { ctx.tutorial.setStep('tour'); return; }
    let r;
    const onDecks = () => scr === 'cards' && !!$('.ch-grid8');
    if (active().includes(GIFT_CARD)) {
      // Ya está en el mazo (p. ej. se recargó antes de «¡Genial!»): se cierra la lección con su explicación.
      if (!onDecks() && !hasNav()) return;
      const gift = ctx.content.cardsById?.[GIFT_CARD];
      r = await say(my, scr, { mode: 'next', targets: $('.deck-grid') ? ['.deck-grid'] : [],
        text: `¡<b>${gift?.name || 'Tu carta nueva'}</b> ya está en tu mazo! 🃏 Prueba combinaciones distintas: <b>no hay un único mazo bueno</b>. ¡Busca el tuyo!`, nextLabel: '¡Genial!' });
      if (r !== 'next') { retry(my, r); return; }
      ctx.tutorial.setStep('tour');
      return;
    }
    if (!onDecks() || $('.card-detail-modal')) {
      if ($('.card-detail-modal')) {
        r = await say(my, scr, { mode: 'tap', targets: ['.card-detail-modal .cd-x'], text: 'Ahora vamos a poner tu carta nueva en el <b>mazo</b>. Cierra esta carta con <b>✕</b>.' });
        retry(my, r === 'tap' ? 'cancel' : r); return;
      }
      if (scr === 'cards' && $('[data-cards-tab="decks"]')) {
        r = await say(my, scr, { mode: 'tap', targets: ['[data-cards-tab="decks"]'], text: 'Toca <b>Mazos</b> para preparar tu mazo de batalla.' });
        retry(my, r); return;
      }
      if (scr === 'home' && $('.home-deck-btn')) {
        r = await say(my, scr, { mode: 'tap', targets: ['.home-deck-btn'], text: 'Toca <b>Mazo</b> para preparar tu mazo de batalla.' });
        retry(my, r); return;
      }
      if (!hasNav()) return;
      r = await say(my, scr, { mode: 'tap', targets: ['.bottom-nav [data-nav="cards"]'], text: 'Vamos a preparar tu <b>mazo</b>. Toca <b>Cartas</b>.' });
      retry(my, r); return;
    }
    if (!(await waitUntil(my, () => !!$('.deck-grid'), 3000))) return;
    const choosing = () => !!$('.ch-decks.is-choosing');
    if (!choosing()) {
      const avg = $('.deck-avg b')?.textContent || '';
      $('.deck-grid')?.scrollIntoView({ block: 'nearest' });
      r = await say(my, scr, { mode: 'next', targets: ['.deck-grid'], text: 'Este es tu <b>mazo</b>: las <b>8 cartas</b> que llevas a la batalla. En la mano tienes 4 y las demás van llegando.' });
      if (r !== 'next') { retry(my, r); return; }
      r = await say(my, scr, { mode: 'next', targets: ['.deck-avg'], text: `Esta gota es el <b>coste medio</b> de energía${avg ? ` (${avg})` : ''}. Si es bajo, juegas cartas más a menudo; si es alto, tus cartas son más fuertes pero tardan más en salir.` });
      if (r !== 'next') { retry(my, r); return; }
      const gift = ctx.content.cardsById?.[GIFT_CARD];
      const colSel = `.ch-found .mrc[data-card-id="${GIFT_CARD}"]`;
      const useBtn = '.ch-pop .cpop-use';
      if (!(await waitUntil(my, () => !!$(colSel), 2000))) { retry(my, 'lost'); return; }
      if (!$(useBtn)) {
        $(colSel)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        await sleep(400);
        r = await say(my, scr, { mode: 'tap', targets: [colSel], text: `${wideCards() ? 'Aquí a la derecha' : 'Aquí abajo'} están tus cartas. Tienes una nueva fuera del mazo: <b>${gift?.name || 'tu carta nueva'}</b>. Tócala…` });
        if (r !== 'tap') { retry(my, r); return; }
        if (!(await waitUntil(my, () => !!$(useBtn), 2000))) { retry(my, 'lost'); return; }
        await sleep(200);
      }
      r = await say(my, scr, { mode: 'tap', targets: [useBtn], text: '…y pulsa <b>Usar</b> para llevarla al mazo.' });
      if (r !== 'tap') { retry(my, r); return; }
      if (!(await waitUntil(my, choosing, 2000))) { retry(my, 'lost'); return; }
      await sleep(450);
    }
    r = await say(my, scr, { mode: 'wait', targets: ['.deck-grid'], pointer: true, text: 'Las cartas del mazo se mueven: ahora toca la carta del <b>mazo</b> que quieras cambiar por ella.', hint: '👆 Toca una carta del mazo',
      until: () => active().includes(GIFT_CARD) || !choosing() });
    if (!active().includes(GIFT_CARD)) { retry(my, 'cancel'); return; }
    await sleep(500);
    await say(my, scr, { mode: 'next', targets: ['.deck-grid'], text: '¡Mazo cambiado! 🃏 Prueba combinaciones distintas: <b>no hay un único mazo bueno</b>. ¡Busca el tuyo!', nextLabel: '¡Genial!' });
    if (my !== token) return;
    ctx.tutorial.setStep('tour');
  }

  // ------------------------------------------------------------ Paseo final
  async function tour(my, scr) {
    if (!hasNav()) return;
    const steps = [
      { targets: ['.bottom-nav [data-nav="missions"]'], text: 'En <b>Misiones</b> 📜 tienes retos nuevos cada día y cada semana. ¡Dan monedas y cofres!' },
      { targets: ['.bottom-nav [data-nav="shop"]'], text: `En la <b>Tienda</b> 🏪 cambias monedas 💰 por cartas y cofres. Aquí <b>nunca</b> se usa dinero de verdad.` },
      { targets: ['.home-trophies', '.tb-trophies'], text: 'Estos son tus <b>trofeos 🏆</b>. Solo la <b>Subida de trofeos</b> (el botón ¡BATALLA!) los cambia: si ganas, subes copas y llegas a <b>nuevas arenas</b>; si pierdes, bajan un poquito… pero nunca por debajo de tu arena.' },
      { targets: ['.lb-square.is-more', '.tb-more'], text: 'En este menú están los <b>Ajustes</b> ⚙️ y la <b>Zona del profesor</b> 🍎. ¡Esa zona es solo para tu profe!' },
    ];
    for (const s of steps) {
      const r = await say(my, scr, { mode: 'next', ...s, nextLabel: 'Siguiente ▶' });
      if (r !== 'next') { retry(my, r); return; }
    }
    const g = ctx.tutorial.finish();
    coach.hide();
    showFinal(ctx, g);
  }

  // ------------------------------------------------------------ Eventos
  ctx.bus.on('ui:navigate', () => { if (!ctx.tutorial.isDone()) schedule(); else coach.hide(); });
  ctx.bus.on('tutorial:step', () => schedule(250));
  ctx.bus.on('tutorial:done', () => { stop(); try { ctx.chests?.releaseKeptTimers?.(); } catch { /* nada */ } });
  ctx.bus.on('chest:opened', (p) => {
    if (ctx.tutorial.step() !== 'chest') return;
    const want = t().chestUid; const uid = p?.rewards?.uid;
    if (!want || !uid || uid === want || !ctx.chests.get(want)) ctx.tutorial.set({ chestOpened: true });
  });
  ctx.bus.on('card:upgraded', (p) => {
    if (ctx.tutorial.step() !== 'upgrade' || p?.cardId !== UPGRADE_CARD) return;
    // Se guarda ya: si se recarga antes de «¡Genial!», la lección no se repite.
    ctx.tutorial.set({ upgraded: true });
    try { ctx.store.saveNow?.(); } catch { /* nada */ }
    afterUpgrade();
  });
  ctx.bus.on('deck:changed', () => { if (ctx.tutorial.step() === 'deck' && !coach.active) schedule(300); });

  ctx.tutorialUi = {
    coach,
    /** true mientras dura el tutorial: las celebraciones (subida de nivel…) esperan a que termine para no cortar las lecciones. */
    busy: () => !ctx.tutorial.isDone(),
    refresh: () => schedule(200),
  };
  return ctx.tutorialUi;
}

// ------------------------------------------------------------ Ventanas

/** Bienvenida (3 diapositivas). */
export function openWelcome(ctx, { onStart, onSkip, onAccount } = {}) {
  const SLIDES = [
    { emoji: '👑', title: '¡Bienvenido al reino!', text: 'Eres un aprendiz de héroe. Con tus cartas y el poder de las <b>multiplicaciones</b> ganarás batallas y descubrirás los reinos.', scene: ['🏰', '✖️', '🏰'] },
    { emoji: '🦉', title: '¡Hola, soy el Profe Búho!', text: 'Te acompañaré en tus primeros pasos. Cuando te señale algo con la <b>mano 👆</b>, ¡tócalo!', scene: ['🦉', '👆', '✨'] },
    { emoji: '🎓', title: 'Primero, ¡a entrenar!', text: 'Jugarás <b>3 batallas de práctica</b>. En ellas no se ganan ni se pierden copas. Después abrirás un cofre, mejorarás una carta… ¡y podrás <b>subir copas</b>!', steps: true },
  ];
  let i = 0; let m = null;
  const stage = h('div.tuto.tuto-welcome');
  const practice = ctx.tutorial?.practiceList?.() || [];
  const render = () => {
    const st = SLIDES[i];
    const last = i === SLIDES.length - 1;
    clear(stage);
    let scene = null;
    if (st.steps) scene = h('div.tuto-steps', {}, practice.map((p, k) => h(`div.tuto-step${k === 0 ? '.is-next' : ''}`, { style: { animationDelay: `${k * 120}ms` } }, h('b', {}, p.icon || '⚔️'), h('span', {}, `${k + 1}. ${p.name}`))));
    else { scene = h('div.tuto-scene', {}, st.scene.map((x, k) => h('span.tuto-scene-item', { style: { animationDelay: `${k * 140}ms` } }, x))); sparkles(scene, 5); }
    stage.append(
      h('div.tuto-hero', {}, st.emoji === '🦉' ? imgWithFallback('assets/avatars/avatar_sabio_buho.webp', { emoji: '🦉', color: '#ffd84a', className: 'tuto-owl', alt: 'Profe Búho' }) : h('span.tuto-emoji', {}, st.emoji)),
      h('h2.tuto-title', {}, st.title),
      scene,
      h('p.tuto-text', { html: st.text }),
      h('div.tuto-dots', {}, SLIDES.map((_, k) => h(`span.tuto-dot${k === i ? '.active' : ''}`))),
      h('div.tuto-actions', {},
        i > 0 ? h('button.btn.btn-blue', { onclick: () => { i--; sfx(ctx, 'whoosh'); render(); } }, '← Atrás') : null,
        h(`button.btn.${last ? 'btn-primary.btn-big.tuto-start' : 'btn-green.tuto-next'}`, { onclick: () => { if (last) { sfx(ctx, 'levelUp'); m?.close('start'); } else { i++; sfx(ctx, 'whoosh'); render(); } } }, last ? '🎓 ¡A entrenar!' : 'Siguiente →')),
      h('div.tuto-skip-row', {}, h('button.tuto-skip', { onclick: async () => {
        const ok = await ctx.ui.modal.confirm('¿Saltar el tutorial?', 'Podrás jugar por trofeos ya mismo, pero te perderás las lecciones de <b>cofres, mejoras y mazo</b> (y sus regalos). Si cambias de idea antes de jugar por trofeos, en ⚙️ Ajustes → Ver tutorial podrás hacer el <b>tutorial completo</b>.', { okLabel: 'Sí, saltar', cancelLabel: 'No, ¡quiero aprender!' });
        if (ok) m?.close('skip');
      } }, 'Saltar tutorial'),
      h('button.tuto-skip.tuto-account', { onclick: () => { sfx(ctx, 'click'); puente.mapa(); } }, '🗺️ Volver al mapa')));
  };
  render();
  m = ctx.ui.modal.open({ content: stage, className: 'tuto-modal', dismissable: false, onClose: (v) => { if (v === 'skip') onSkip?.(); else if (v === 'account') onAccount?.(); else onStart?.(); } });
  return m;
}

/** Final del tutorial: regalo de gemas. */
function showFinal(ctx, granted) {
  const hero = h('div.celebrate-hero.celebrate-level', {}, h('div.celebrate-rays'), h('div.celebrate-star', {}, h('span', {}, '🎓')));
  sparkles(hero, 8);
  const gold = granted ? granted.gold : TUTORIAL_FINAL_GOLD;   // [web] 0 si ya se pagó una vez
  const body = h('div.celebrate.tut-final', {}, hero,
    h('div.ribbon.ribbon-gold.celebrate-ribbon', {}, '¡Tutorial completado!'),
    h('h2.celebrate-title', {}, '¡Ya eres un héroe del reino!'),
    h('p.celebrate-text', {}, `Has aprendido a jugar, a usar las tablas, a abrir cofres, a mejorar cartas y a preparar tu mazo. ${!gold ? '' : ctx.chests?.timersOff?.()
      ? '¡Toma un regalo de monedas para la tienda!' : '¡Toma un regalo para adelantar tus cofres!'}`),
    gold ? h('div.celebrate-rewards', {}, h('div.row.center-row', {}, rewardPills(ctx, { gold }))) : null,
    h('p.celebrate-text', {}, '¡Ahora pulsa ¡BATALLA! y a por las copas! 🏆'));
  sfx(ctx, 'levelUp');
  ctx.ui.modal.open({ content: body, className: 'celebrate-modal.tut-final-modal', actions: [{ label: '⚔️ ¡A por las copas!', primary: true, className: 'tut-final-ok', onClick: () => { if (ctx.router.current !== 'home') setTimeout(() => ctx.router.go('home'), 50); } }] });
  requestAnimationFrame(() => burst(hero, { count: 34 }));
}
