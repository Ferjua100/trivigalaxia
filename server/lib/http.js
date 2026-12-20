// Utilidades para rutas Express.

/**
 * Envuelve un manejador async para que sus errores lleguen al manejador central de errores
 * (Express 4 no captura promesas rechazadas). Los manejadores síncronos no lo necesitan.
 *   router.post('/x', asyncHandler(async (req, res) => { ... }));
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve().then(() => fn(req, res, next)).catch(next);
  };
}
