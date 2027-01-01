// Supervivencia: defiende tus 3 torres contra oleadas crecientes que salen por arriba. Termina cuando cae tu rey.
import { setupTowers } from './classic.js';
import { createBossController } from '../bossController.js';
import { cardMaxLevel } from '../../cards/cardSystem.js';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

// Genera la lista de unidades de la oleada n (1..∞). Pura y determinista (usa eng.rng).
export function buildWave(n, rules, { rng, enemies = [], bosses = [], enemiesById = {} }) {
  const fixed = rules.waves || [];
  const gen = rules.generator || {};
  const out = { units: [], boss: null, bossHpMult: 1, level: 1, hpMult: 1 };
  out.level = Math.min(num(gen.maxLevel, 10), 1 + Math.floor((n - 1) / Math.max(1, num(gen.levelEvery, 4))));
  out.hpMult = 1 + num(gen.healthMultPerWave, 0.04) * (n - 1);
  if (n <= fixed.length) {
    const w = fixed[n - 1];
    for (const u of w.units || []) for (let i = 0; i < num(u.count, 1); i++) out.units.push(u.unit);
    if (w.boss) { out.boss = w.boss; out.bossHpMult = num(w.bossHpMult, 0.35); }
    return out;
  }
  let budget = Math.min(num(gen.maxBudget, 40), num(gen.baseBudget, 6) + num(gen.budgetPerWave, 2) * n);
  const pool = enemies.filter((id) => enemiesById[id]);
  if (pool.length) {
    const minCost = Math.min(...pool.map((id) => enemiesById[id].cost || 3));
    let guard = 0;
    while (budget >= minCost && guard++ < 60) {
      const id = pool[rng.int(0, pool.length - 1)];
      const c = enemiesById[id].cost || 3;
      if (c > budget) continue;
      budget -= c;
      for (let i = 0; i < Math.max(1, enemiesById[id].count || 1); i++) out.units.push(id);
    }
  }
  const every = num(gen.bossEvery, 5);
  if (every > 0 && n % every === 0 && bosses.length) {
    const k = Math.floor(n / every) - 1;
    out.boss = bosses[rng.int(0, bosses.length - 1)];
    out.bossHpMult = num(gen.bossHpMultBase, 0.35) + num(gen.bossHpMultPerBoss, 0.1) * k;
  }
  return out;
}

export default {
  timed: false,
  usesAI: false,
  setup(eng, opts) {
    setupTowers(eng, opts, [0]);
    const r = eng.rules;
    eng.state.modeData = { wave: 0, wavesCleared: 0, nextWaveIn: num(r.firstWaveDelay, 8), queue: [], spawnIn: 0, alive: new Set(), waveLevel: 1, waveHpMult: 1, breakTime: 0 };
    eng.state.timeLeft = 0;
  },
  onTick(eng, dt) {
    const st = eng.state; const md = st.modeData; const r = eng.rules;
    st.bossCtl?.update(eng, dt);
    md.nextWaveIn -= dt;
    if (md.nextWaveIn <= 0 && md.queue.length === 0) startWave(eng);
    if (md.queue.length) {
      md.spawnIn -= dt;
      if (md.spawnIn <= 0) {
        md.spawnIn = 0.7;
        const item = md.queue.shift();
        spawnWaveUnit(eng, item);
      }
    }
    // ¿Oleada superada?
    if (md.wave > md.wavesCleared && md.queue.length === 0) {
      let any = false;
      for (const e of st.entities) if (e.alive && e.side === 1 && e.waveId === md.wave) { any = true; break; }
      if (!any) {
        md.wavesCleared = md.wave;
        md.nextWaveIn = Math.min(md.nextWaveIn, num(r.waveBreak, 5));
        eng.emit('waveCleared', { wave: md.wave });
      }
    }
  },
  onDeath(eng, e) {
    if (e === eng.state.boss) { eng.state.bossCtl?.sayDefeat?.(); eng.state.boss = null; eng.state.bossCtl = null; eng.emit('boss:defeated', { boss: e }); }
  },
  onTowerDestroyed(eng, t) {
    if (t.towerType === 'king') eng.end(1, 'survival');
    return true;
  },
  idleGoal() { return null; },
};

function startWave(eng) {
  const st = eng.state; const md = st.modeData; const r = eng.rules;
  md.wave++;
  const c = eng.content;
  const w = buildWave(md.wave, r, { rng: eng.rng, enemies: eng.opts.enemyPool || (c.enemies || []).map((e) => e.id), bosses: eng.opts.bossPool || (c.bosses || []).map((b) => b.id), enemiesById: c.enemiesById || c.unitsById || {} });
  // Los monstruos empiezan cerca del nivel de la arena actual (si no, con cartas mejoradas las primeras oleadas aburren).
  md.waveLevel = Math.min(cardMaxLevel(c), w.level + (eng.opts.waveLevelBase || 0)); md.waveHpMult = w.hpMult;
  md.queue = w.units.map((id) => ({ id, wave: md.wave }));
  if (w.boss) md.queue.push({ id: w.boss, wave: md.wave, boss: true, hpMult: w.bossHpMult });
  md.spawnIn = 0.2;
  md.nextWaveIn = num(r.waveInterval, 25) + md.queue.length * 0.7;
  eng.emit('wave', { wave: md.wave, count: md.queue.length, boss: !!w.boss });
}

function spawnWaveUnit(eng, item) {
  const st = eng.state; const md = st.modeData;
  const x = eng.rng.range(2.5, 15.5); const y = eng.rng.range(1.5, 4.5);
  if (item.boss) {
    const def = eng.content.bossesById?.[item.id] || eng.content.unitsById?.[item.id];
    if (!def || st.boss) return;
    const b = eng.addBoss(def, 1, 9, 3, { hpMult: item.hpMult || 0.35, level: md.waveLevel, mobile: true });
    b.waveId = item.wave;
    st.boss = b;
    st.bossCtl = createBossController(eng, b, def, { mobile: true });
    eng.emit('boss:speech', { boss: b, text: def.personality?.intro || '', kind: 'intro' });
    return;
  }
  const u = eng.spawnUnit(item.id, 1, x, y, { level: md.waveLevel, hpMult: md.waveHpMult, deploy: true });
  if (u) u.waveId = item.wave;
}
