// Registro de EVENTOS (fundación): type → definición. Los dueños editan weather.js / sky.js /
// surprise.js (o piden otro archivo en NOTAS DE INTEGRACIÓN).
import weather from './weather.js';
import sky from './sky.js';
import surprise from './surprise.js';

export const EVENTS = { ...weather, ...sky, ...surprise };

export function registerEvent(type, def) {
  EVENTS[type] = def;
}

export function getEvent(type) {
  return EVENTS[type] || null;
}

export default EVENTS;
