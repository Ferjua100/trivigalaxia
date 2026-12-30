// Clásicos · Los errores de una mesa, con la frase de shared/clasicos/online.js: throw tableError('not_host'). `message` y `details`, si hay algo más preciso.
import { ERRORS } from '../../../shared/clasicos/online.js';
import { rtError } from '../lib/config.js';

const HTTP = Object.freeze({ validation: 400, room_not_found: 404, not_host: 403, banned: 403, not_friends: 403, no_class: 403, other_class: 403, other_table: 403, class_wait: 403, class_off: 403, invite_expired: 410, tables_full: 503, server_restarting: 503 });
export const tableError = (code, { message = ERRORS[code], details } = {}) => rtError(code, message, HTTP[code] ?? 409, details);
