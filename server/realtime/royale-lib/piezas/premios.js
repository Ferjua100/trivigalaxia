// PARTE «árbitro/premios» (docs/ROYALE-EN-LINEA.md §10): el mazo sale de la partida de la cuenta, y copas, liga, guerra, desafíos y monedas los escribe el servidor.
export default function piezaPremios() {
  return {
    // antes(aula, auth, sets, antes, ahora)   aquí se mira que el mazo y los niveles de players/$uid sean los suyos
    /** Una batalla ha acabado. Se llama una sola vez por batalla, también si el servidor se ha reiniciado en medio. */
    acaba() {},
  };
}
