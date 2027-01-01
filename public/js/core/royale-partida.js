// TriviGalaxia — LA PARTIDA DE MULTIPLICATION ROYALE (docs/ROYALE.md §4): core/partida-guardada.js con lo suyo, y lo que un profe pone para sus clases.
import { PARTIDA } from '../../../shared/royale/contrato.js';
import { api } from './api.js';
import { partidaGuardada } from './partida-guardada.js';

export const { abrir, despedir, soloDe } = partidaGuardada({ clave: 'tg:royale:pendiente', ruta: '/royale/save', maxBytes: PARTIDA.maxBytes });
/** @param {object} ajustes lo que da pickDeviceFields() del juego */
export const ponClase = (uid, ajustes) => api.put(`/royale/clase?user=${uid}`, ajustes);
