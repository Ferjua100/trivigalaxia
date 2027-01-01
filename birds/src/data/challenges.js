// Catálogo de DESAFÍOS ESPECIALES (dueño: agente missions-ui).
// Cada desafío tiene un nivel jugable en data/levels/challenges.js (mismo id 'c-…'); aquí van los
// metadatos: tipo, medallas (bronce/plata/oro), premios y orden de desbloqueo.
//
// Tipos (CHALLENGE_TYPES):
//   time       Contrarreloj        → supera el nivel antes de que se acabe el tiempo (medalla por tiempo usado)
//   precision  Precisión           → rompe todas las dianas con pocos pájaros (medalla por pájaros sobrantes)
//   oneshot    Un solo lanzamiento → un pájaro, un disparo (medalla por puntos)
//   tables     Tablas concretas    → solo una tabla, aguanta todas las oleadas (medalla por fallos)
//   survival   Supervivencia       → oleadas sin fin y 3 vidas (medalla por oleadas superadas)
//
// medals: {metric, better:'high'|'low', bronze, silver, gold}
//   metric: 'time' (segundos usados) | 'birdsLeft' | 'score' | 'wrong' (fallos) | 'waves'
//   Con better 'low' gana quien tenga el valor MÁS BAJO (tiempo, fallos).
// rewards: monedas por medalla (se cobra solo la MEJORA: pasar de bronce a oro da oro − bronce)
//   + cosmetic opcional al conseguir el ORO por primera vez (si ya lo tienes, monedas extra).
// Desbloqueo: el primer desafío de cada tipo está abierto; los demás piden una medalla en el anterior
// del mismo tipo (unlockAfter).

export const MEDALS = ['none', 'bronze', 'silver', 'gold'];

export const MEDAL_INFO = {
  bronze: { id: 'bronze', name: 'Bronce', color: 0xcd7f32, dark: 0x8a4f1c, hex: '#B8691F', icon: 'icon_medal_bronze' },
  silver: { id: 'silver', name: 'Plata', color: 0xc7d1de, dark: 0x7d8a9c, hex: '#7D8A9C', icon: 'icon_medal_silver' },
  gold: { id: 'gold', name: 'Oro', color: 0xffc93c, dark: 0xc78a00, hex: '#D99A10', icon: 'icon_medal_gold' },
};

export const CHALLENGE_TYPES = {
  time: {
    id: 'time',
    name: 'Contrarreloj',
    short: 'Contrarreloj',
    icon: 'icon_ch_time',
    color: 0xff8a00,
    dark: 0xc25e00,
    description: '¡Supera el nivel antes de que se acabe el tiempo! El reloj se para mientras ves la explicación de un fallo.',
  },
  precision: {
    id: 'precision',
    name: 'Precisión',
    short: 'Precisión',
    icon: 'icon_ch_precision',
    color: 0xff5a5f,
    dark: 0xb8323a,
    description: 'Rompe todas las dianas con pocos pájaros. ¡Apunta bien!',
  },
  oneshot: {
    id: 'oneshot',
    name: 'Un solo lanzamiento',
    short: 'Un disparo',
    icon: 'icon_ch_oneshot',
    color: 0x9c6ade,
    dark: 0x6b3fb0,
    description: 'Solo tienes UN pájaro. Busca el punto débil y haz que cuente.',
  },
  tables: {
    id: 'tables',
    name: 'Tablas concretas',
    short: 'Tablas',
    icon: 'icon_ch_tables',
    color: 0x26c6b0,
    dark: 0x15907e,
    description: 'Todas las preguntas son de UNA tabla. Derrota todas las oleadas. ¡Menos fallos, mejor medalla!',
  },
  survival: {
    id: 'survival',
    name: 'Supervivencia',
    short: 'Supervivencia',
    icon: 'icon_ch_survival',
    color: 0x3f8ee6,
    dark: 0x1f5aa6,
    description: 'Oleadas sin fin de gremlins. Tienes 3 vidas: pierdes una si te quedas sin pájaros. ¿Hasta qué oleada llegarás?',
  },
};

