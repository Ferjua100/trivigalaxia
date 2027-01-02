// ENTRAR EN UNA BATALLA con la partida al día (docs/ROYALE-EN-LINEA.md §10): el servidor mira en la partida guardada si ese mazo es suyo. Lo rellena pedidos.js, que es quien la manda;
// la conexión (royale/src/net/onlineSession.js) solo conoce esto.
export const entrar = {
  /** Antes de decir con qué se juega: una carta recién comprada tiene que haber llegado. */
  async antes() {},
  /** No le han dejado entrar: el motivo, para el alumno. */
  async porQue(sala) { void sala; return 'No se ha podido entrar en la batalla. Prueba otra vez.'; },
  /** Y se le enseña, diga lo que diga después la pantalla. */
  avisa(texto) { void texto; },
};
export const FALLO_NUESTRO = 'La partida se ha perdido por un fallo nuestro. No cuenta.';
/** ¿Ha desaparecido la sala? Pasa si el servidor se para de golpe: lo que no existe no se puede leer. Sin red no se sabe, y se dice que no. `lee()`: la lectura de algo suyo que tiene siempre. */
export async function yaNoEsta(lee) {
  try { return (await lee()) === null; } catch (error) { return esNegado(error); }
}
export const esNegado = (error) => /permission|denied/i.test(`${error?.code ?? ''} ${error?.message ?? ''}`);
