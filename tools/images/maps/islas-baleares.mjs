// Las cuatro islas grandes de Baleares, de cerca. Cabrera y los islotes se ven, sin zona.
import { islands } from './islas-canarias.mjs';

export default () => islands({
  w: 640, h: 420, extent: [[1.1, 38.62], [4.36, 40.12]], provinces: ['07'], keys: ['mallorca', 'menorca', 'ibiza', 'formentera'], rose: [58, 60], alt: 'Mapa de cuatro islas en medio del mar, sin nombres.',
  deco: [['velero', 230, 90, 44], ['delfin', 470, 340, 36], ['tortuga', 250, 330, 32]],
  says: { mallorca: 'la isla más grande', menorca: 'isla mediana y alargada', ibiza: 'isla mediana', formentera: 'isla pequeña, con un rabito' },
});