export const TYPE_ORDER = ['time', 'precision', 'oneshot', 'tables', 'survival'];

const R = (b, s, g, cosmetic = null) => ({ bronze: { coins: b }, silver: { coins: s }, gold: { coins: g, cosmetic } });

export const CHALLENGES = [
  // ---- Contrarreloj (segundos usados; el límite está en el nivel: challenge.timeLimit)
  { id: 'c-time-1', type: 'time', name: 'Carrera en el bosque', worldId: 1, medals: { metric: 'time', better: 'low', bronze: 150, silver: 95, gold: 65 }, rewards: R(40, 80, 140) },
  { id: 'c-time-2', type: 'time', name: 'Prisa en las montañas', worldId: 3, unlockAfter: 'c-time-1', medals: { metric: 'time', better: 'low', bronze: 170, silver: 110, gold: 75 }, rewards: R(50, 100, 160) },
  { id: 'c-time-3', type: 'time', name: 'Huida del volcán', worldId: 5, unlockAfter: 'c-time-2', medals: { metric: 'time', better: 'low', bronze: 190, silver: 125, gold: 85 }, rewards: R(60, 120, 200, 'trail_electric') },

  // ---- Precisión (pájaros que sobran)
  { id: 'c-prec-1', type: 'precision', name: 'Dianas del bosque', worldId: 1, medals: { metric: 'birdsLeft', better: 'high', bronze: 0, silver: 1, gold: 2 }, rewards: R(40, 80, 140) },
  { id: 'c-prec-2', type: 'precision', name: 'Dianas en el desierto', worldId: 2, unlockAfter: 'c-prec-1', medals: { metric: 'birdsLeft', better: 'high', bronze: 0, silver: 1, gold: 2 }, rewards: R(50, 100, 160) },
  { id: 'c-prec-3', type: 'precision', name: 'Dianas del castillo', worldId: 4, unlockAfter: 'c-prec-2', medals: { metric: 'birdsLeft', better: 'high', bronze: 0, silver: 1, gold: 2 }, rewards: R(60, 120, 200, 'acc_monocle') },

  // ---- Un solo lanzamiento (puntos)
  { id: 'c-one-1', type: 'oneshot', name: 'Un tiro, una torre', worldId: 1, medals: { metric: 'score', better: 'high', bronze: 0, silver: 19000, gold: 23000 }, rewards: R(40, 80, 140) },
  { id: 'c-one-2', type: 'oneshot', name: 'Efecto dominó', worldId: 2, unlockAfter: 'c-one-1', medals: { metric: 'score', better: 'high', bronze: 0, silver: 19000, gold: 23000 }, rewards: R(50, 100, 160) },
  { id: 'c-one-3', type: 'oneshot', name: 'La gran explosión', worldId: 5, unlockAfter: 'c-one-2', medals: { metric: 'score', better: 'high', bronze: 0, silver: 36000, gold: 42000 }, rewards: R(60, 120, 200, 'impact_starfall') },

  // ---- Tablas concretas (fallos)
  { id: 'c-tab-6', type: 'tables', name: 'Oleadas del 6', worldId: 3, table: 6, medals: { metric: 'wrong', better: 'low', bronze: 99, silver: 2, gold: 0 }, rewards: R(40, 80, 140) },
  { id: 'c-tab-7', type: 'tables', name: 'Oleadas del 7', worldId: 3, table: 7, unlockAfter: 'c-tab-6', medals: { metric: 'wrong', better: 'low', bronze: 99, silver: 2, gold: 0 }, rewards: R(50, 100, 160) },
  { id: 'c-tab-8', type: 'tables', name: 'Oleadas del 8', worldId: 4, table: 8, unlockAfter: 'c-tab-7', medals: { metric: 'wrong', better: 'low', bronze: 99, silver: 2, gold: 0 }, rewards: R(50, 100, 160) },
  { id: 'c-tab-9', type: 'tables', name: 'Oleadas del 9', worldId: 4, table: 9, unlockAfter: 'c-tab-8', medals: { metric: 'wrong', better: 'low', bronze: 99, silver: 2, gold: 0 }, rewards: R(60, 120, 200, 'hat_detective') },

  // ---- Supervivencia (oleadas superadas)
  { id: 'c-surv-1', type: 'survival', name: 'Supervivencia en el bosque', worldId: 1, medals: { metric: 'waves', better: 'high', bronze: 3, silver: 6, gold: 10 }, rewards: R(50, 100, 160) },
  { id: 'c-surv-2', type: 'survival', name: 'Supervivencia en la isla', worldId: 6, unlockAfter: 'c-surv-1', medals: { metric: 'waves', better: 'high', bronze: 3, silver: 6, gold: 10 }, rewards: R(60, 120, 200) },
  { id: 'c-surv-3', type: 'survival', name: 'Supervivencia galáctica', worldId: 8, unlockAfter: 'c-surv-2', medals: { metric: 'waves', better: 'high', bronze: 3, silver: 6, gold: 10 }, rewards: R(70, 140, 250, 'acc_cape') },
];

