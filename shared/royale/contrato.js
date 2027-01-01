// Operation Royale · LO QUE COMPARTEN TODAS SUS PARTES (docs/ROYALE.md): el nombre, dónde está cada cosa y los topes.
import { esObjeto, problemaDe } from '../partida-guardada.js';

/** El nombre que se ve en la web, y el ÚNICO sitio donde está escrito fuera del propio juego. */
export const ROYALE_NAME = 'Operation Royale';
/** Identificador interno: su interruptor (CONTROL.switchableModes), su aviso en GET /api/me, `game` en las rutas y su dirección. Es el del juego que había antes en este sitio del mapa, para que nadie pierda lo que tuviera puesto. */
export const ROYALE = 'torres';
/** Sube cuando cambia lo que la página de la web le da al juego (public/js/views/royale.js ↔ royale/casa/puente.js). */
export const CONTRATO = 3;
/** Los dibujos, la música y las letras no cambian dentro de su carpeta: si cambia alguno, carpeta nueva (v2) y aquí su nombre. */
export const FIJO = '/royale/v1/';
export const PAQUETE = Object.freeze({ programa: '/royale/royale.js', estilos: '/royale/royale.css', contenido: '/royale/contenido.json', fijo: FIJO });

/** La partida guardada (docs/ROYALE.md §4). */
export const PARTIDA = Object.freeze({
  version: 19,                 // CURRENT_SCHEMA del juego: una prueba comprueba que es la misma
  maxBytes: 600_000,           // en claro
  maxZip: 200_000,             // comprimida, que es como viaja
  profundidad: 12, nodos: 60_000, clave: 120, texto: 4_000,
});
/** Las órdenes que viajan con ella (§6): cuántas como mucho, cuántas se hacen de una vez, cuántas cuentas contestadas, cuánto puede adelantar el reloj y de cuándo puede ser lo hecho sin red. El sobre entero, en claro y comprimido. */
export const ORDENES = Object.freeze({ max: 400, deUnaVez: 40, mates: 300, adelanto: 60_000, atraso: 7 * 86_400_000, maxBytes: 1_200_000, maxZip: 350_000 });
/** Las secciones que tiene que llevar. Lo que haya de más se guarda igual: el juego conserva lo que no conoce. */
export const SECCIONES = Object.freeze(['profile', 'wallet', 'cards', 'decks', 'towerTroops', 'arenas', 'missions', 'achievements', 'cosmetics', 'math', 'stats', 'shop', 'daily', 'events', 'settings', 'flags', 'touchdown']);
/** Qué le pasa a esa partida, o null si vale. */
export const problema = (save) => problemaDe(save, PARTIDA, SECCIONES, 'schemaVersion');

/** Lo que solo crece en una partida: si lo que llega tiene menos que lo guardado, o nació otro día, no es la misma y no se guarda encima. Ponerla a cero es del profe (§4). */
const CRECE = [(s) => s.stats?.battles, (s) => s.stats?.chestsOpened, (s) => s.stats?.playTimeSec, (s) => s.math?.totals?.correct, (s) => s.math?.totals?.wrong, (s) => s.touchdown?.stats?.battles];
export const esOtra = (antes, ahora) => (antes.createdAt !== undefined && ahora.createdAt !== antes.createdAt) || CRECE.some((n) => n(antes) > 0 && !(n(ahora) >= n(antes)));

/** Lo que un profe pone en la Zona del profesor y vale para sus clases: la forma la da pickDeviceFields() (royale/src/persistence/deviceFields.js), y el juego lo revisa al ponerlo. */
const DE_CLASE = ['settings', 'math', 'eventsTeacher'];
export const problemaDeClase = (x) => (!esObjeto(x) ? 'no es un objeto' : Object.keys(x).some((k) => !DE_CLASE.includes(k)) ? 'algo de más' : problemaDe({ ...x, version: 1 }, { version: 1, nodos: 4000, profundidad: 10, texto: 200, clave: 60 }, ['settings', 'math']));

/** Topes de peso que comprueban las pruebas. KB de 1024. `br`: comprimido, que es como viaja. */
export const TOPES = Object.freeze({ programaBrKB: 560, estilosBrKB: 90, contenidoBrKB: 170, fijoMB: 42 });
