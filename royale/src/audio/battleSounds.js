// =====================================================================================================================
// Sonidos de combate de la Actualización 2.0: escucha los eventos del motor y toca el efecto sintetizado de cada mecánica
// nueva (lengua del Sapo, burbujas, túnel del Excavador, rayos, cristal, huevo del Fénix, saltos del vacío…) y la «firma»
// de cada carta 2.0 al terminar de desplegarse (perfiles de audio_renderer_new.json). Los sonidos genéricos (desplegar,
// golpes, hechizos) los sigue tocando la pantalla de combate; aquí solo se añaden los nuevos, con antirrebote propio para
// no saturar. attachBattleSounds(engine, audio) → función para soltar las suscripciones.
// =====================================================================================================================
import { CARD_SOUND_PROFILES_2_0 } from './audioData2_0.js';

// Sonido del aura de cada edificio 2.0 que invoca o cura (perfil «ability» de audioRenderer).
const BUILDING_AURA_SOUNDS = Object.fromEntries(['tetera_sanadora', 'tocon_bellotines', 'iglu_morsas', 'chistera_sombras', 'brasero_chispas']
  .map((id) => [id, CARD_SOUND_PROFILES_2_0[id]?.ability]).filter(([, s]) => s));

// Edificios 2.0 que atacan con su propio sonido de disparo (la Pirámide suena con el evento «lob»).
const BUILDING_ATTACK_SOUNDS = new Set(['torre_lupa', 'torre_atrapanubes', 'caldero_burbujeante', 'prisma_arcoiris', 'girasol_centinela']);

// Hechizos con sonido propio al caer (cada oleada de la Lluvia de Estrellas de Mar hace su «plop»).
const SPELL_IMPACT_SOUNDS = { tormenta_arena: 'snd_sandstorm', muro_llamas: 'snd_flameWall', nube_multiplicadora: 'snd_timesRain',
  niebla_pantano: 'snd_swampFog', ola_revoltosa: 'snd_bigWave', yunque_sorpresa: 'snd_anvilClonk', nectar_dorado: 'snd_nectarPour', lluvia_estrellas_mar: 'snd_starfishPlop' };

