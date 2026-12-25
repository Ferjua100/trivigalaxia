// Lo que una cuenta de profe tiene abierto sin ser suyo (docs/CONTROL.md §1.6). Lo decide el servidor (server/services/access.js) y lo dice con
// `byTeacher: true` junto a `owned`, `open` o `unlocked`; aquí solo se lee. En la cuenta de un alumno ese campo no viene nunca.

export const OPEN_BY_TEACHER = 'Abierto por ser profe';
/** ¿Es suyo de verdad (ganado o comprado)? Para lo que se cuenta o se dice que es «tuyo»; para saber si se puede usar, basta con `owned`. */
export const isMine = (x) => !!x?.owned && !x.byTeacher;
/** Ids de los planetas que puede jugar, del usuario de la sesión: los suyos o, si es profe, todos. */
export const playablePacks = (me) => me?.openPacks ?? me?.ownedPacks ?? [];
