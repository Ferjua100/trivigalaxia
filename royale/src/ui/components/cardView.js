// Vista de cartas: carta premium con marco por rareza, versión mini y ficha de detalle (modal).
import { h, imgWithFallback } from '../dom.js';
import { renderCardFrameLayer } from '../fx/cardFrames.js';
import { RARITY_LABEL, CATEGORY_LABEL, speedOf, fmt, isRoadExclusiveCard, isEventExclusiveCard, isExclusiveCard } from '../../core/util.js';
import { MONTHS_ES } from '../../progression/events.js';

export const SIZES = ['s', 'm', 'l'];
const RARITY_GEM = { common: '◆', special: '◆', epic: '◆', legendary: '⬢', mythic: '✦' };
export const CATEGORY_ICON = { warrior: '⚔️', mage: '🔮', archer: '🏹', dragon: '🐉', beast: '🐾', robot: '🤖', elemental: '🌪️', healer: '💖', giant: '🗿', building: '🏰', spell: '✨' };
const SPEED_LABEL = { slow: 'Lenta', medium: 'Media', fast: 'Rápida', veryFast: 'Muy rápida' };
const TARGET_LABEL = { ground: 'Tierra', air: 'Aire', buildings: 'Edificios' };
const nf = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('es-ES');
const pct = (f) => `${Math.round((f || 0) * 100)} %`;
const casillas = (n) => `${nf(n)} ${Number(n) === 1 ? 'casilla' : 'casillas'}`;
/** «la mitad de su vida» (0,5) o «el 40 % de su vida». */
const hpShare = (f) => (Math.abs((Number(f) || 0) - 0.5) < 1e-9 ? 'la mitad de su vida' : `el ${pct(f)} de su vida`);
/** Plural sencillo en español de un nombre («Marinero Fantasma» → «marineros fantasma», «Aprendiz» → «aprendices»). */
const pluralWord = (w) => (/[aeiouáéó]$/i.test(w) ? `${w}s` : /z$/i.test(w) ? `${w.slice(0, -1)}ces` : `${w}es`);
/** …y si son dos palabras sin «de» y la segunda acaba como un adjetivo (-o / -a), también la segunda: «pollitos pintados». */
const pluralFirst = (name) => {
  const words = String(name).split(/\s+/);
  if (words.length === 2 && /[^aeiou]ad[oa]$|[^aeiou]id[oa]$|er[oa]$|ill[oa]$|[^aeiou]ona$/i.test(words[1])) return `${pluralWord(words[0])} ${pluralWord(words[1])}`;
  return String(name).replace(/^(\S+)/, pluralWord);
};
/** «2 marineros fantasma» / «2 aprendices y 1 arquera». nameOf(id) → nombre visible (o null). */
function unitsText(units, nameOf) {
  if (!Array.isArray(units) || !units.length) return '';
  const bits = units.map((u) => {
    const n = u.count || 1;
    const got = typeof nameOf === 'function' ? nameOf(u.unit || u.id) : null;   // string o { name, card: true }
    if (got && typeof got === 'object' && got.card) return `${got.name}${n > 1 ? ` ×${n}` : ''}`;   // carta: su nombre propio
    const raw = (typeof got === 'string' ? got : got?.name) || String(u.unit || u.id || '').replace(/_/g, ' ');
    if (!raw) return '';
    const name = raw.toLowerCase();
    return `${n} ${n > 1 ? pluralFirst(name) : name}`;
  }).filter(Boolean);
  return bits.length > 1 ? `${bits.slice(0, -1).join(', ')} y ${bits[bits.length - 1]}` : bits[0] || '';
}
const sfx = (ctx, name) => { try { ctx?.audio?.play?.(name); } catch { /* sin audio */ } };

// ---------------------------------------------------------------- Textos (puros, testeables)

export function typeLabel(def) {
  if (!def) return '';
  if (def.type === 'spell') return 'Hechizo';
  if (def.type === 'building') return 'Defensa (edificio)';
  return def.movement === 'air' ? 'Tropa voladora' : 'Tropa terrestre';
}
export function targetsLabel(def) {
  const t = def?.targets || [];
  if (t.length === 1 && t[0] === 'buildings') return 'Solo edificios y torres';
  return t.map((x) => TARGET_LABEL[x] || x).join(' y ') || '—';
}
export function speedLabel(s) {
  if (typeof s === 'number') return s === 0 ? '—' : `${nf(s)} casillas/s`;
  return SPEED_LABEL[s] || '—';
}
export function rangeLabel(r) {
  if (!r) return '—';
  return r <= 1.5 ? 'Cuerpo a cuerpo' : `${nf(r)} casillas`;
}

