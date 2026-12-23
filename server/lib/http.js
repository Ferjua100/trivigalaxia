// Utilidades para rutas Express.
import { errors } from './errors.js';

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

const DRAIN_FACTOR = 20;

/**
 * Lee un cuerpo binario entero, con tope de tamaño y de tiempo. Si se pasa un poco se termina de leer (tirándolo) para que
 * al navegador le llegue el error; si es enorme o tarda demasiado se contesta ya y se corta la conexión.
 * @param {import('express').Request} req  @param {import('express').Response} res
 * @param {{ maxBytes: number, timeoutMs: number, tooLarge: string, tooSlow?: string }} opts  mensajes al pasarse de tamaño y de tiempo
 * @returns {Promise<Buffer>}
 */
export function readBinary(req, res, { maxBytes, timeoutMs, tooLarge, tooSlow = 'La foto está tardando demasiado en llegar. Vuelve a intentarlo.' }) {
  return new Promise((resolve, reject) => {
    const drainLimit = maxBytes * DRAIN_FACTOR;
    let chunks = [];
    let size = 0;
    const timer = setTimeout(() => cut(errors.validation(tooSlow, { reason: 'upload_timeout' })), timeoutMs);

    function stop() {
      clearTimeout(timer);
      req.off('data', onData).off('end', onEnd).off('close', onClose);
      chunks = null;
    }
    function cut(err) {
      stop();
      res.set('Connection', 'close');
      res.once('finish', () => req.destroy());
      reject(err);
    }
    function onData(chunk) {
      size += chunk.length;
      if (size > drainLimit) cut(errors.payloadTooLarge(tooLarge));
      else if (size <= maxBytes) chunks.push(chunk);
      else chunks = [];
    }
    function onEnd() {
      const body = size > maxBytes ? null : Buffer.concat(chunks);
      stop();
      if (body) resolve(body); else reject(errors.payloadTooLarge(tooLarge));
    }
    function onClose() {
      stop();
      reject(errors.validation('La petición se ha cortado.'));
    }
    if (Number(req.headers['content-length']) > drainLimit) return cut(errors.payloadTooLarge(tooLarge));
    return req.on('data', onData).on('end', onEnd).on('close', onClose);
  });
}