/** Evento del motor → efecto (o función (payload) → efecto | null). Exportado para los tests. */
export const EVENT_SOUNDS_2_0 = {
  hook: (p) => (p.unit?.defId === 'platillo_curioso' ? 'snd_tractorBeam' : 'snd_tongue'),   // el Platillo atrae con su rayo, no con una lengua
  bubbleTrap: 'snd_bubble',
  bubblePop: 'snd_bubblePop',
  devour: 'snd_devour',
  devourMiss: 'snd_devourMiss',
  grow: 'snd_devour',
  armor: 'snd_stoneShell',
  flank: 'snd_mirage',
  burrow: 'snd_burrow',
  rockBurst: 'snd_burrow',
  ricochet: 'snd_ricochet',
  cleanse: 'snd_song',
  ghostFade: 'snd_ghostPhase',
  respawn: 'snd_ghostPhase',
  leap: 'snd_goatBleat',
  bolt: 'snd_charge',
  stormDischarge: 'snd_thunderChain',
  stasis: 'snd_crystalForm',
  splitShot: 'snd_prism',
  shieldShatter: 'snd_crystalShield',
  avenge: 'snd_maracas',
  convert: 'snd_fiddle',
  mimic: 'snd_mimic',
  mimicEnd: 'snd_mimicEnd',
  triageHeal: 'snd_emberHeal',
  egg: 'snd_eggPulse',
  rebirth: 'snd_phoenix',
  phoenixFlare: 'snd_phoenix',
  flicker: 'snd_quantumMeow',
  voidHop: 'snd_voidHop',
  voidVanish: 'snd_voidHop',
  spellClone: 'snd_duplicate',
  slam: 'snd_colossusSlam',
  hpCost: 'snd_magmaHowl',
  volley: 'snd_starArrow',
  mark: 'snd_starMark',
  shieldBlessing: 'snd_blessing',
  pulse: 'snd_zap',
  inkCloud: 'snd_inkSplash',
  geyser: 'snd_leviathan',
  dive: 'snd_leviathan',
  focusFire: 'snd_herald',
  parry: 'snd_parry',
  timeSlow: 'snd_timeSlow',
  rewind: 'snd_timeSlow',
  strike: 'snd_thunderStrike',
  revealed: 'snd_sandstorm',
  revive: (p) => (p.by?.defId === 'farolillo_almas' ? 'snd_lantern' : null),
  // Edificios 2.0: el aura «spawn» (Tocón, Iglú, Chistera, Brasero) toca el sonido propio del edificio; la Tetera silba al curar.
  aura: (p) => (p.shatter ? 'snd_crystalShield'
    : p.kind === 'spawn' || (p.kind === 'heal' && p.unit?.defId === 'tetera_sanadora') ? (BUILDING_AURA_SOUNDS[p.unit?.defId] || null) : null),
  popUp: 'snd_popUp',
  lob: 'snd_lob',
  pumpElixir: (p) => (p.kind === 'pump' ? 'snd_energyPing' : null),
  pumpBank: 'snd_energyPing',
  hourglassFlip: 'snd_hourglassFlip',
  starFall: 'snd_starFall',
  pierce: (p) => (p.unit?.defId === 'arquero_celestial' ? 'snd_starArrow' : p.unit?.defId === 'balista_colosal' ? 'snd_ballista' : null),
  spell: (p) => (p.impact ? (SPELL_IMPACT_SOUNDS[p.cardId] || null) : null),
  // 3.3: cartas exclusivas del Camino Online Clásico.
  echo: 'snd_echo',
  crownFury: 'snd_duelClang',
  // 3.8: habilidades nuevas de las arenas 9–20 (cambio de color del Alebrije, tercer golpe de la Leona, dado del Dado Saltarín).
  colorShift: 'snd_alebrijeChime',
  combo: (p) => (p.last ? 'snd_comboPow' : null),
  dice: 'snd_diceRoll',
  // «A cualquier sitio»: el aviso de llegada suena para LOS DOS (el del rival, más fuerte); la bola rueda por el aire.
  anywhereDeploy: (p) => (p.side === 0 ? 'snd_incomingOwn' : 'snd_incoming'),
  spellCast: (p) => (p.flight ? 'snd_hedgehogRoll' : null),
  parachute: 'snd_parachute',
  balloonPop: 'snd_balloonPop',
  seedPlant: 'snd_sproutGrow',
  sprout: 'snd_sproutGrow',
  portalOpen: 'snd_portalOpen',
  portalWarp: 'snd_portalWarp',
};
// Separación mínima (s) entre dos sonidos iguales: los que se repiten mucho, más.
const GAP = { snd_charge: 0.2, snd_herald: 0.6, snd_zap: 0.5, snd_slime: 1, snd_thunderStrike: 0.15, snd_voidHop: 0.12, snd_stoneShell: 0.4, snd_bubblePop: 0.2, snd_devour: 0.3,
  snd_teaWhistle: 2.5, snd_acornPop: 0.6, snd_walrusHorn: 0.8, snd_hatTrick: 0.8, snd_emberPuff: 0.6, snd_popUp: 0.4, snd_lob: 0.3, snd_energyPing: 0.5, snd_hourglassFlip: 1, snd_starFall: 0.4,
  snd_lensBeam: 1.2, snd_skyDart: 0.3, snd_cauldron: 0.6, snd_prism: 0.4, snd_incoming: 0.25, snd_incomingOwn: 0.25, snd_portalWarp: 0.2, snd_echo: 0.4, snd_duelClang: 0.8,
  snd_sunRay: 1, snd_kiteZap: 0.5, snd_diceRoll: 0.4, snd_comboPow: 0.5, snd_tractorBeam: 0.5, snd_starfishPlop: 0.2, snd_alebrijeChime: 0.5 };

/** Sonido de un evento (o null). */
export function soundForEvent(evt, payload = {}) {
  const m = EVENT_SOUNDS_2_0[evt];
  if (!m) return null;
  return typeof m === 'function' ? m(payload) : m;
}

export function attachBattleSounds(engine, audio, { now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000 } = {}) {
  if (!engine?.on || !audio?.play) return () => {};
  const last = {};
  const play = (id) => {
    if (!id) return;
    const t = now();
    if (t - (last[id] ?? -9) < (GAP[id] ?? 0.1)) return;
    last[id] = t;
    try { audio.play(id); } catch { /* sin audio */ }
  };
  const offs = [];
  for (const evt of Object.keys(EVENT_SOUNDS_2_0)) offs.push(engine.on(evt, (p) => play(soundForEvent(evt, p))));
  // Firma de cada carta 2.0 al terminar de desplegarse; intro de legendaria para las tuyas.
  offs.push(engine.on('deployed', (p) => {
    const prof = CARD_SOUND_PROFILES_2_0[p.unit?.defId];
    if (!prof) return;
    if (prof.legendaryIntro && p.unit.side === 0 && !p.unit.isClone) play(prof.legendaryIntro);
    play(prof.id);
  }));
  // Poder especial de una carta 2.0: su sonido propio (la pantalla ya toca el genérico).
  offs.push(engine.on('ability', (p) => { const prof = CARD_SOUND_PROFILES_2_0[p.unit?.defId]; if (prof?.ability && p.ok !== false) play(prof.ability); }));
  // Ataques a distancia con sonido propio (Balista).
  offs.push(engine.on('attack', (p) => {
    const id = p.unit?.defId;
    const prof = CARD_SOUND_PROFILES_2_0[id];
    if (prof?.attack?.startsWith('snd_')) play(prof.attack);
    else if (BUILDING_ATTACK_SOUNDS.has(id)) play(prof.ability);   // edificios 2.0 que disparan: su firma (con antirrebote)
  }));
  return () => { for (const o of offs) { try { o(); } catch { /* nada */ } } offs.length = 0; };
}