/** Texto amable para una habilidad { id, params }. */
export function abilityText(ab, nameOf = null) {
  const p = ab?.params || {};
  const v2 = abilityText2_0(ab, nameOf);   // 2.0: mecánicas nuevas y variantes (escudo que estalla, poderes activos…)
  if (v2) return v2;
  switch (ab?.id) {
    case 'shield_block': return `🛡️ Para uno de cada ${p.blockEvery || 3} golpes que recibe.`;
    case 'heal_aura': return p.healPerSec ? `💖 Cura ${p.healPerSec} de vida por segundo a sus amigos cercanos.` : `💖 Cura a los aliados cercanos.`;
    case 'spawn_on_death': {
      const who = p.unit ? unitsText([{ unit: p.unit, count: p.count || 1 }], nameOf) : '';
      return who ? `🥚 Al caer ${(p.count || 1) > 1 ? 'aparecen' : 'aparece'} ${who}.` : `🥚 Al caer aparecen ${p.count || 1} ayudantes.`;
    }
    case 'spawner': return `🏭 Crea ${p.count || 1} ayudantes cada ${p.every || 5} s.`;
    case 'charge': return `💨 Si corre ${p.distance || 3} casillas, embiste con daño ×${p.damageMult || 2}.`;
    case 'chain_lightning': return p.damagePct ? `⚡ Sus golpes saltan a ${p.chains || 2} enemigos más.` : `⚡ Lanza un rayo que salta entre ${p.chains || 3} enemigos.`;
    case 'freeze_hit': return p.every ? `❄️ Uno de cada ${p.every} golpes congela ${nf(p.duration || 1)} s.` : `❄️ Congela a los enemigos cercanos ${nf(p.duration || 2)} s.`;
    case 'burn': return `🔥 Sus golpes queman ${p.dps || 0} de vida por segundo durante ${p.duration || 3} s.`;
    case 'splash_on_death':
      if (p.effect === 'slow') return `🐌 Al caer hace ${p.damage || 0} de daño y deja una zona pegajosa que frena a los rivales ${nf(p.duration || 3)} s.`;
      if (p.effect === 'burn') return `🔥 Al caer hace ${p.damage || 0} de daño y deja el suelo ardiendo ${nf(p.duration || 3)} s.`;
      return `💥 Al caer explota y hace ${p.damage || 0} de daño alrededor.`;
    // Entrada pasiva «apagada» (passive:false, sin mathContext): solo hace que el poder activo funcione; lo explica la línea del poder.
    case 'rage_aura': if (p.passive === false && !ab.mathContext) return '';
      return `😤 Da más velocidad (+${pct(p.speedPct)}) y daño (+${pct(p.damagePct)}) a sus aliados.`;
    case 'slow_aura': return `🐌 Los enemigos cercanos van un ${pct(p.slowPct)} más lentos.`;
    case 'shield_aura': return `🔰 Cada ${p.every || 10} s da un escudo de ${p.shieldHp || 0} a sus aliados.`;
    case 'death_damage': return `💥 Al caer explota y hace ${p.damage || 0} de daño.`;
    case 'multi_target': return `🎯 Ataca a ${p.targets || 2} enemigos a la vez.`;
    case 'dash': return `👤 Salta junto a enemigos lejanos y golpea con daño ×${p.damageMult || 1.5}.`;
    case 'lifesteal': return `💖 Recupera un ${pct(p.pct)} del daño que hace.`;
    case 'summon_wave': return `🔮 Invoca a un grupo de aliados a su alrededor.`;
    case 'reflect': return `🔮 Devuelve un ${pct(p.pct)} del daño que recibe.`;
    case 'meteor': return `☄️ Hace caer un meteorito que hace ${p.damage || 0} de daño.`;
    case 'mass_heal': return `🌙 Cura un ${pct(p.healPct)} de vida a todos los aliados cercanos${p.includeTowers ? ' (¡y a tus torres!)' : ''}.`;
    case 'time_warp': return `⏳ ${p.freeze ? `Detiene el reloj: los enemigos cercanos se quedan quietos ${nf(p.freeze)} s y luego van un ${pct(p.slowPct)} más lentos` : `Ralentiza un ${pct(p.slowPct)} a los enemigos`} durante ${p.duration || 3} s.`;
    case 'stun_hit': return `💫 Uno de cada ${p.every || 3} golpes aturde ${nf(p.duration || 1)} s.`;
    case 'knockback': return p.every ? `👊 Uno de cada ${p.every} golpes empuja al enemigo.` : `👊 Empuja a los enemigos cercanos.`;
    case 'inferno_ramp': return `🔥 Cuanto más rato ataca al mismo enemigo, más daño hace (hasta ×${p.maxMult || 3}).`;
    // 1.1.0 «El Festival de los Reinos»
    case 'taunt': return `🎯 Las tropas enemigas a menos de ${nf(p.radius || 5)} casillas solo quieren pegarle a esta carta.`;
    case 'battle_cry': {
      const bits = [];
      if (p.damagePct) bits.push(`+${pct(p.damagePct)} de daño`);
      if (p.speedPct) bits.push(`+${pct(p.speedPct)} de velocidad`);
      if (p.shieldHp) bits.push(`un escudo de ${p.shieldHp}`);
      return `🎺 Al llegar, sus aliados cercanos ganan ${bits.join(', ').replace(/, ([^,]*)$/, ' y $1')} durante ${nf(p.duration || 6)} s.`;
    }
    case 'hidden_trap': return '🍄 Se esconde y explota cuando un enemigo de tierra la pisa, dejando una nube que hace daño poco a poco.';
    case 'transform': return p.trigger === 'firstAttack' ? '⚙️ Tras su primer golpe, ¡se transforma y sigue luchando con otra forma!' : `🌱 Cuando le queda ${(p.threshold ?? 0.5) === 0.5 ? 'la mitad de la vida' : `un ${pct(p.threshold)} de vida`}, ¡crece y se transforma en algo mucho más grande!`;
    case 'kamikaze': return `🧨 Corre hacia el enemigo y explota: daña a todos los de alrededor${p.towerPct != null && p.towerPct < 1 ? ` (a las torres, un ${pct(p.towerPct)})` : ''}.`;
    case 'frost_armor': return `🥶 Quien le pega de cerca se queda helado y va un ${pct(p.slowPct ?? 0.35)} más lento ${nf(p.duration || 2)} s.`;
    case 'blink': return `🌀 Cada ${nf(p.cooldown || 6)} s se teletransporta ${nf(p.distance || 3.5)} casillas hacia delante.`;
    case 'poison_hit': return `🧪 Sus golpes envenenan (${p.dps || 35} de vida por segundo) y las curaciones del enemigo valen un ${pct(p.healCut ?? 0.5)} menos.`;
    case 'pierce': return p.maxTargets
      ? `🏹 Sus flechas atraviesan y dañan hasta a ${p.maxTargets} enemigos en línea${p.falloff ? ' (cada enemigo de más recibe un poco menos de daño)' : ''}.`
      : '🏹 Sus flechas atraviesan y dañan a todos los enemigos que estén en línea.';
    case 'resurrect': return `🌞 Revive a ${p.count || 2} de tus tropas caídas hace poco cerca de ella (con un ${pct(p.hpPct ?? 0.6)} de vida).`;
    case 'cloak': return `👻 Si no ataca en ${nf(p.hiddenAfter || 1.5)} s se vuelve invisible: nadie puede apuntarle, ¡pero los hechizos sí le dan!`;
    case 'mirror_image': return `🔮 ${p.onSpawn ? 'Al llegar crea' : 'Crea'} ${p.count || 2} copias de sí mismo que luchan ${nf(p.lifetime || 10)} s.`;
    case 'air_hunter': return `🦅 Prefiere atacar a los voladores y les hace ×${nf(p.airDamageMult || 2.5)} de daño.`;
    case 'cake_boost': return `🎁 Cada ${nf(p.every || 20)} s lanza un regalo a tu tropa cercana con más vida: la cura un ${pct(p.healPct ?? 0.35)} y le da un ${pct(p.damagePct ?? 0.3)} más de daño y un ${pct(p.speedPct ?? 0.2)} más de velocidad durante ${nf(p.duration || 8)} s.`;
    default: return ab?.id ? `✨ Habilidad especial.` : '';
  }
}

/**
 * 2.0 «El camino hacia las 10.000 copas»: textos de las mecánicas nuevas (design/update_2_0/abilities_new.md) y de las
 * variantes que cambian con parámetros nuevos. ab.mathContext → es el poder activo (botón + operación) de una legendaria.
 */
