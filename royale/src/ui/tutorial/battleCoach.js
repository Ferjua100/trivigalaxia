// Guion del Profe Búho dentro de las batallas de práctica. Mientras habla («Siguiente») la simulación se PARA de
// verdad (setPaused); cuando pide hacer algo (arrastrar una carta, pulsar un poder) la batalla sigue.
// startBattleCoach({ ctx, engine, hud, renderer, setPaused, onHook, index, replay }) → { destroy }
import { createCoach } from '../components/coach.js';

/** Rectángulo de pantalla de una zona del campo (casillas). */
function fieldRect(renderer, x0, y0, x1, y1) {
  const a = renderer.fieldToScreen(x0, y0); const b = renderer.fieldToScreen(x1, y1);
  return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}
function aroundEntity(renderer, e, k = 1.6) {
  if (!e) return null;
  const r = Math.max(1, (e.radius || 1) * k);
  return fieldRect(renderer, e.x - r, e.y - r * 1.2, e.x + r, e.y + r);
}

export function startBattleCoach({ ctx, engine, hud, renderer, setPaused, onHook, index = 0, replay = false }) {
  const st = engine.state;
  const coach = createCoach(ctx);
  let disposed = false;
  let powerHold = null;   // suelta la protección de la torre del Rey (lección del poder especial)
  let defendHold = null;  // suelta la protección de la lección de defensa (goblins y tu torre)
  let shieldUnits = false; // lección de defensa: nadie cae (ni goblins ni tus tropas) hasta que el niño defiende
  const offs = [];
  const counts = { deploys: 0, enemyTowers: 0, abilities: 0, enemyDeploys: 0 };
  const hooks = [];
  offs.push(engine.on('deploy', (e) => { if (e.side === 0) counts.deploys++; }));
  offs.push(engine.on('towerDestroyed', (e) => { if (e.side === 1) counts.enemyTowers++; }));
  offs.push(engine.on('ability', () => { counts.abilities++; }));
  offs.push(engine.on('abilityFail', () => { counts.abilities++; }));
  offs.push(engine.on('end', () => { stop(); }));
  offs.push(engine.on('spawn', (e) => { if (shieldUnits && e?.unit?.kind === 'unit') e.unit.invulnerable = true; }));
  offs.push(onHook((name, data) => hooks.push({ name, data, t: st.time })));

  if (!replay) coach.setOnSkip(() => { ctx.tutorial?.skip?.(); stop(); ctx.ui.toast.show('Tutorial saltado. ¡Ya puedes jugar por trofeos cuando acabe esta batalla!', { icon: '⏭️', type: 'info', duration: 3500 }); });

  // ---------- utilidades ----------
  const alive = () => !disposed && !st.ended;
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  async function waitUntil(pred, maxSec = Infinity) {
    const t0 = performance.now();
    while (alive() && !pred()) {
      if ((performance.now() - t0) / 1000 > maxSec) return false;
      await frame();
    }
    return alive();
  }
  async function simWait(sec) { const t = st.time + sec; return waitUntil(() => st.time >= t); }
  /** Lo que el bocadillo no debe tapar si puede evitarlo: el reloj y las torres del rival que siguen en pie. */
  const enemyTowerRect = (type) => () => {
    const t = towerOf(1, type); if (!t) return null;
    const r = Math.max(1.2, (t.radius || 1) * 1.1);   // el dibujo de la torre sube bastante por encima de su base
    return fieldRect(renderer, t.x - r, t.y - r * 2.2, t.x + r, t.y + r);
  };
  const hudAvoid = () => [() => hud.els.timer, enemyTowerRect('left'), enemyTowerRect('right'), enemyTowerRect('king')];
  const withAvoid = (opts) => ({ ...opts, avoid: [...(opts.avoid ? [].concat(opts.avoid) : []), ...hudAvoid()] });
  /**
   * Si hay una ventana abierta (p. ej. «¿Rendirse?» pulsada justo al empezar), el Profe Búho espera a que se cierre:
   * su capa quedaría encima de la ventana y sus botones caerían dentro del hueco iluminado.
   */
  const noModal = () => (ctx.ui?.modal?.count || 0) === 0;
  async function afterModals() { if (!noModal()) await waitUntil(noModal); return alive(); }
  /** Habla con la batalla en pausa. */
  async function talk(opts) {
    if (!(await afterModals())) return 'cancel';
    setPaused(true);
    hud.deselect?.();
    const r = await coach.step(withAvoid({ mode: 'next', skippable: !replay, ...opts }));
    setPaused(false);
    return r;
  }
  /** Pide una acción con la batalla en marcha. */
  async function act(opts) {
    if (!(await afterModals())) return 'cancel';
    setPaused(false);
    return coach.step(withAvoid({ mode: 'wait', skippable: !replay, ...opts, until: () => !alive() || opts.until() }));
  }
  /**
   * Un consejo se queda varios segundos con la batalla en marcha: no debe tapar lo que el niño está usando
   * (sus torres, sus tropas, los enemigos que ya han cruzado, la mano, la energía ni los marcadores de coronas).
   */
  const myTowerRect = (type) => () => {
    const t = towerOf(0, type); if (!t) return null;
    const r = Math.max(1.2, (t.radius || 1) * 1.1);
    return fieldRect(renderer, t.x - r, t.y - r * 2.2, t.x + r, t.y + r);
  };
  const enemiesOnMySideRect = () => {
    const u = enemyUnits().filter((e) => e.y > 13); if (!u.length) return null;
    const xs = u.map((e) => e.x); const ys = u.map((e) => e.y);
    return fieldRect(renderer, Math.min(...xs) - 1.2, Math.min(...ys) - 1.6, Math.max(...xs) + 1.2, Math.max(...ys) + 1);
  };
  const tipAvoid = () => [myTowerRect('left'), myTowerRect('right'), myTowerRect('king'), () => myUnitsRect(), enemiesOnMySideRect,
    () => hud.els.hand, () => hud.els.energy, () => hud.els.crowns?.[0], () => hud.els.crowns?.[1], () => hud.els.side];
  async function tip(opts) {
    if (!(await afterModals())) return 'cancel';
    return coach.step(withAvoid({ mode: 'tip', compact: true, skippable: false, pointer: false, ring: false, ...opts,
      avoid: [...(opts.avoid ? [].concat(opts.avoid) : []), ...tipAvoid()], until: () => !alive() || (opts.until ? opts.until() : false) }));
  }
  async function tipFor(sec, opts) { const t = st.time + sec; return tip({ ...opts, until: () => st.time >= t || (opts.until ? opts.until() : false) }); }

  const slot = (i) => () => hud.els.hand.children[i] || null;
  const slotOf = (id) => () => { const i = st.players[0].hand.indexOf(id); return i >= 0 ? hud.els.hand.children[i] : null; };
  const myHalf = () => fieldRect(renderer, 0.3, 17.2, 17.7, 31.7);
  const nearBridge = (x) => () => fieldRect(renderer, x - 1.2, 19.2, x + 1.2, 21.4);
  const enemyTowers = () => fieldRect(renderer, 0.5, 0.5, 17.5, 9.8);
  const towerOf = (side, type) => st.entities.find((e) => e.kind === 'tower' && e.side === side && e.towerType === type && e.alive);
  const myUnits = () => st.entities.filter((e) => e.alive && e.side === 0 && e.kind === 'unit');
  const enemyUnits = () => st.entities.filter((e) => e.alive && e.side === 1 && e.kind === 'unit');
  const hookSince = (name, t) => hooks.find((x) => x.name === name && x.t >= t);
  /** Rectángulo que abarca a tus tropas (para señalarlas o para no taparlas). */
  const myUnitsRect = () => {
    const u = myUnits(); if (!u.length) return null;
    const xs = u.map((e) => e.x); const ys = u.map((e) => e.y);
    return fieldRect(renderer, Math.min(...xs) - 1.2, Math.min(...ys) - 1.6, Math.max(...xs) + 1.2, Math.max(...ys) + 1);
  };

  // ---------- guiones ----------
  async function battle1() {
    await talk({ title: '👣 Batalla de práctica 1: Primeros pasos', text: '¡Hola! Soy el <b>Profe Búho</b> 🦉. En las batallas de práctica <b>no se ganan ni se pierden copas</b>: ¡son para aprender jugando!' });
    await talk({ targets: [enemyTowers], pointer: false, text: 'Arriba están las <b>torres del rival</b> 🏰 y abajo, las tuyas. ¡Gana quien derribe más torres!' });
    const t0 = counts.deploys;
    await act({ targets: [slot(0), myHalf], gesture: { from: slot(0), to: nearBridge(3.5) }, pointer: false,
      text: '<b>Arrastra esta carta</b> hasta tu lado del campo (la parte de abajo). También puedes tocar la carta y después tocar el campo.',
      hint: '✋ Arrastra la carta al campo', until: () => counts.deploys > t0 });
    coach.hide();
    await simWait(0.6);
    await talk({ targets: [() => hud.els.energy, slot(1)], avoid: [myUnitsRect, nearBridge(3.5)], text: '¡Genial! Cada carta gasta <b>energía ⚡</b>: el número de la esquina es lo que cuesta. La barra se rellena sola. Si una carta está gris, ¡espera un poquito!' });
    await tip({ text: 'Mira: tus tropas <b>caminan solas</b> hacia el puente. ¡No hace falta moverlas!', placement: 'top', targets: [myUnitsRect], ring: true,
      until: () => myUnits().some((u) => u.y < 15.2) || !myUnits().length });
    await simWait(0.4);
    const target = () => { const units = myUnits(); const x = units.length ? units.reduce((s, u) => s + u.x, 0) / units.length : 3.5; return aroundEntity(renderer, towerOf(1, x < 9 ? 'left' : 'right') || towerOf(1, 'left') || towerOf(1, 'right'), 1.4); };
    if (counts.enemyTowers === 0) {
      await talk({ targets: [target], avoid: [myUnitsRect], text: '¡Van a atacar la <b>torre de la princesa</b>! Pon más cartas para ayudarles: cuantas más tropas, ¡antes cae!' });
      await tip({ text: '¡Pon más cartas! Arrástralas a tu lado del campo 👇', avoid: [enemyTowers, myHalf, () => hud.els.hand], until: () => counts.enemyTowers > 0 });
    }
    if (!alive()) return;
    await simWait(0.3);
    await talk({ targets: [() => aroundEntity(renderer, towerOf(1, 'king'), 1.3)], text: '¡Torre derribada! Has ganado una <b>corona 👑</b>. ¡Cuidado! <b>El Rey se ha despertado</b> y ahora también dispara. ¡Derriba su torre para ganar!' });
    await tip({ text: '¡A por la torre del Rey! 👑 Sigue poniendo cartas.', placement: 'top', until: () => st.ended });
  }

  async function battle2() {
    const p = st.players[0];
    await talk({ title: `${ctx.tutorial?.practice?.(1)?.icon || '🧮'} Batalla de práctica 2: El poder de las tablas`, text: '¡Hoy vas a descubrir el <b>poder de las multiplicaciones</b>!' });
    const gateName = ctx.content.cardsById?.[p.hand[0]]?.name || 'esta carta';
    await talk({ targets: [slot(0)], text: `¿Ves el símbolo <b>×</b> en las <b>${gateName}</b>? Las cartas con <b>×</b> son mágicas: al jugarlas te saldrá una <b>multiplicación</b>. Si aciertas, ¡salen <b>POTENCIADAS</b> ⚡ (más fuertes)!` });
    const tGate = st.time;
    const d0 = counts.deploys;
    await act({ targets: [slot(0), myHalf], gesture: { from: slot(0), to: nearBridge(14.5) }, pointer: false,
      text: `¡Pruébalo! Arrastra la carta que brilla (<b>${gateName}</b>) al campo y responde la multiplicación.`, hint: '✋ Arrastra la carta que brilla',
      wrongHint: `✋ ¡Esa no! Arrastra la que brilla: ${gateName} ✨`,
      until: () => !!hookSince('deployStart', tGate) || counts.deploys > d0 });
    coach.hide();
    await waitUntil(() => !!hookSince('gateResult', tGate) || counts.deploys > d0);
    await simWait(0.5);
    const res = hookSince('gateResult', tGate)?.data;
    if (res && !res.cancelled) {
      await talk({ text: res.correct ? '¡<b>POTENCIADA</b>! ⚡ Tu carta sale más fuerte porque has acertado. ¡Las tablas te dan poder!'
        : `¡No pasa nada! La carta sale igual, pero sin potenciar. ${res.text ? `<b>${res.text} = ${res.answer}</b>. ` : ''}¡La próxima la clavas!` });
    }
    // --- Defender ---
    // Hasta que el niño pone su tropa, nadie cae: ni los goblins (si no, las tropas que ya hay en ese lado y la torre
    // los derriban solas y la lección se cierra antes de que un niño que lee despacio haga nada), ni tus tropas, ni
    // tu torre (si se queda mirando, no pierde nada). En cuanto defiende, todo vuelve a ser de verdad.
    const myTower = () => towerOf(0, 'left') || towerOf(0, 'king');
    const releaseDefend = () => {
      if (!shieldUnits) return;
      shieldUnits = false;
      for (const u of st.entities) if (u.kind === 'unit') u.invulnerable = false;
      const t = towerOf(0, 'left'); if (t) t.invulnerable = false;
      defendHold = null;
    };
    shieldUnits = true;
    for (const u of myUnits()) u.invulnerable = true;
    defendHold = releaseDefend;
    engine.enqueue({ side: 1, type: 'tutorialSpawn', payload: { unit: 'goblin_travieso', x: 3.5, y: 8.5, count: 2 } });
    try {
      await waitUntil(() => enemyUnits().some((u) => u.y > 13.5) || (st.time - tGate > 40 && !enemyUnits().length), 60);
      if (enemyUnits().length && alive()) {
        const enemy = () => { const u = enemyUnits(); return u.length ? aroundEntity(renderer, u.reduce((a, b) => (a.y > b.y ? a : b)), 2.2) : null; };
        await talk({ targets: [enemy], text: '¡Cuidado! Unos goblins vienen hacia <b>tu torre</b>. ¡Hay que defender!' });
        const d1 = counts.deploys;
        const tower = () => aroundEntity(renderer, myTower(), 1.2);
        { const t = towerOf(0, 'left'); if (t) t.invulnerable = true; }
        await act({ targets: [() => hud.els.hand, () => fieldRect(renderer, 0.5, 18.5, 8.5, 26)], avoid: [tower], pointer: false,
          gesture: { from: slot(1), to: () => fieldRect(renderer, 2.8, 20.5, 4.2, 22) },
          text: 'Pon una tropa <b>delante de tu torre</b> para pararles los pies. ¡Tus torres también disparan!', hint: '✋ Elige una carta y ponla donde brilla, delante de tu torre',
          wrongHint: '✋ ¡Ahí no! Ponla delante de tu torre, donde brilla ✨',
          until: () => counts.deploys > d1 || !enemyUnits().length });
        const defended = counts.deploys > d1;
        releaseDefend();
        coach.hide();
        if (defended) {
          await tip({ text: '¡Defiende! 🛡️ Tus tropas y tus torres atacan a los enemigos que se acercan.', placement: 'top', until: () => !enemyUnits().length });
          if (!alive()) return;
          await simWait(0.4);
          await talk({ text: '¡Bien defendido! 🛡️ Un truco de campeones: <b>primero defiende</b> y luego contraataca con las tropas que te quedan.' });
        }
      }
    } finally { releaseDefend(); }
    // --- Poder especial ---
    const dragon = 'reina_dragona';
    const ddef = ctx.content.cardsById?.[dragon];
    // Hasta terminar la lección del poder especial, la torre del Rey rival no cae (si no, la batalla podría acabar
    // antes de que llegue la lección y se perdería para siempre).
    const king = towerOf(1, 'king');
    const holdKing = (on) => { const k = towerOf(1, 'king'); if (k) k.invulnerable = on; };
    if (ddef && p.hand.includes(dragon) && king) {
      holdKing(true);
      powerHold = () => holdKing(false);
      try { await powerLesson(); } finally { holdKing(false); powerHold = null; }
    }
    await tip({ text: '¡Ahora derriba las torres para ganar! 🏰', placement: 'top', until: () => st.ended });

    async function powerLesson() {
      await talk({ targets: [slotOf(dragon)], text: `Hoy te presto a la <b>${ddef.name}</b> 🐉, una carta legendaria. Cuesta <b>${ddef.cost} de energía</b> y tiene un <b>poder especial</b>.` });
      // Esperar la energía: las demás cartas quedan tapadas (si se gastara la energía en ellas, nunca llegaría a 6).
      if (p.elixir < (ddef.cost || 6)) {
        await act({ targets: [slotOf(dragon), () => hud.els.energy], pointer: false,
          text: `Necesita <b>${ddef.cost} de energía ⚡</b>. ¡<b>Guarda tu energía</b> y no juegues otras cartas! Mira cómo se llena la barra…`,
          hint: `⏳ Esperando ${ddef.cost} de energía…`, wrongHint: '⏳ ¡Guarda la energía para la Reina Dragona!',
          until: () => p.elixir >= (ddef.cost || 6) });
      }
      const d2 = counts.deploys; const tD = st.time;
      await act({ targets: [slotOf(dragon), myHalf], gesture: { from: slotOf(dragon), to: nearBridge(9) }, pointer: false,
        text: '¡Arrástrala al campo!', hint: '✋ Arrastra la Reina Dragona',
        until: () => st.entities.some((e) => e.side === 0 && e.defId === dragon && e.alive) || (counts.deploys > d2 && !hookSince('deployStart', tD)) });
      coach.hide();
      const btn = () => document.querySelector('.bt-ability.ready');
      await waitUntil(() => !!btn() || !st.entities.some((e) => e.side === 0 && e.defId === dragon && e.alive), 25);
      if (btn() && alive()) {
        setPaused(true);
        const a0 = counts.abilities;
        const label = ddef.activeAbility?.label || 'su poder';
        const r = await coach.step({ mode: 'tap', targets: [btn], skippable: !replay,
          text: `¡Su botón brilla! <b>Púlsalo</b> y acierta la multiplicación para lanzar <b>${label}</b> ☄️.`, hint: '👆 Pulsa el botón del poder' });
        setPaused(false);
        if (r === 'tap') {
          await waitUntil(() => counts.abilities > a0, 30);
          await simWait(1.2);
          await talk({ text: '¡Así se usan los <b>poderes especiales</b>! Cuando el botón vuelva a brillar, podrás usarlo otra vez.' });
        }
      }
    }
  }

  async function battle3() {
    await talk({ title: '🎯 Batalla de prueba', text: 'Ahora el rival <b>también juega</b> (pero es principiante). Usarás tus 8 cartas: ¡el mazo con el que empezarás de verdad!' });
    await talk({ targets: [() => document.querySelector('.bt-next')], text: 'Aquí ves la <b>siguiente carta</b> que te llegará cuando juegues una.' });
    await tipFor(6, { text: '¡Gana esta batalla y podrás <b>subir copas</b> de verdad! 🏆', placement: 'top' });
    await waitUntil(() => enemyUnits().some((u) => u.y > 15));
    await tipFor(6, { text: '¡Un enemigo cruza el río! Defiende poniendo una tropa cerca de tu torre 🛡️', placement: 'top' });
  }

  async function run() {
    try {
      // Espera a que acabe la cuenta atrás (la batalla ya está en marcha).
      await frame();
      if (index === 0) await battle1();
      else if (index === 1) await battle2();
      else await battle3();
    } catch (e) { console.warn('[tutorial] guion de batalla', e); }
    if (!disposed) { coach.hide(); setPaused(false); }
  }

  function stop() {
    if (disposed) return;
    disposed = true;
    try { powerHold?.(); } catch { /* nada */ }
    try { defendHold?.(); } catch { /* nada */ }
    setPaused(false);
    coach.destroy();
    for (const o of offs) { try { o?.(); } catch { /* nada */ } }
  }

  /** Carta soltada donde no se puede (p. ej. en el campo del rival) mientras se pide una acción: lo dice el bocadillo. */
  function invalidDrop() {
    if (disposed || coach.mode !== 'wait') return false;
    return coach.nudge('✋ ¡Ahí no se puede! Suéltala en tu lado del campo (abajo) 👇') === true;
  }

  run();
  return { destroy: stop, coach, invalidDrop };
}
