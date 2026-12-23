// Errores tipados de la aplicación. Todo error que deba llegar al cliente es un AppError;
// cualquier otra excepción se trata como fallo interno y nunca se filtra su detalle.

export class AppError extends Error {
  /**
   * @param {string} code    código snake_case (ver SPEC §7)
   * @param {string} message texto en español apto para mostrar a un niño
   * @param {number} [status] código HTTP
   * @param {object} [details] datos extra seguros para el cliente (p. ej. { field })
   */
  constructor(code, message, status = 400, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const make = (code, status, fallback) => (message = fallback, details) => new AppError(code, message, status, details);

/** Fábricas de los errores habituales: `throw errors.notFound('Ese planeta no existe.')`. */
export const errors = {
  validation: make('validation', 400, 'Hay algún dato que no es correcto.'),
  unauthorized: make('unauthorized', 401, 'Tienes que entrar con tu cuenta.'),
  forbidden: make('forbidden', 403, 'No puedes hacer eso.'),
  notFound: make('not_found', 404, 'No hemos encontrado lo que buscas.'),
  conflict: make('conflict', 409, 'Eso ya no se puede hacer. Prueba otra vez.'),
  rateLimited: make('rate_limited', 429, '¡Vas muy rápido! Espera un poquito y vuelve a intentarlo.'),
  notEnoughCoins: make('not_enough_coins', 400, 'No tienes suficientes monedas.'),
  notEnoughGems: make('not_enough_gems', 400, 'No tienes suficientes gemas.'),
  alreadyOwned: make('already_owned', 409, '¡Eso ya lo tienes!'),
  locked: make('locked', 403, 'Todavía no has desbloqueado eso.'),
  payloadTooLarge: make('payload_too_large', 413, 'Has enviado demasiados datos.'),
  /** La pestaña se abrió antes de que hubiera formatos nuevos y no sabe enseñarlos (docs/FORMATOS.md §4). */
  clientOutdated: (message = 'Hay una versión nueva del juego. Recarga la página para seguir jugando.') => new AppError('client_outdated', message, 409, { reason: 'client_outdated' }),
  internal: make('internal', 500, 'Algo ha fallado en la nave. Inténtalo de nuevo.'),
};

export const isAppError = (err) => err instanceof AppError;

/** Convierte cualquier error en { status, body } con el formato de la SPEC §7, sin filtrar trazas. */
export function toErrorResponse(err) {
  if (isAppError(err)) {
    const error = { code: err.code, message: err.message };
    if (err.details !== undefined) error.details = err.details;
    return { status: err.status, body: { error } };
  }
  // Errores de body-parser / http-errors (JSON mal formado, cuerpo demasiado grande).
  if (err?.type === 'entity.too.large') return toErrorResponse(errors.payloadTooLarge());
  if (err?.type === 'entity.parse.failed' || err?.type === 'encoding.unsupported' || err?.type === 'charset.unsupported') {
    return toErrorResponse(errors.validation('No hemos entendido los datos enviados.'));
  }
  if (err?.type === 'request.aborted') return toErrorResponse(errors.validation('La petición se ha cortado.'));
  return toErrorResponse(errors.internal());
}