export function abilityText2_0(ab, nameOf = null) {
  const p = ab?.params || {};
  const active = !!ab?.mathContext;
  switch (ab?.id) {
    case 'hook_pull': return p.style === 'beam' ? `🛸 Atrae con su rayo de luz a un enemigo lejano (¡también voladores!) y lo deja un momento aturdido a su lado.`
      : `👅 Atrapa con la lengua a un enemigo lejano (¡también voladores!) y lo trae a su lado un momento aturdido.`;
    case 'trail_zone': return p.effect === 'burn' ? `🔥 Deja un rastro de brasas que quema ${p.dps || 0} de vida por segundo a los enemigos de tierra que lo pisan.`
      : `🐌 Deja un rastro de baba que frena un ${pct(p.slowPct ?? 0.4)} a los enemigos que lo pisan.`;
    case 'bubble_hit': return `💧 Uno de cada ${p.every || 3} golpes encierra al enemigo en una burbuja ${nf(p.duration || 2)} s: ni se mueve ni ataca (no a legendarias).`;
    case 'devour_growth': return `🌑 Cada enemigo que derrota le hace más grande y fuerte (hasta ${p.maxStacks || 6} veces) y le cura un poco.`;
    case 'devour': return `🌑 Se traga a un enemigo cercano con poca vida (no a legendarias), se cura y crece.`;
    case 'armor': return `🐢 Su caparazón resta ${p.flat || 0} de daño a cada golpe: ¡ideal contra enjambres!`;
    case 'flank_strike': return `🏜️ Hace ×${nf(p.damageMult || 1.8)} de daño a quien ya está peleando con otra tropa.`;
    case 'tunnel_deploy': return active
      ? `⛏️ Vuelve a meterse bajo tierra, avanza ${nf(p.distance || 7)} casillas y sale de golpe aturdiendo (y recupera vida).`
      : `⛏️ Se puede soltar en CUALQUIER sitio del campo: viaja bajo tierra y al salir hace ${p.emergeDamage || 0} de daño y aturde.`;
    case 'ricochet': return `💥 Sus disparos rebotan a ${p.bounces || 2} enemigos más cercanos.`;
    case 'cleanse': return `🎶 Cada ${nf(p.every || 6)} s su canción quita congelación, aturdimiento, veneno y otros males a sus aliados.`;
    case 'phase_walk': return `👻 Atraviesa a las tropas enemigas: no le pueden pegar (las torres y los hechizos, sí).`;
    case 'ghost_respawn': return `⚓ La primera vez que cae, reaparece en tu puente ${nf(p.delay || 3)} s después con ${hpShare(p.hpPct ?? 0.5)}.`;
    case 'river_leap': return `🐐 Salta el río por donde quiere, sin necesitar puente.`;
    case 'charged_strike': return `⚡ Acumula hasta ${p.maxCharges || 3} rayos (uno cada ${nf(p.chargeEvery || 3)} s) y los suelta seguidos cuando llega un enemigo.`;
    case 'storm_capacitor': return `🌩️ Cada ${p.chargesNeeded || 8} golpes descarga una gran tormenta que salta entre ${p.chains || 5} enemigos.`;
    case 'crystal_stasis': return `💎 Cuando le queda poca vida se vuelve estatua de cristal ${nf(p.duration || 2.5)} s: nadie puede dañarle y se cura (una vez).`;
    case 'split_shot': return `🔷 Su prisma se rompe al chocar en ${p.fragments || 3} trocitos que dañan a los enemigos de alrededor.`;
    case 'avenge': return `💀 Si cae una de la banda, las demás se enfadan: +${pct(p.damagePct)} de daño y más velocidad.`;
    case 'convert_on_kill': return `💃 Los enemigos pequeños que caen cerca se convierten en calaveritas bailonas de tu equipo.`;
    case 'mimic': return active
      ? `🎭 Copia otra vez ${p.pick === 'strongest' ? 'al enemigo cercano que más daño hace' : 'al enemigo más cercano'} durante ${nf(p.duration || 12)} s${(p.damageMult || 1) > 1 ? `, con un ${pct(p.damageMult - 1)} más de daño` : ''}${p.healPct ? `, y recupera un ${pct(p.healPct)} de vida` : ''}. Si aciertas, ¡puede copiar hasta a una legendaria!`
      : `🎭 Al llegar copia el daño, el alcance y un poder de un enemigo cercano durante ${nf(p.duration || 10)} s (no a legendarias).`;
    case 'triage_heal': return `💖 Cada ${nf(p.every || 2)} s cura al aliado que está más herido.`;
    case 'egg_rebirth': return `🥚 Al caer deja un huevo de fuego. Si el huevo aguanta ${nf(p.hatchTime || 6)} s, ¡renace con ${hpShare(p.rebornHpPct ?? 0.6)}! (una vez)`;
    case 'phoenix_flare': return `🔥 Lanza una llamarada que quema a los enemigos cercanos y cura un ${pct(p.healPct ?? 0.2)} a tus tropas.`;
    case 'flicker': return `🐱 Cada ${nf(p.every || 4)} s parpadea y nada puede tocarle durante ${nf(p.duration || 0.8)} s.`;
    case 'gravity_aura': return `🌀 Atrae poco a poco a los enemigos cercanos (también voladores), los frena y les hace daño.`;
    case 'void_hop': return active
      ? `🌌 Salta de enemigo en enemigo hasta ${p.maxHops || 5} veces seguidas con golpes muy fuertes.`
      : `🌌 Salta de enemigo en enemigo (hasta ${p.maxHops || 3} saltos) con golpes de ×${nf(p.hopDamageMult || 1.5)} y luego desaparece un momento.`;
    case 'formation_guard': return `🛡️ Si va junto a sus compañeros de falange, reciben un ${pct(p.damageReduction ?? 0.3)} menos de daño.`;
    case 'deploy_slam': return `🦶 Al caer al campo da un pisotón que hace ${p.damage || 0} de daño, empuja y aturde.`;
    case 'volley': return `🌠 Dispara un abanico de ${p.arrows || 5} flechas de estrella que atraviesan a todos los enemigos.`;
    case 'mark_target': return `🔮 Señala con una estrella al enemigo más fuerte: recibe un ${pct(p.damageTakenPct ?? 0.25)} más de daño.`;
    case 'pulse_aura': return `⚡ Cada ${nf(p.every || 1.5)} s da un calambre de ${p.damage || 0} a los enemigos que tiene pegados.`;
    case 'ink_cloud': return `🐙 Suelta nubes de tinta: los enemigos de lejos dentro no ven y tienen que acercarse para atacar.`;
    case 'sweep_beam': return `🔦 Su haz de luz gira y quema a los enemigos que toca; también descubre a los invisibles y escondidos.`;
    case 'dive_emerge': return `🌊 Nada bajo tierra (nadie puede tocarle) y sale de golpe con un ataque en área de ${p.emergeDamage || 0} de daño que empuja.`;
    case 'focus_fire': return `🎯 Hace más daño (hasta +${pct(p.maxBonus ?? 0.25)}) cuando sus aliados atacan al mismo enemigo.`;
    case 'riposte': return `⚔️ Cada ${p.every || 3} golpes que recibe de cerca, para uno y lo devuelve con daño ×${nf(p.damageMult || 2)}.`;
    case 'slow_stack': return `⏳ Cada golpe frena más al enemigo (hasta un ${pct(p.maxPct ?? 0.45)} más lento).`;
    case 'chrono_rewind': return `🕰️ Cuando casi cae, ¡rebobina el reloj y recupera la vida que tenía hace ${nf(p.rewindSeconds || 4)} s! (una vez)`;
    // Variantes 2.0 de habilidades que ya existían
    case 'shield_aura': return p.shatter ? (active ? `💎 Da a todos sus aliados cercanos un escudo de cristal de ${p.shieldHp || 0}; cuando se rompe, estalla y frena a los enemigos.`
      : `💎 Cada ${p.every || 8} s da un escudo de cristal de ${p.shieldHp || 0} a sus aliados; al romperse, estalla y daña a los enemigos.`) : '';
    case 'summon_wave': return p.hpCostPct ? `🔥 Gasta un poco de su vida para soltar ${(p.units || []).reduce((n, u) => n + (u.count || 1), 0)} ayudantes a su alrededor.` : unitsText(p.units, nameOf) ? `🔮 Llama a su lado a ${unitsText(p.units, nameOf)}.` : '';
    case 'chain_lightning': return active ? `🌩️ Lanza un gran rayo que salta entre ${p.chains || 6} enemigos y los aturde.` : '';
    case 'knockback': return active ? (p.roar ? `🦁 Un gran rugido hace ${p.damage || 0} de daño a su alrededor y empuja lejos a los enemigos.`
      : p.gust ? `💨 Un gran aletazo hace ${p.damage || 0} de daño a su alrededor y empuja lejos a los enemigos.`
      : `🌊 Una gran ola hace ${p.damage || 0} de daño a su alrededor y empuja lejos a los enemigos.`) : '';
    // 3.8 cartas nuevas de las arenas 9–20
    case 'color_shift': return `🌈 Cambia de color cada ${nf(p.every || 4)} s: en ROJO pega un ${pct(p.red?.damagePct ?? 0.4)} más, en AZUL frena a quien golpea y en VERDE cura ${p.green?.healPerSec ?? 60} de vida por segundo a tus tropas cercanas.`;
    case 'guard_aura': return `🛡️ Tus tropas cercanas reciben un ${pct(p.damageReduction ?? 0.25)} menos de daño mientras estén a su lado.`;
    case 'combo_strike': return `🐾 Golpea en combo: ${(p.mults || [1, 2, 3]).map((m) => `×${m}`).join(', ')}… y vuelve a empezar.${p.finisherSplash > 0 ? ' El último golpe salpica a los que estén al lado.' : ''}`;
    case 'dice_roll': return `🎲 Cada golpe tira un dado: su daño se multiplica por el número que salga (del 1 al ${p.faces || 6}).`;
    // 3.3 cartas exclusivas del Camino Online Clásico
    case 'echo_hit': return `🔊 Cada ${p.every || 3} ataques, su hechizo hace eco y golpea también a otro enemigo cercano (${pct(p.pct ?? 0.6)} del daño).`;
    case 'crown_fury': return `👑 +${pct(p.pctPerTower ?? 0.25)} de daño por cada torre enemiga que tu equipo ya haya derribado (hasta +${pct(p.maxBonus ?? 0.5)}).`;
    case 'resurrect': return p.passive ? `🏮 Cada ${nf(p.every || 5)} s revive a ${p.count || 2} de tus tropas caídas cerca (no a legendarias).` : '';
    default: return '';
  }
}

