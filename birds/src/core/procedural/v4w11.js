// Respaldos PROCEDURALES del MUNDO 11 «La Dimensión del Caos» (4.0). Dueño: agente `world11`.
// Mapa { clave: (scene, key, U) => { U.canvasTex(scene, key, w, h, (ctx) => {…}) } } — solo se ejecuta si la clave NO
// está en assets/manifest.json. El mundo 11 no necesita claves propias: todo lo que dibuja viene del manifest
// (enemy_dimdup, enemy_shiftspecter, enemy_portalguard, enemy_gravgremlin, enemy_clone, enemy_dimdestroyer, boss_zerath,
// boss_zerath_hurt, obj_portal_green, obj_portal_magenta, obj_phaseblock, obj_mirror, fx_arrow_up, bp_void, bp_orb,
// fx_star2, fx_flame, fx4_ice, fx_windgust) o de las texturas comunes del juego (fx_flash, partículas). Si alguna
// faltara, PlaceholderFactory.ensure dibuja su respaldo genérico.
export default {};