export function getChallenge(id) {
  return CHALLENGES.find((c) => c.id === id) || null;
}

export function challengesOfType(type) {
  return CHALLENGES.filter((c) => c.type === type);
}

/** Medalla (0 nada, 1 bronce, 2 plata, 3 oro) que corresponde a un valor de la métrica */
export function medalFor(ch, value) {
  const m = ch && ch.medals;
  if (!m || value == null || !Number.isFinite(Number(value))) return 0;
  const v = Number(value);
  const ok = (t) => (m.better === 'low' ? v <= t : v >= t);
  if (ok(m.gold)) return 3;
  if (ok(m.silver)) return 2;
  if (ok(m.bronze)) return 1;
  return 0;
}

/** Monedas acumuladas hasta una medalla (para pagar solo la mejora) */
export function coinsUpTo(ch, medal) {
  let c = 0;
  for (let i = 1; i <= medal; i++) c += (ch.rewards[MEDALS[i]] && ch.rewards[MEDALS[i]].coins) || 0;
  return c;
}

/** Texto corto de un valor de la métrica (para tarjetas y Victoria) */
export function formatMetric(metric, value) {
  if (value == null) return '—';
  switch (metric) {
    case 'time': {
      const s = Math.max(0, Math.ceil(value));
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    case 'birdsLeft':
      return value === 1 ? '1 pájaro de sobra' : `${value} pájaros de sobra`;
    case 'score':
      return `${Math.round(value).toLocaleString('es-ES')} puntos`;
    case 'wrong':
      return value === 0 ? '¡Sin fallos!' : value === 1 ? '1 fallo' : `${value} fallos`;
    case 'waves':
      return value === 1 ? '1 oleada' : `${value} oleadas`;
    default:
      return String(value);
  }
}

/** Texto del objetivo de una medalla ("Oro: en 1:05 o menos") */
export function medalGoalText(ch, medal) {
  const m = ch.medals;
  const t = m[medal];
  switch (m.metric) {
    case 'time':
      return medal === 'bronze' ? `en ${formatMetric('time', t)} o menos` : `en ${formatMetric('time', t)} o menos`;
    case 'birdsLeft':
      return t === 0 ? 'romper todas las dianas' : t === 1 ? 'con 1 pájaro de sobra' : `con ${t} pájaros de sobra`;
    case 'score':
      return t <= 0 ? 'superar el nivel' : `${t.toLocaleString('es-ES')} puntos`;
    case 'wrong':
      return t >= 99 ? 'ganar el desafío' : t === 0 ? 'sin ningún fallo' : `con ${t} fallos o menos`;
    case 'waves':
      return `superar ${t} oleadas`;
    default:
      return String(t);
  }
}

export default CHALLENGES;