export function spellEffectText(spell) {
  if (!spell) return '';
  const d = spell.duration ? ` ${nf(spell.duration)} s` : '';
  const parts = [];
  const base = spell.effect && { freeze: `❄️ Congela${d}`, stun: `💫 Aturde${d}`, knockback: '👊 Empuja a los enemigos', slow: `🐌 Ralentiza${d}`, burn: `🔥 Quema${d}`, heal: '💖 Cura a tus tropas',
    poison: `🧪 Envenena${d}`, polymorph: `🎃 Convierte a los enemigos en calabacitas${d} (no a legendarias ni míticas)`,
    shield: `🛡️ Da un escudo de ${spell.shieldHp || 0} a tus tropas de la zona` }[spell.effect];
  if (base) parts.push(base);
  // 2.0: rayos dirigidos, forma de muro, copia de tropas y descubrir invisibles.
  if (spell.strikes?.count) parts.push(`⚡ Caen ${spell.strikes.count} rayos seguidos sobre los enemigos de la zona`);
  if (spell.shape?.type === 'line') parts.push(spell.zone ? `🧱 Forma un muro de ${nf(spell.shape.length || 7)} casillas que corta el paso`
    : `↔️ Cruza el campo en una franja de ${nf(spell.shape.length || 7)} casillas`);   // 3.8: Ola Revoltosa (línea sin zona)
  if (spell.clone) parts.push(`👯 Copia a tus tropas de la zona (las copias luchan ${nf(spell.clone.lifetime || 10)} s)`);
  if (spell.reveal) parts.push('👁️ Descubre a los invisibles y a los que van bajo tierra');
  // 1.1.0: oleadas, zonas, invocaciones y «solo tierra».
  if (spell.waves?.count > 1) parts.push(`☄️ Caen ${spell.waves.count} impactos seguidos alrededor del punto`);
  if (spell.zone) {
    const slows = (spell.zone.slowPct || 0) > 0;
    parts.push(spell.zone.status === 'root' ? `🌿 Deja lianas ${nf(spell.zone.duration)} s que frenan muchísimo y hacen daño`
      : spell.shape?.type === 'line' ? `🔥 El muro sigue ardiendo ${nf(spell.zone.duration)} s y hace daño a quien lo cruza${slows ? ' y le frena' : ''}`
        : `☁️ Deja una zona ${nf(spell.zone.duration)} s que hace daño${slows ? ' y frena' : ''}`);
  }
  if (spell.spawn?.count) parts.push(`🧊 Levanta ${spell.spawn.count} bloques que atraen a los enemigos`);
  if (Array.isArray(spell.affects) && spell.affects.length && !spell.affects.includes('air')) parts.push('👣 Solo afecta a tropas de tierra');
  return parts.join(' · ');
}

/**
 * Filas de estadísticas para la ficha. stats = escalado al nivel actual, next = siguiente nivel (o null).
 * → [{ key, icon, label, value, plus? }]
 */
