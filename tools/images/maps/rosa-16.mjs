// La rosa de dieciséis rumbos. Lo que se oye cuenta las puntas desde la N, sin decir ningún rumbo.
import { rose } from './rosa-vientos.mjs';

const KEYS = ['n', 'nne', 'ne', 'ene', 'e', 'ese', 'se', 'sse', 's', 'sso', 'so', 'oso', 'o', 'ono', 'no', 'nno'];
export default () => rose(KEYS, { inner: 96, say: (i) => (i ? `${i === 1 ? 'una punta' : `${i} puntas`} después de la N, girando como el reloj` : 'donde está la N') });
