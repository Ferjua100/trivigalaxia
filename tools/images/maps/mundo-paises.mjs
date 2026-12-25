// El mundo, con los países grandes o muy conocidos en colores.
import { countryMap } from './_geo.mjs';
import { world } from './_mundo.mjs';

const map = world(760, 81, -56);
export default () => countryMap('mundo-paises', {
  ...map, tol: 0.7, specks: 2.4, sees: (g) => g.id !== '010', halo: 9, gap: 54, ringOnly: ['cuba', 'islandia', 'portugal'],
  alt: 'Mapa del mundo con los países grandes o conocidos en colores, sin nombres.', deco: [['ballena', 70, 345, 38], ['velero', 335, 330, 34], ['tortuga', 560, 350, 28], ['delfin', 262, 190, 26]],
});