export function statRows(def, stats, next) {
  if (!def) return [];
  const rows = [];
  const plus = (a, b) => (next && typeof a === 'number' && typeof b === 'number' && b > a ? `+${fmt(b - a)}` : null);
  if (def.type === 'spell') {
    const sp = stats?.spell || {};
    // 3.8: en un hechizo de curar (Néctar Dorado) spell.damage es la vida que cura.
    if (sp.damage && sp.effect === 'heal') rows.push({ key: 'heal', icon: '💖', label: 'Curación', value: fmt(sp.damage), plus: plus(sp.damage, next?.spell?.damage) });
    else if (sp.damage) rows.push({ key: 'damage', icon: '💥', label: 'Daño', value: fmt(sp.damage), plus: plus(sp.damage, next?.spell?.damage) });
    if (sp.damage && sp.towerDamagePct) rows.push({ key: 'tower', icon: '🏰', label: 'Daño a torres', value: fmt(sp.damage * sp.towerDamagePct), plus: next?.spell?.damage ? plus(Math.round(sp.damage * sp.towerDamagePct), Math.round(next.spell.damage * sp.towerDamagePct)) : null });
    // Hechizos con forma (Muro de Llamas, Ola Revoltosa): la franja real es shape.length × shape.width, no spell.radius.
    if (sp.shape?.type === 'line') {
      rows.push({ key: 'length', icon: '↔️', label: 'Largo', value: casillas(sp.shape.length ?? 7) });
      rows.push({ key: 'radius', icon: '⭕', label: 'Grosor', value: casillas(sp.shape.width ?? 1.2) });
    } else if (sp.radius) rows.push({ key: 'radius', icon: '⭕', label: 'Radio', value: casillas(sp.radius) });
    // La duración es la del efecto (p. ej. lo que dura la quemadura); si además deja una zona, se dice cuánto dura la zona.
    const effLabel = { burn: 'Quemadura', freeze: 'Congela', stun: 'Aturde', slow: 'Ralentiza', poison: 'Veneno', polymorph: 'Calabacita' }[sp.effect];
    if (sp.duration) rows.push({ key: 'duration', icon: '⏱️', label: effLabel || 'Duración', value: `${nf(sp.duration)} s` });
    if (sp.zone?.duration) rows.push({ key: 'zone', icon: '⌛', label: sp.shape?.type === 'line' ? 'El muro dura' : 'La zona dura', value: `${nf(sp.zone.duration)} s` });
    rows.push({ key: 'targets', icon: '🎯', label: 'Objetivos', value: targetsLabel(def) });
    rows.push({ key: 'type', icon: CATEGORY_ICON.spell, label: 'Tipo', value: typeLabel(def) });
    return rows;
  }
  rows.push({ key: 'hp', icon: '❤️', label: 'Vida', value: fmt(stats.hp || 0), plus: plus(stats.hp, next?.hp) });
  if (stats.damage) {
    rows.push({ key: 'damage', icon: '⚔️', label: 'Daño', value: fmt(stats.damage), plus: plus(stats.damage, next?.damage) });
    if (stats.hitSpeed) rows.push({ key: 'hitSpeed', icon: '⏱️', label: 'Velocidad de ataque', value: `${nf(stats.hitSpeed)} s` });
  }
  if (def.type !== 'building') rows.push({ key: 'speed', icon: '👟', label: 'Velocidad', value: speedLabel(stats.speed) });
  if (stats.damage) rows.push({ key: 'range', icon: '📏', label: 'Alcance', value: rangeLabel(stats.range) });
  if (stats.damage) rows.push({ key: 'targets', icon: '🎯', label: 'Objetivos', value: targetsLabel(def) });
  rows.push({ key: 'type', icon: CATEGORY_ICON[def.category] || '🃏', label: 'Tipo', value: typeLabel(def) });
  if ((def.count || 1) > 1) rows.push({ key: 'count', icon: '👥', label: 'Cantidad', value: `×${def.count}` });
  if (stats.lifetime) rows.push({ key: 'lifetime', icon: '⌛', label: 'Dura', value: `${stats.lifetime} s` });
  if (stats.splashRadius) rows.push({ key: 'splash', icon: '💫', label: 'Daño en área', value: casillas(stats.splashRadius) });
  return rows;
}

export function arenaNameOf(ctx, def) {
  if (isRoadExclusiveCard(def)) return roadUnlockText(def);
  if (isEventExclusiveCard(def)) return eventUnlockText(def, ctx);
  return ctx?.content?.arenasById?.[def?.unlockArena]?.name || null;
}

/** 3.3: «🌐 Camino Online Clásico: 500 copas» para una carta exclusiva del Camino Online (o null). */
export function roadUnlockText(def) {
  if (!isRoadExclusiveCard(def)) return null;
  return `🌐 Camino Online Clásico: ${fmt(def.unlock.value || 0)} copas`;
}

/** 3.5: «🎉 Evento: Noche de Calabazas» para una carta exclusiva de un evento (o null). */
export function eventUnlockText(def, ctx = null) {
  if (!isEventExclusiveCard(def)) return null;
  const ev = (ctx?.content?.events?.events || []).find((e) => e.id === def.unlock.value);
  return `🎉 Evento: ${ev?.name || 'evento especial'}`;
}

/**
 * Texto y botón del aviso de una carta exclusiva de evento sin conseguir. Abierto: cómo se gana (con la palabra de sus
 * fichas). Cerrado: cuándo vuelve («Vuelve el 19 de octubre») y el botón abre el calendario con ese evento marcado.
 */
export function eventCardLockInfo(ctx, evId, live) {
  const tail = 'Nunca sale en cofres ni en la tienda hasta que sea tuya.';
  if (live) {
    let plural = 'fichas'; try { plural = ctx?.events?.tokenDef?.(evId)?.plural || 'fichas'; } catch { /* nada */ }
    return { text: `¡El evento está abierto ahora! Gana ${plural} y llega a su paso del Camino del evento. ${tail}`, button: '🎪 Ver el evento' };
  }
  let next = null;
  try { next = (ctx?.events?.teacher?.list?.() || []).find((r) => r.ev?.id === evId)?.next?.start || null; } catch { next = null; }
  const d = next ? new Date(next) : null;
  const when = d && !Number.isNaN(d.getTime()) ? `Vuelve el ${d.getDate()} de ${MONTHS_ES[d.getMonth()]}` : 'Vuelve cada año';
  return { text: `Ahora el evento no está abierto. ${when}${next ? ' (y luego cada año)' : ''}. ${tail}`, button: '📅 Calendario de eventos' };
}

// ---------------------------------------------------------------- Interacción: inclinación 3D

function attachTilt(el, max = 12) {
  const tilt = el.querySelector('.mrc-tilt');
  if (!tilt) return;
  const set = (e) => {
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    el.style.setProperty('--ry', `${(x - 0.5) * 2 * max}deg`);
    el.style.setProperty('--rx', `${(0.5 - y) * 2 * max}deg`);
    el.style.setProperty('--mx', `${x * 100}%`);
    el.style.setProperty('--my', `${y * 100}%`);
    el.classList.add('is-tilting');
  };
  const reset = () => { el.classList.remove('is-tilting'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); };
  el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) set(e); });
  el.addEventListener('pointerdown', set);
  el.addEventListener('pointerleave', reset);
  el.addEventListener('pointerup', () => { setTimeout(reset, 260); });
  el.addEventListener('pointercancel', reset);
}

// ---------------------------------------------------------------- Marco de carta (cosmético)

/** Marco de carta equipado (cosmético `cardFrame`) o null si es el clásico por defecto. */
export function equippedCardFrame(ctx) {
  let def = null;
  try { def = ctx?.cosmetics?.equippedDef?.('cardFrame') || null; } catch { def = null; }
  return def && def.unlock?.type !== 'default' && (def.css || def.data?.overlay) ? def : null;
}

// ---------------------------------------------------------------- Nivel máximo de carta

// Nivel máximo por defecto de las insignias «MÁX» cuando quien dibuja no pasa opts.maxLevel. main.js lo fija con el
// contenido al arrancar (progression.cardLevels.max), así ninguna pantalla da por hecho el antiguo máximo de 10.
let defaultMaxLevel = 12;
export function setCardMaxLevel(n) { if (Number.isInteger(n) && n >= 2) defaultMaxLevel = n; }
export const cardMaxLevelDefault = () => defaultMaxLevel;

// ---------------------------------------------------------------- Carta completa

/**
 * renderCard(def, opts) → HTMLElement
 * opts: { level, shards, owned=true, size='m', showCost=true, showLevel=true, onClick, selected, locked,
 *         unlockLabel (nombre de la arena), progress: { shards, need, ready }, badge, isNew, tilt=true, className, maxLevel,
 *         reveal (bloqueada pero reconocible: dibujo en gris, nombre y coste; para «Cartas por descubrir») }
 */
