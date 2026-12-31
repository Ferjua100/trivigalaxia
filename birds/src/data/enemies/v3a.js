// ENEMIGOS 3.0 — grupo A (agente "enemies-a"): exploración y defensivos.
// id = sufijo de la textura enemy_<id> (arte de Higgsfield instalado; todos miran a la IZQUIERDA).
// Comportamientos REALES en entities/behaviors/v3a.js, sonidos en audio/v3enemiesA.js (prefijo ea_),
// respaldos procedurales en core/procedural/v3enemiesA.js. Formato: el de data/enemies/general.js.
//
//   Exploración: mole (topo excavador), thiefbat (murciélago ladrón), chameleon (camaleón),
//                spiderbot (araña mecánica)
//   Defensivos:  ironknight (caballero de hierro), turtle (tortuga blindada),
//                crystalgolem (gólem de cristal), shieldguard (guardián de escudo)
//
// Dificultad (8-9 años): poca vida (un golpe directo a toda potencia hace más de 100 de daño); cada uno se vence de UNA forma clara que se ve en pantalla, y un
// acierto matemático siempre ayuda (racha de 2: despista a la tortuga, baja la guardia del caballero y
// apaga la cúpula; acierto a la primera: descubre al camaleón). Un fallo nunca hace perder: como mucho ese disparo rinde menos.
//
// Parámetros de cada comportamiento: {id, ...cfg} en `behavior` (aquí o en la entrada del nivel).

const base = { density: 0.002, vulnerability: 1, family: 'v3', hurtFx: true };

export default {
  // ------------------------------------------------------------------ exploración
  mole: {
    ...base,
    name: 'Topo excavador',
    category: 'exploracion',
    hp: 16,
    texture: 'enemy_mole',
    radius: 30,
    spriteScale: 1.3,
    points: 8000,
    noRotate: true,
    defeatAnim: 'spin',
    behavior: 'burrower', // cfg {holes:[x…] | count, range, outMs, hiddenMs}
    description: 'Cava túneles con su casco de minero. Se esconde bajo tierra y asoma por otro montón: mientras está dentro nadie puede tocarlo.',
    weakness: 'Fíjate en el montón de tierra que tiembla y dispara cuando asome.',
    world: 1,
    worlds: [1, 2, 5],
  },
  thiefbat: {
    ...base,
    name: 'Murciélago ladrón',
    category: 'exploracion',
    hp: 12,
    texture: 'enemy_thiefbat',
    radius: 26,
    spriteScale: 1.75,
    points: 9000,
    noRotate: true,
    ignoreGravity: true,
    defeatAnim: 'spin',
    behavior: 'coinThief', // cfg {startCoins, amount, bonus, fleeAfter, flee, radius, speed}
    description: 'Vuela con su antifaz y su saco. Roba monedas y tesoros del nivel y, al cabo de unos turnos, se escapa con todo.',
    weakness: 'Derríbalo antes de que huya: devuelve lo robado y un premio extra.',
    world: 2,
    worlds: [2, 4, 7],
  },
  chameleon: {
    ...base,
    name: 'Camaleón',
    category: 'exploracion',
    hp: 30, // camuflado, un disparo entero le quita como mucho el 60 %
    texture: 'enemy_chameleon',
    radius: 28,
    spriteScale: 1.12,
    points: 8000,
    noRotate: true,
    hurtFx: false,
    behavior: 'mimic', // cfg {revealRadius, hiddenMult}
    description: 'Se pega a un bloque y se disfraza de él: madera, piedra, hielo… Solo se le ven los ojos.',
    weakness: 'Acierta la multiplicación a la primera o da un golpe muy cerca: se asusta y se deja ver.',
    world: 3,
    worlds: [3, 4, 6],
  },
  spiderbot: {
    ...base,
    name: 'Araña mecánica',
    category: 'exploracion',
    hp: 30,
    texture: 'enemy_spiderbot',
    radius: 30,
    spriteScale: 1.3,
    density: 0.0024,
    points: 9000,
    noRotate: true,
    ignoreGravity: true,
    hurtFx: false,
    behavior: 'webCrawler', // cfg {anchor:{x,y}, anchors:[{x,y}], amp, every, hangMult, fallDamage}
    description: 'Araña de latón que sube y baja por su hilo y cambia de una estructura a otra. Colgada casi no nota los golpes.',
    weakness: 'Corta el hilo con el pájaro (o rompe el bloque del que cuelga): se cae y se estropea.',
    world: 6,
    worlds: [4, 6, 8],
  },

  // ------------------------------------------------------------------ defensivos
  ironknight: {
    ...base,
    name: 'Caballero de hierro',
    category: 'defensivo',
    hp: 42,
    texture: 'enemy_ironknight',
    radius: 32,
    spriteScale: 1.22,
    density: 0.0026,
    points: 10000,
    noRotate: true,
    hurtFx: false,
    behavior: 'frontShield', // cfg {front:'left'|'right', arc, frontMult, backMult, explosionMult, streak}
    description: 'Hace guardia con un escudo enorme. Todo lo que le llega de frente rebota: ¡clang!',
    weakness: 'Dale por arriba o por detrás, usa una explosión o encadena 2 aciertos para que baje la guardia.',
    world: 4,
    worlds: [4, 5, 7],
  },
  turtle: {
    ...base,
    name: 'Tortuga blindada',
    category: 'defensivo',
    hp: 34,
    texture: 'enemy_turtle',
    radius: 31,
    spriteScale: 1.32,
    density: 0.0024,
    points: 9000,
    noRotate: true,
    hurtFx: false,
    behavior: 'shellGuard', // cfg {senseRadius, explosionMult}
    description: 'Cuando está alerta y ve venir un pájaro se mete en su caparazón de acero y todo le rebota. Después se queda cansada.',
    weakness: 'Encadena 2 aciertos para despistarla, o dispara justo después de que se haya escondido.',
    world: 2,
    worlds: [2, 3, 6],
  },
  crystalgolem: {
    ...base,
    name: 'Gólem de cristal',
    category: 'defensivo',
    hp: 64, // pierde como mucho media vida por turno: hay que rematarlo en el turno siguiente
    texture: 'enemy_crystalgolem',
    radius: 36,
    spriteScale: 1.25,
    density: 0.0026,
    vulnerability: 0.9,
    points: 11000,
    noRotate: true,
    hurtFx: false,
    behavior: 'regrow', // cfg {regen (fracción de vida por turno), chunks}
    description: 'Con cada golpe pierde un trozo de cristal… pero si pasa un turno sin que le des, el cristal vuelve a crecer.',
    weakness: 'No lo dejes descansar: dale en todos los turnos hasta rematarlo.',
    world: 3,
    worlds: [3, 5, 8],
  },
  shieldguard: {
    ...base,
    name: 'Guardián de escudo',
    category: 'defensivo',
    hp: 22,
    texture: 'enemy_shieldguard',
    radius: 30,
    spriteScale: 1.35,
    points: 10000,
    noRotate: true,
    behavior: 'domeGuard', // cfg {radius, streak, explosionMult}
    description: 'Con su bastón levanta una cúpula azul que protege a todos los enemigos que tiene cerca. A él no lo protege.',
    weakness: 'Véncelo a él primero, o encadena 2 aciertos seguidos para apagar la cúpula durante un disparo.',
    world: 4,
    worlds: [4, 6, 8],
  },
};
