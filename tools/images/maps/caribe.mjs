// El Caribe y América Central de cerca: los países que en el mapa de América del Norte casi no se ven.
import { geoAzimuthalEqualArea } from 'd3-geo';
import { fit } from './_geo.mjs';
import { islands } from './_mundo2.mjs';

const W = 720, project = geoAzimuthalEqualArea().rotate([78, -17]);
const H = fit(project, [[-98.5, 18], [-57.5, 13], [-78, 28.2], [-80, 5.2]], W, 6);
export default () => islands('caribe', {
  w: W, h: H, project, tol: 0.6, specks: 3, sees: (g) => !['010', '620', '724', '686', '132', '604', '152', '032'].includes(g.id), nums: { 'puerto-rico': '630' }, dots: { barbados: [[-59.55, 13.18]] },
  alt: 'Mapa de América Central y las islas del Caribe, partido en países, sin nombres.', deco: [['ballena', 110, 380, 52], ['velero', 330, 300, 42], ['tortuga', 500, 330, 32], ['delfin', 560, 90, 34]],
});