export function renderCard(def, opts = {}) {
  const {
    level = 1, owned = true, size = 'm', showCost = true, showLevel = true, onClick, selected = false,
    unlockLabel = null, progress = null, badge = null, isNew = false, className = '', maxLevel = defaultMaxLevel, frame = null,
  } = opts;
  const locked = opts.locked ?? !owned;
  const reveal = locked && !!opts.reveal && !!def;
  const d = def || { id: 'unknown', name: '¿?', rarity: 'common', cost: 0, emoji: '❓' };
  const rarity = d.rarity || 'common';
  const sz = SIZES.includes(size) ? size : 'm';
  const isMax = level >= maxLevel;
  const fancy = rarity === 'legendary' || rarity === 'mythic';

  const art = imgWithFallback(d.art, { emoji: d.emoji || CATEGORY_ICON[d.category] || '🃏', color: d.color || '#5b6ee1', className: 'mrc-art', alt: d.name });
  const cardFrame = h('div.mrc-frame', {},
    h('div.mrc-frame-fx'),
    h('div.mrc-window', {}, art, h('div.mrc-vignette'), rarity === 'mythic' ? h('div.mrc-holo') : null, h('div.mrc-shine')),
    fancy ? h('div.mrc-sparkles', {}, [1, 2, 3, 4, 5].map((i) => h(`span.sp${i}`, {}, '✦'))) : null,
    showCost && (!locked || reveal) ? h('div.mrc-cost', { title: 'Energía' }, h('span', {}, d.cost ?? '?')) : null,
    h('div.mrc-gem', { title: RARITY_LABEL[rarity] }, h('span', {}, RARITY_GEM[rarity] || '◆')),
    !locked && (d.mathGate || d.activeAbility) ? h('div.mrc-math', { title: d.activeAbility ? 'Habilidad matemática' : 'Invocación matemática' }, '🧮') : null,
    h('div.mrc-plate', {},
      showLevel && !locked ? h(`div.mrc-level${isMax ? '.max' : ''}`, {}, isMax ? 'MÁX' : `Nv. ${level}`) : null,
      h('div.mrc-name', {}, locked && !reveal ? '¿?' : d.name)),
    locked ? h('div.mrc-lock', {},
      h('div.mrc-lock-icon', {}, '🔒'),
      reveal ? null : h('div.mrc-lock-q', {}, '¿?'),
      unlockLabel && sz !== 's' ? h('div.mrc-lock-where', {}, h('small', {}, 'Se consigue en:'), h('b', {}, unlockLabel)) : null) : null,
    badge ? h('div.mrc-badge', {}, badge) : null,
    isNew ? h('div.mrc-new', {}, '¡NUEVA!') : null,
  );

  let progressEl = null;
  if (progress && !locked) {
    const need = progress.need || 0;
    const have = progress.shards || 0;
    const ready = progress.ready ?? (need > 0 && have >= need);
    const ratio = need ? Math.min(1, have / need) : 1;
    progressEl = h(`div.mrc-progress${ready ? '.ready' : ''}${!need ? '.maxed' : ''}`, {},
      h('div.mrc-progress-fill', { style: { width: `${ratio * 100}%` } }),
      h('span.mrc-progress-icon', {}, ready ? '⬆' : '🧩'),
      h('span.mrc-progress-text', {}, need ? `${have}/${need}` : 'Máx.'));
  }

  const cf = !locked && (frame?.css || frame?.data?.overlay) ? frame : null;
  // Marco 1.1.0 con overlay 640×880 (README §8.2): se dibuja encima sin tapar coste, gema, arte, nombre ni nivel.
  const cfLayer = cf ? renderCardFrameLayer(cf, { animate: opts.animateFrame !== false }) : null;
  const style = { '--card-color': d.color || '#5b6ee1' };
  if (cf) { style['--cframe'] = cf.css; style['--cframe-glow'] = cf.data?.glow || 'transparent'; }
  const el = h(`div.mrc.mrc-${sz}.r-${rarity}`, {
    class: [locked ? 'is-locked' : '', reveal ? 'is-reveal' : '', selected ? 'is-selected' : '', onClick ? 'is-clickable' : '', cf ? 'has-cframe' : '', cfLayer ? 'has-cf-ovl' : '', !cfLayer && cf?.data?.animated ? 'cframe-anim' : '', !cfLayer && cf?.data?.shine ? 'cframe-shine' : '', className].filter(Boolean).join(' '),
    dataset: { cardId: d.id, rarity },
    style,
    tabindex: onClick ? '0' : null,
    role: onClick ? 'button' : null,
    'aria-label': locked ? `${reveal ? `${d.name}, carta` : 'Carta'} bloqueada${unlockLabel ? `, se consigue en ${unlockLabel}` : ''}` : `${d.name}, nivel ${level}, coste ${d.cost}`,
  }, h('div.mrc-tilt', {}, cardFrame, cfLayer, cf?.data?.ornament ? h('span.mrc-cframe-orn', { 'aria-hidden': 'true' }, cf.data.ornament) : null), progressEl);

  if (onClick) {
    el.addEventListener('click', (e) => onClick(e, d));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(e, d); } });
  }
  if (opts.tilt !== false && sz !== 's') attachTilt(el, sz === 'l' ? 14 : 10);
  return el;
}

/**
 * renderCardMini(def, opts) → HTMLElement compacto para la mano de combate y los huecos del mazo.
 * opts: { level, showLevel=true, showCost=true, selected, disabled, onClick, empty, className, progress }
 */
export function renderCardMini(def, opts = {}) {
  const { level = 1, showLevel = true, showCost = true, selected = false, disabled = false, onClick, className = '', maxLevel = defaultMaxLevel } = opts;
  if (!def) {
    return h('div.mrc-mini.is-empty', { class: className, onclick: onClick ? (e) => onClick(e, null) : null }, h('span', {}, '+'));
  }
  const rarity = def.rarity || 'common';
  const el = h(`div.mrc-mini.r-${rarity}`, {
    class: [selected ? 'is-selected' : '', disabled ? 'is-disabled' : '', onClick ? 'is-clickable' : '', className].filter(Boolean).join(' '),
    dataset: { cardId: def.id, rarity },
    style: { '--card-color': def.color || '#5b6ee1' },
    role: onClick ? 'button' : null, 'aria-label': `${def.name}, coste ${def.cost}`,
  },
  h('div.mrc-mini-frame', {},
    h('div.mrc-frame-fx'),
    h('div.mrc-window', {}, imgWithFallback(def.art, { emoji: def.emoji || '🃏', color: def.color || '#5b6ee1', className: 'mrc-art', alt: def.name }), h('div.mrc-shine')),
    showCost ? h('div.mrc-cost', {}, h('span', {}, def.cost ?? '?')) : null,
    (def.mathGate || def.activeAbility) ? h('div.mrc-math', {}, '🧮') : null,
    showLevel ? h(`div.mrc-mini-level${level >= maxLevel ? '.max' : ''}`, {}, level >= maxLevel ? 'MÁX' : `Nv.${level}`) : null),
  );
  if (onClick) el.addEventListener('click', (e) => onClick(e, def));
  return el;
}

// ---------------------------------------------------------------- Partículas

