// Un planeta de ejemplo para las dos páginas de muestra (planeta.html y clan.html): qué hay en cada tierra y cuándo aparece cada cosa del cielo.
// En el juego todo esto lo dice el servidor.
import { ZONAS } from './zonas.js';

const D = (t) => t.split(' ').map((x) => (/^(m|d)-/.test(x) ? x : 'd-' + x));
const COSAS = {
  pradera: ['molino robot tulipanes arbol-puerta balon cenador osito farol', 'm-conejo'],
  bosque: ['setas-luz casita-pajaros nido-huevos columpio hoguera elefante farol estanque', 'm-zorro'],
  playa: ['castillo-arena sombrilla sandia hamaca ancla cometa balon cofre-loro', 'm-tortuga'],
  nieve: ['muneco-nieve abeto trineo bola-nieve hoguera farol-piedra tambor tetera', 'm-pinguino'],
  otono: ['espantapajaros libro-rosa calabaza mecedora lapiz buzon globo-terraqueo cojines', 'm-erizo'],
  jardin: ['caballo-ajedrez arco-rosas dado:azul fuente torre-cartas caballo-alado trono pensamientos', 'm-rana'],
  desierto: ['piramide globo-atado brujula deposito-agua telescopio sistema-solar baul reloj-arena', 'm-gatito'],
  feria: ['carro-globos carrito-helados caballito canon-confeti tambor guinol mascara helado', 'm-hamster'],
  volcan: ['antorcha dino caldero hoguera cofre-loro columna farol-piedra copa', 'm-triceratops'],
  cristal: ['pilar-estrella farol-piedra bombilla caballo-alado reloj-arena escalera-estrella lupa copa', 'm-perrito'],
  jungla: ['dino:azul cofre-loro cesta-fruta puente tambor antorcha sandia mascara', 'm-loro'],
  nubes: ['escalera-estrella caballo-alado cojines globo-viaje pilar-estrella arco-rosas piano corazon', 'm-nube'],
  mar: ['fuente-ballena cofre-loro ancla esqueleto piscina columna globo-terraqueo caldero', 'm-ballena'],
  dulces: ['casa-jengibre carrito-helados tetera cerezo sandia arco-puzle helado cesta-fruta', 'm-unicornio'],
  futuro: ['robot:morado perro-robot lupa eolico bombilla abaco telescopio mochila:rosa', 'm-alien'],
};
const CUANDO = [['isla', 3], ['cometa', 5], ['estacion', 7], ['luna-hielo', 9], ['ovni', 10], ['ballena', 12], ['planeta-anillo', 13], ['anillo', 15]];
const CASAS = ['casa-tejado', 'casa-seta:azul', 'casa-iglu', 'casa-torre', 'casa-caracol', 'casa-calabaza', 'casa-barco', 'casa-magdalena'];
export const cieloDe = (n) => CUANDO.filter(([, m]) => n >= m).map(([c]) => c), siguienteDe = (n) => ZONAS[n]?.id ?? null;
const etapaDe = (i, n) => (n < 3 ? 1 : n >= 15 ? (i < 9 ? 3 : 2) : i < n * .3 ? 3 : i < n * .72 ? 2 : 1);

/** La tierra número i de un planeta que tiene n. */
export function tierra(i, n, etapa = 0) {
  const [cosas, mascota] = COSAS[ZONAS[i].id], e = etapa || etapaDe(i, n);
  return { id: ZONAS[i].id, etapa: e, sitios: D(cosas).slice(0, [0, 3, 5, 8][e]), mascota };
}
/** El estado entero que se le da al motor. */
export const planetaDe = (n, etapa = 0) => ({
  zonas: ZONAS.slice(0, n).map((_, i) => tierra(i, n, etapa)), siguiente: siguienteDe(n), cielo: cieloDe(n), casas: CASAS
});
