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
export const esNegado = (error) => /permission|denied/i.test(`${error?.code ?? ''} ${error?.message ?? ''}`);