export function burstParticles(host, { count = 18, colors = ['#ffcc33', '#ffffff', '#3ee07a', '#5ab4ff'], symbols = ['✦', '★', '✚'] } = {}) {
  if (!host) return;
  const layer = h('div.mrc-burst');
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const dist = 80 + Math.random() * 110;
    layer.appendChild(h('span', { style: { color: colors[i % colors.length], animationDelay: `${Math.random() * 120}ms`, fontSize: `${14 + Math.random() * 16}px`,
      '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px` } }, symbols[i % symbols.length]));
  }
  host.appendChild(layer);
  setTimeout(() => layer.remove(), 1400);
}

// ---------------------------------------------------------------- Ficha de carta (modal)

const REASON_TEXT = {
  locked: 'Aún no tienes esta carta.',
  max: '¡Esta carta ya está al nivel máximo!',
  shards: (s) => (s.missingShards === 1 ? 'Te falta 1 fragmento.' : `Te faltan ${s.missingShards} fragmentos.`),
  gold: (s) => `${s.missingGold === 1 ? 'Te falta' : 'Te faltan'} ${fmt(s.missingGold)} ${s.missingGold === 1 ? 'moneda' : 'monedas'}.`,
};

/** ¿El jugador ya ha llegado a la arena donde sale la carta? (entonces solo falta abrir cofres). */
function arenaReachedFor(ctx, def) {
  if (isExclusiveCard(def)) return false;
  if (!def?.unlockArena) return true;
  try { return !!ctx.arenas?.isUnlocked?.(def.unlockArena); } catch { return false; }
}

/**
 * openCardDetail(ctx, cardId, { onChange?, onUseInDeck?, hideUse?, readOnly?, level?, onClose? }) → { close }
 * onUseInDeck(cardId): si se pasa, se llama en vez de navegar a la pantalla de mazos.
 * readOnly (Elección): ficha solo para leer, al nivel `level`, aunque el niño no tenga la carta: sin mejorar, sin
 * «Usar en mazo», sin fragmentos y sin estado de «bloqueada». onClose(): al cerrarse (también desde fuera).
 */
export function openCardDetail(ctx, cardId, opts = {}) {
  const def = ctx.cards?.def?.(cardId) || ctx.content?.cardsById?.[cardId];
  const nameOfUnit = (id) => {
    const tok = ctx.content?.tokensById?.[id] || (ctx.content?.tokens || []).find((t) => t.id === id);
    if (tok?.name) return tok.name;
    const card = ctx.content?.cardsById?.[id];
    return card?.name ? { name: card.name, card: true } : null;
  };
  if (!def) { ctx.ui?.toast?.show?.('Carta no encontrada', { type: 'warn', icon: '❓' }); return null; }
  const content = h('div.cd');
  const readOnly = !!opts.readOnly;
  const modal = ctx.ui.modal.open({ title: null, content, className: `card-detail-modal.r-${def.rarity}${readOnly ? '.cd-readonly' : ''}`, dismissable: true,
    onClose: typeof opts.onClose === 'function' ? () => opts.onClose() : undefined });
  const close = () => modal.close();

  function render(levelUpFx = false) {
    const owned = readOnly || !!ctx.cards?.isOwned?.(cardId);
    const st = ctx.cards?.state?.(cardId) || { level: 1, shards: 0 };
    const maxLevel = ctx.cards?.maxLevel?.() || defaultMaxLevel;
    const level = readOnly ? Math.max(1, Math.min(maxLevel, Math.round(Number(opts.level) || 1))) : (st.level || 1);
    const status = readOnly ? { ok: false, reason: 'readOnly', cost: null } : (ctx.cards?.upgradeStatus?.(cardId) || { ok: false, reason: owned ? 'max' : 'locked', cost: null });
    const stats = ctx.cards?.statsAt?.(cardId, level) || def.stats || {};
    const next = !readOnly && owned && level < maxLevel ? ctx.cards?.statsAt?.(cardId, level + 1) : null;
    const arenaName = arenaNameOf(ctx, def);
    const cost = status.cost;

    const big = renderCard(def, { level, owned, size: 'l', unlockLabel: arenaName, maxLevel, frame: equippedCardFrame(ctx), className: levelUpFx ? 'mrc-levelup' : '' });
    const shardsBox = owned && !readOnly ? h('div.cd-shards', {},
      h('div.cd-shards-label', {}, '🧩 Fragmentos'),
      h(`div.mrc-progress.big${status.reason === 'shards' || status.reason === 'max' ? '' : '.ready'}${!cost ? '.maxed' : ''}`, {},
        h('div.mrc-progress-fill', { style: { width: `${cost ? Math.min(100, (st.shards / cost.shards) * 100) : 100}%` } }),
        h('span.mrc-progress-icon', {}, cost && st.shards >= cost.shards ? '⬆' : '🧩'),
        h('span.mrc-progress-text', {}, cost ? `${st.shards}/${cost.shards}` : `${st.shards} · Nivel máximo`))) : null;

    const chips = h('div.cd-chips', {},
      h(`span.chip.cd-rarity.r-${def.rarity}`, {}, h('span.cd-gem'), RARITY_LABEL[def.rarity] || def.rarity),
      h('span.chip', {}, CATEGORY_ICON[def.category] || '🃏', ' ', CATEGORY_LABEL[def.category] || def.category),
      h('span.chip.cd-cost-chip', {}, '💧 ', `${def.cost} de energía`));

    const mathBadges = h('div.cd-math-badges', {},
      def.mathGate ? h('div.cd-math-badge.gate', {},
        h('div.cd-math-icon', {}, '🧮'),
        h('div', {}, h('b', {}, 'Invocación matemática'),
          h('p', {}, `Al sacarla resuelves una operación: si aciertas, ¡sale un ${Math.round(((def.mathGate.bonus?.statMult || 1.2) - 1) * 100)} % más fuerte!`))) : null,
      def.activeAbility ? h('div.cd-math-badge.active', {},
        h('div.cd-math-icon', {}, '🌟'),
        h('div', {}, h('b', {}, `Habilidad matemática: ${def.activeAbility.label || 'Poder especial'}`),
          h('p', {}, `${abilityText(def.activeAbility, nameOfUnit)} Pulsa su botón en la batalla y acierta la operación (se recarga en ${def.activeAbility.cooldown || 20} s).`))) : null);

    const abilityLines = [...(def.abilities || []).map((ab) => abilityText(ab, nameOfUnit)), spellEffectText(def.stats?.spell)].filter(Boolean);

    // Recién mejorada: las estadísticas enseñan lo que ACABA de ganar (antes → ahora), no la vista previa del nivel
    // siguiente (sus «+» verdes parecerían lo ganado). La vista previa vuelve al abrir la carta otra vez.
    const prevStats = levelUpFx && level > 1 ? ctx.cards?.statsAt?.(cardId, level - 1) : null;
    const gained = prevStats ? Object.fromEntries(statRows(def, prevStats, stats).filter((r) => r.plus).map((r) => [r.key, r])) : null;
    const rows = statRows(def, stats, gained ? null : next);
    const statGrid = h(`div.cd-stats${gained ? '.is-gained' : ''}`, {}, rows.map((r) => h(`div.cd-stat.k-${r.key}`, {},
      h('span.cd-stat-icon', {}, r.icon),
      h('span.cd-stat-label', {}, r.label),
      gained?.[r.key]
        ? h('span.cd-stat-value', {}, h('span.cd-was', {}, gained[r.key].value), ' → ', r.value, h('span.cd-gain', {}, ` ▲${gained[r.key].plus}`))
        : h('span.cd-stat-value', {}, r.value, r.plus ? h('span.cd-plus', {}, ` ${r.plus}`) : null))));

    let upgradeBtn = null; let reasonEl = null;
    if (readOnly) reasonEl = h('div.cd-reason.cd-readonly-note', {}, `🃏 En la Elección todas las cartas van a nivel ${level}.`);
    else if (owned) {
      if (status.reason === 'max') {
        reasonEl = h('div.cd-reason.max', {}, '👑 ', REASON_TEXT.max);
      } else {
        upgradeBtn = h(`button.btn.btn-big.cd-upgrade${status.ok ? '.btn-green.can' : ''}`, {
          disabled: !status.ok,
          onclick: () => doUpgrade(),
        }, h('span.cd-upgrade-label', {}, '⬆ Mejorar'), h('span.cd-upgrade-cost', {}, h('span.coin', {}, '💰'), fmt(cost?.gold || 0)));
        if (!status.ok) {
          const r = REASON_TEXT[status.reason];
          reasonEl = h('div.cd-reason', {}, '💡 ', typeof r === 'function' ? r(status) : r,
            status.reason === 'shards' ? ' Consigue más en cofres o en la tienda.' : status.reason === 'gold' ? ' ¡Gana batallas para conseguir más!' : '');
          if (status.reason === 'gold' && status.missingShards === 0) upgradeBtn.addEventListener('pointerdown', () => sfx(ctx, 'error'));
        }
      }
    }
    // Abierta desde una carta que ya está en el mazo que ves: «Usar en mazo» no haría nada, así que no sale.
    const useBtn = owned && !readOnly && !opts.hideUse ? h('button.btn.btn-blue.btn-big.cd-use', {
      onclick: () => {
        sfx(ctx, 'click');
        close();
        if (opts.onUseInDeck) opts.onUseInDeck(cardId);
        else ctx.router?.go?.('cards', { tab: 'decks', use: cardId });
      },
    }, '🃏 Usar en mazo') : null;

    const roadText = roadUnlockText(def);
    const lockedInfo = !owned && roadText ? h('div.cd-locked-info.is-road', {},
      h('div.cd-locked-title', {}, '🔒 ¡Carta exclusiva!'),
      h('p', {}, 'Se consigue en: ', h('b', {}, roadText)),
      h('p.dim', {}, 'Gana partidas online «Con trofeos» contra tus compañeros para subir el Camino Online Clásico. Nunca sale en cofres ni en la tienda hasta que sea tuya.'),
      ctx.router?.go ? h('button.btn.btn-blue.cd-road-btn', { onclick: () => { sfx(ctx, 'click'); close(); ctx.router.go('onlineRoad', { mode: 'classic', focus: def.unlock.value }); } }, '🛣️ Ver el Camino Online') : null)
      : !owned && isEventExclusiveCard(def) ? (() => {
        // 3.5: carta exclusiva de un evento: se consigue en el Camino de ese evento (vuelve cada año).
        const evId = def.unlock.value;
        let live = false; try { live = !!ctx.events?.get?.(evId); } catch { live = false; }
        const info = eventCardLockInfo(ctx, evId, live);
        return h('div.cd-locked-info.is-road.is-event', { dataset: { live: String(live) } },
          h('div.cd-locked-title', {}, '🔒 ¡Carta exclusiva de evento!'),
          h('p', {}, 'Se consigue en: ', h('b', {}, eventUnlockText(def, ctx))),
          h('p.dim', {}, info.text),
          ctx.router?.go ? h('button.btn.btn-blue.cd-road-btn.cd-event-btn', { onclick: () => { sfx(ctx, 'click'); close(); ctx.router.go('events', live ? { event: evId, tab: 'road' } : { calendar: evId }); } }, info.button) : null);
      })()
      : !owned ? h('div.cd-locked-info', {},
      h('div.cd-locked-title', {}, '🔒 ¡Carta por descubrir!'),
      h('p', {}, arenaName ? `Se consigue en: ` : 'Consíguela en cofres y en la tienda.', arenaName ? h('b', {}, arenaName) : null),
      h('p.dim', {}, arenaReachedFor(ctx, def) ? '¡Ya has llegado a esa arena! Abre cofres para encontrarla.' : 'Gana trofeos en la Subida de trofeos para llegar a esa arena y abre cofres para encontrarla.')) : null;

    content.replaceChildren(
      h('button.cd-x', { 'aria-label': 'Cerrar', onclick: () => { sfx(ctx, 'click'); close(); } }, '✕'),
      // El porqué de «Mejorar» en gris, junto a los fragmentos (al final de la columna derecha lo tapaban los botones).
      h('div.cd-left', {}, h('div.cd-card-stage', {}, h('div.cd-rays'), big), shardsBox, reasonEl),
      h('div.cd-right', {},
        h('div.cd-head', {}, h('h2.cd-name', {}, def.name), chips),
        owned ? h('p.cd-desc', {}, def.description || '') : null,
        lockedInfo,
        owned ? mathBadges : null,
        owned && abilityLines.length ? h('div.cd-abilities', {}, abilityLines.map((t) => h('div.cd-ability', {}, t))) : null,
        owned ? h('div.cd-stats-head', {}, h('span', {}, 'Estadísticas'), gained ? h('span.cd-next-hint.is-gained', {}, `¡Nivel ${level}! Ha ganado: `, h('span.cd-gain', {}, '▲'))
          : next ? h('span.cd-next-hint', {}, `Nivel ${level + 1}: `, h('span.cd-plus', {}, '+ verde')) : null) : null,
        owned ? statGrid : null),
      // Botones fuera de las columnas y pegados al borde de abajo: siempre a la vista aunque la ficha tenga scroll.
      h('div.cd-actions', {}, upgradeBtn, useBtn,
        h('button.btn.cd-close-btn', { onclick: () => { sfx(ctx, 'click'); close(); } }, 'Cerrar')),
    );
    if (levelUpFx) {
      const stage = content.querySelector('.cd-card-stage');
      burstParticles(stage, { count: 26 });
      stage.appendChild(h('div.cd-levelup-banner', {}, '¡NIVEL ', h('b', {}, level), '!'));
    }
  }

  function doUpgrade() {
    const ok = ctx.cards.upgrade(cardId);
    if (!ok) { sfx(ctx, 'error'); ctx.ui.toast?.show?.('No se ha podido mejorar', { type: 'warn', icon: '⚠️' }); render(); return; }
    sfx(ctx, 'upgrade');
    setTimeout(() => sfx(ctx, 'levelUp'), 350);
    // Sin aviso flotante: la propia ficha lo celebra («¡NIVEL N!») y un aviso retenido saldría al cerrarla,
    // tapando lo que hubiera debajo (p. ej. «Mis mazos» en el tutorial).
    render(true);
    opts.onChange?.(cardId);
  }

  sfx(ctx, def.rarity === 'legendary' || def.rarity === 'mythic' ? 'rareReveal' : 'whoosh');
  render();
  // «⬆ Mejorar» desde la carta: la ficha se abre ya mejorando (y celebra el nuevo nivel).
  if (opts.upgradeNow && ctx.cards?.canUpgrade?.(cardId)) doUpgrade();
  return { close, el: modal.el };
}
