// Torres de la Galaxia · LO QUE COMPARTEN TODAS SUS PARTES (docs/TORRES.md): el nombre, qué se puede elegir y los topes. Sin un solo import.
// Las cartas de cada mazo y los números del combate no están aquí: son de shared/torres/datos/.

/** El nombre que se ve, y el ÚNICO sitio donde está escrito. Los identificadores internos (`torres`) no cambian aunque cambie. */
export const TORRES_NAME = 'Torres de la Galaxia';
/** Identificador interno: su interruptor (CONTROL.switchableModes), su aviso en GET /api/me, `game` en las rutas y su clave en el equipo. */
export const TORRES = 'torres';
/** Sube cuando cambia lo que recibe o devuelve montar(): la pantalla y el paquete juntado tienen que llevar el mismo. */
export const CONTRATO = 1;
export const PAQUETE = Object.freeze({ programa: '/torres/torres.js', estilos: '/torres/torres.css', datos: '/torres/contenido.json', dibujos: '/torres/dibujos/v1/', musica: '/torres/musica/v1/' });

export const MAZOS = Object.freeze([
  { id: 'valientes', name: 'Los primeros valientes', line: 'Escudo, arqueras y un gigante. Bueno para empezar.' },
  { id: 'fanfarria', name: 'Fanfarria', line: 'Un trompetero que anima a los demás.' },
  { id: 'bosque', name: 'Bosque vivo', line: 'Brotes, raíces y champiñones.' },
  { id: 'dragones', name: 'Dragones y chispas', line: 'Mucho fuego y cosas que vuelan.' },
].map(Object.freeze));
/** `id`: el del campo en los datos del combate. */
export const CAMPOS = Object.freeze([
  { id: 'reino_aprendices', name: 'Reino de los Aprendices' },
  { id: 'bosque_encantado', name: 'Bosque Encantado' },
  { id: 'volcan_dragones', name: 'Volcán de los Dragones' },
].map(Object.freeze));
export const NIVELES = Object.freeze([
  { id: 'facil', name: 'Fácil' },
  { id: 'normal', name: 'Normal' },
  { id: 'dificil', name: 'Difícil' },
].map(Object.freeze));
export const DE_SALIDA = Object.freeze({ mazo: 'valientes', campo: 'reino_aprendices', nivel: 'facil' });

/** Lo elegido, con lo que falte o no exista cambiado por lo de salida. */
export function eleccion(o = {}) {
  const valido = (lista, id, otro) => (lista.some((x) => x.id === id) ? id : otro);
  return { mazo: valido(MAZOS, o?.mazo, DE_SALIDA.mazo), campo: valido(CAMPOS, o?.campo, DE_SALIDA.campo), nivel: valido(NIVELES, o?.nivel, DE_SALIDA.nivel) };
}
/** El curso con el que se piden las operaciones: 1 a 6. Sin curso (el profe), 3. */
export const cursoDe = (grade) => (Number.isInteger(grade) && grade >= 1 && grade <= 6 ? grade : 3);

/** Topes que comprueban las pruebas. KB de 1024. `br`: comprimido, que es como viaja. */
export const TOPES = Object.freeze({
  programaBrKB: 200, estilosBrKB: 30, datosBrKB: 35,
  dibujosMB: 3.5, dibujoKB: 150, dibujosPorBatallaKB: 1600, musicaMB: 2.5,
  ordenes: 200, ordenesKB: 8,
});
