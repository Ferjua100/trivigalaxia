// Enemigos del MUNDO 12 «El Universo Legendario» (4.0). Dueño: agente `world12`.
// Formato de data/enemies/world8.js: tipo: { name, hp, texture: 'enemy_<tipo>', radius, density, points, vulnerability,
//   behavior: 'id' | {id, ...cfg} | [...], ignoreGravity?, noRotate?, spawnAnim?, description, weakness, category, worlds }
// Convención 4.0: el id del tipo es la clave de arte sin 'enemy_' (enemy_starsoldier → 'starsoldier'). El arte mira a la IZQUIERDA.
// Comportamientos: entities/behaviors/v4w12.js · sonidos: audio/v4w12.js · respaldos procedurales: core/procedural/v4w12.js.
// Cualquier tipo admite variante en el nivel: { type: 'starsoldier', x, y, variant: 'elite' | 'legendary' | 'ascended' }.
//
// Cada uno se vence de una forma distinta (8-9 años: todo se avisa y nada castiga):
//   starsoldier   FORMACIÓN ESTELAR: si tiene otro soldado cerca (un hilo de estrellas los une), los golpes le hacen la
//                 mitad. Solo, es un gremlin corriente. Las explosiones y los meteoritos no entienden de formaciones.
//                 Lleva armadura de METAL: los pulsos magnéticos lo arrancan de su sitio.
//   colossusbot   ROBOT COLOSAL blindado: los golpes de pájaro rebotan (35 %). Tiene tres TORNILLOS (tres luces): cada
//                 acierto le afloja uno; sin tornillos queda SOBRECARGADO dos turnos (×1,5 de daño). Cada dos turnos
//                 da un PISOTÓN avisado que hace saltar los bloques de alrededor (¡también los de su propia torre!).
//   ancientalien  TELEQUINESIS: levanta en el aire a un compañero para apartarlo del tiro. Si golpeas al alienígena, lo
//                 vences o aciertas a la primera, pierde la concentración… y lo que levitaba SE ESTRELLA contra el suelo.
//   galhunter     CAZADOR con jetpack: vuela y ESQUIVA de un acelerón al primer pájaro que se le acerca; después el
//                 jetpack se recarga durante todo el turno siguiente. Un acierto a la primera se lo atasca.
//   cosmicguard   GUARDIA CÓSMICA: cambia de postura en cada turno (se ve su escudo): ESCUDO AL FRENTE para los tiros
//                 directos o ESCUDO ARRIBA para los tiros por alto. Dale por el lado que deja al descubierto.
//   stareater     DEVORADOR DE ESTRELLAS: una bola negra que flota y atrae un poco a los pájaros. Cada turno que pasa
//                 sin recibir un golpe se come una estrella y crece (hasta tres). Al vencerlo las suelta todas: puntos y monedas.

const base = { density: 0.002, vulnerability: 1, family: 'cosmos', category: 'cosmos', worlds: [12] };

export default {
  starsoldier: {
    ...base,
    name: 'Soldado Estelar',
    hp: 34,
    texture: 'enemy_starsoldier',
    radius: 31,
    spriteScale: 1.25,
    points: 8000,
    noRotate: true,
    metal: true,
    behavior: 'w12Soldier',
    description: 'Un soldado con armadura de estrellas. Nunca patrulla solo: con un compañero cerca forma una muralla.',
    weakness: 'Sepáralos: sin un compañero cerca los golpes le duelen el doble. Las explosiones y los meteoritos rompen la formación. Su armadura es de metal: ¡los imanes tiran de él!',
    abilities: ['Formación estelar: la mitad de daño junto a otro soldado', 'Armadura de metal'],
  },
  colossusbot: {
    ...base,
    name: 'Robot Colosal',
    hp: 84,
    texture: 'enemy_colossusbot',
    radius: 44,
    spriteScale: 1.3,
    density: 0.004,
    points: 14000,
    noRotate: true,
    metal: true,
    behavior: 'w12Colossus',
    description: 'Un robot enorme pilotado por un gremlin dentro de una cúpula. Sus puños pesan más que una torre entera.',
    weakness: 'Cada acierto le afloja un tornillo: con tres se sobrecarga y los golpes le duelen muchísimo. Las explosiones no rebotan en su blindaje.',
    abilities: ['Blindaje: los golpes de pájaro rebotan', 'Pisotón que hace saltar los bloques', 'Se sobrecarga con tres aciertos'],
  },
  ancientalien: {
    ...base,
    name: 'Alienígena Ancestral',
    hp: 30,
    texture: 'enemy_ancientalien',
    radius: 30,
    spriteScale: 1.3,
    points: 9500,
    noRotate: true,
    behavior: 'w12Alien',
    description: 'Un sabio muy viejo con un bastón de estrellas. Mueve las cosas con la mente… mientras nadie lo distraiga.',
    weakness: 'Golpéalo o acierta la pregunta a la primera: pierde la concentración y lo que levitaba se estrella contra el suelo.',
    abilities: ['Telequinesis: levanta a un compañero', 'Pierde la concentración con los aciertos'],
  },
  galhunter: {
    ...base,
    name: 'Cazador Galáctico',
    hp: 30,
    texture: 'enemy_galhunter',
    radius: 30,
    spriteScale: 1.3,
    points: 10000,
    ignoreGravity: true,
    noRotate: true,
    behavior: 'w12Hunter',
    description: 'Vuela con su jetpack y tiene unos reflejos de campeón: ve venir a tu pájaro y… ¡fiu!, ya no está.',
    weakness: 'Solo esquiva una vez: después el jetpack se recarga durante todo el turno siguiente. Un acierto a la primera se lo atasca, y las explosiones lo alcanzan igual.',
    abilities: ['Vuela', 'Esquiva al primer pájaro', 'El jetpack necesita un turno de recarga'],
  },
  cosmicguard: {
    ...base,
    name: 'Guardián Cósmico',
    hp: 52,
    texture: 'enemy_cosmicguard',
    radius: 35,
    spriteScale: 1.25,
    density: 0.003,
    points: 12000,
    noRotate: true,
    behavior: 'w12Guard',
    description: 'Un guardián hecho de cielo estrellado, con hombreras de oro. Su escudo de luz siempre mira hacia algún lado.',
    weakness: 'Mira su escudo: si lo tiene AL FRENTE, tira por alto para que el pájaro le caiga encima; si lo tiene ARRIBA, dispara directo.',
    abilities: ['Escudo al frente o escudo arriba', 'Cambia de postura cada turno'],
  },
  stareater: {
    ...base,
    name: 'Devorador de Estrellas',
    hp: 40,
    texture: 'enemy_stareater',
    radius: 32,
    spriteScale: 1.5,
    points: 11000,
    ignoreGravity: true,
    noRotate: true,
    behavior: 'w12Eater',
    description: 'Una bola negra con anillo y un hambre infinita. Cada estrella que se come lo hace más grande.',
    weakness: 'No lo dejes comer: un golpe en cada turno le quita el apetito. Cuando lo vences suelta todas las estrellas que se había comido.',
    abilities: ['Flota y atrae a los pájaros', 'Se come una estrella por turno y crece', 'Suelta sus estrellas al ser derrotado'],
  },
};
