// ENEMIGOS 3.0 — grupo B "ESPECIALES" (dueño: agente enemies-b). Petición del usuario §6.
// Formato de data/enemies/world7.js. Comportamientos REALES en entities/behaviors/v3b.js, sonidos en
// audio/v3enemiesB.js (prefijo eb_), respaldo procedural de cada textura en core/procedural/v3enemiesB.js.
// El arte de Higgsfield (enemy_<id>) ya está instalado; todos miran a la IZQUIERDA.
//
// Cada uno se vence de una forma distinta (8-9 años: todo se avisa y nada hace perder la partida):
//   dimmage     Mago dimensional: abre un portal AZUL delante de él; el pájaro que entra sale por el NARANJA
//               (se ven mientras apuntas: tira por encima). Si lo hieres, se teletransporta a otro sitio.
//   dupghost    Fantasma duplicador: crea copias falsas y se mezcla con ellas. Las copias se deshacen al
//               tocarlas; el de verdad es el único que suelta chispitas (las copias parpadean).
//   drillbot    Robot perforador: entre disparos excava, rompe desde abajo el bloque que sostiene una
//               estructura y sale por otro sitio. Bajo tierra no se le puede golpear.
//   jumper      Saltador: da un gran salto cuando el pájaro se acerca… pero se cansa: el tiro siguiente
//               lo pilla seguro.
//   babydragon  Dragón pequeño: lanza una bola de fuego (avisada) que empuja al pájaro y quema la madera.
//               Después necesita un turno para recargar; por arriba no ve venir al pájaro.
//   iceshaman   Chamán de hielo: convierte en hielo los bloques cercanos (estado 'frozen': resbalan y se
//               rompen con facilidad). Al vencerlo, el hielo se derrite. Distinto del 'freezer' 2.0.

const base = { density: 0.002, vulnerability: 1, family: 'especiales', category: 'especial', noRotate: true };

export default {
  dimmage: {
    ...base,
    name: 'Mago dimensional',
    hp: 18,
    texture: 'enemy_dimmage',
    spriteScale: 1.3, // el dibujo incluye alas/bastón/copias: el cuerpo se vería pequeño
    radius: 31,
    points: 9000,
    defeatAnim: 'spin',
    behavior: 'dimPortal',
    worlds: [4, 7, 8],
    world: 4,
    description: 'Un mago que dobla el espacio. Abre un portal azul delante de él: el pájaro que entra sale disparado por el portal naranja.',
    weakness: 'Los portales se ven mientras apuntas: lanza por encima del azul. Si lo hieres, se teletransporta: ¡búscalo!',
  },
  dupghost: {
    ...base,
    name: 'Fantasma duplicador',
    hp: 14,
    texture: 'enemy_dupghost',
    spriteScale: 1.5, // el dibujo incluye alas/bastón/copias: el cuerpo se vería pequeño
    radius: 30,
    points: 9000,
    ignoreGravity: true,
    defeatAnim: 'pop',
    hurtFx: false,
    behavior: 'duplicator',
    worlds: [3, 7],
    world: 3,
    description: 'Un fantasma juguetón que crea copias de sí mismo y se esconde entre ellas. Las copias se deshacen como humo al tocarlas.',
    weakness: 'Solo uno es de verdad: el que suelta chispitas. Las copias parpadean de vez en cuando.',
  },
  drillbot: {
    ...base,
    name: 'Robot perforador',
    hp: 30,
    texture: 'enemy_drillbot',
    spriteScale: 1.2, // el dibujo incluye alas/bastón/copias: el cuerpo se vería pequeño
    radius: 32,
    density: 0.0026,
    points: 9500,
    vulnerability: 0.9,
    behavior: 'driller',
    worlds: [5, 6, 8],
    world: 5,
    description: 'Un robot con un taladro enorme. Entre disparo y disparo excava un túnel, rompe una estructura desde abajo y sale por otro sitio.',
    weakness: 'Bajo tierra no puedes darle: fíjate dónde asoma y golpéalo cuando esté fuera. Lo que derriba también te da puntos.',
  },
  jumper: {
    ...base,
    name: 'Saltarín',
    hp: 14,
    texture: 'enemy_jumper',
    radius: 30,
    points: 8500,
    behavior: 'dodger',
    worlds: [2, 6],
    world: 2,
    description: 'Una rana con patas de muelle. Cuando ve venir al pájaro da un salto enorme y lo esquiva… pero después se queda sin fuerzas.',
    weakness: 'Tras esquivar se cansa: el siguiente disparo lo pilla seguro.',
  },
  babydragon: {
    ...base,
    name: 'Dragoncito',
    hp: 22,
    texture: 'enemy_babydragon',
    spriteScale: 1.45, // el dibujo incluye alas/bastón/copias: el cuerpo se vería pequeño
    radius: 31,
    points: 9500,
    behavior: 'fireballer',
    worlds: [5, 7],
    world: 5,
    description: 'Un dragón pequeño y gruñón. Lanza una bola de fuego que empuja al pájaro y quema los bloques de madera que toca.',
    weakness: 'Después de escupir fuego echa humo y necesita un turno para recargar. Tampoco ve a los pájaros que le caen desde arriba.',
  },
  iceshaman: {
    ...base,
    name: 'Chamán de hielo',
    hp: 18,
    texture: 'enemy_iceshaman',
    spriteScale: 1.3, // el dibujo incluye alas/bastón/copias: el cuerpo se vería pequeño
    radius: 31,
    points: 9000,
    behavior: 'iceShaman',
    worlds: [3, 8],
    world: 3,
    description: 'Con su bastón de copo de nieve convierte en hielo los bloques que tiene cerca: resbalan y se vuelven frágiles.',
    weakness: 'Los bloques helados se rompen muy fácil: aprovéchalo. Al vencerlo, todo su hielo se derrite.',
  },
};
