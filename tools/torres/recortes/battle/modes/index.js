// Los modos de combate. En esta copia solo está la batalla de siempre: tres torres por lado y un reloj.
import { createRegistry } from '../../core/registry.js';
import classic from './classic.js';

export const modeHandlers = createRegistry('battleMode');
export const registerMode = (id, impl) => modeHandlers.register(id, { id, ...impl });
export function getModeHandler(id) { return modeHandlers.get(id) || modeHandlers.get('classic'); }

registerMode('classic', classic);
