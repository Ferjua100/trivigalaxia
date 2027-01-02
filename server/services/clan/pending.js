// DE PASO: lo que aún no está construido del clan de la clase (docs/CLAN.md). Cada parte quita el suyo al hacerlo, y la del cierre borra este archivo:
// tests/integration/clan-permisos.test.js lo recorre, así que una ruta sin hacer ya comprueba sus permisos.
import { AppError } from '../../lib/errors.js';

export const pending = () => new AppError('not_ready', 'Esto todavía no está listo.', 501);
