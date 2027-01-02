# Carnaval · reparto para construir
Todo en `carnaval/proyecto`. Un archivo, un dueño: si hace falta algo de otro, se pide en `carnaval/plan/PEDIDOS.md` (añadir al final). Contrato: `plan/REGLAS.md`.

**Base**: lista. Planeta Fiesta está unido a la versión 28 y escondido (`packs.openSeasons`, ya escrito).

**Orden**: 1 primero, lo justo para que existan `shared/seasons.js`, la migración y las rutas con sus formas. Luego 1, 2, 3 y 4 a la vez. Después 5. La 6, solo cuando estén juntos Carnaval y el planeta de la clase.

## 1. Servidor
Nuevos: `shared/seasons.js` · `server/db/migrations/700_seasons.js` · `server/services/seasons.js` (confeti, camino, final) · `server/services/seasonFloat.js` (carroza) · `server/routes/season.js` (también `/api/groups/:id/season`) · `tests/unit/temporada-*.test.js` · `tests/integration/temporada-*.test.js` · `tests/temporada-kit.js`.
Cambia: `server/services/` → `rewards.js` (`season` en `mergeRewards` e `isEmptyRewards`) · `clanMissions.js` (hueco largo y `eased_day` al volver) · `missions.js` (`seasons.missionsDone` al recoger la última del día) · `groups.js` (`seasons.leaving`) · `control.js` (`seasonsOff`) · `packs.js` (venta desde `shopFrom`) · `games.js` (prueba de Fiesta) · `shop.js` (cómo se consigue; ocultar antes de empezar) · `profile.js` (medallas) · `accountData.js`.

## 2. Dibujos y catálogo
Nuevos: `public/img/temporada/v1/` (WebP recortados de `arte/`; avatares y marcos a 320 px, objetos a 192, adornos y carroza a 512, fondos a 1600 de ancho; todo junto, menos de 2 MB) · `public/js/art/temporada.js` (`seasonArt(id)`, `floatArt(phase)`, `medalArt(metal)`, `seasonBody`, `seasonFrame`) · `tools/temporada/recortar.py` · `tests/unit/temporada-dibujos.test.js`.
Cambia: `shared/catalog.js` (9 avatares, 4 marcos, tema y título) · `public/js/art/avatars.js` y `public/js/art/index.js` (enganche, como los de Birds: el avatar se encoge hasta el hueco del marco) · `server/index.js` (`cacheControlFor`) · `public/sw.js` (`isLive`).
Los 16 adornos se recortan y se guardan en `carnaval/arte/recortes/`, **fuera del proyecto**, hasta la parte 6.

## 3. La pantalla de Carnaval
Se parte de `maquetas/` (`temporada.js` y `temporada.css`). Nuevos: `public/js/views/temporada.js` · `public/js/views/temporada/` (camino, carroza, final, carroza en grande para la pizarra) · `public/css/views/temporada.css` · `tests/integration/temporada-pantalla.test.js`.
Cambia: `public/js/core/routes.js` (`/temporada`, `/temporada/carroza/:id`).
Hasta que la parte 1 conteste de verdad, con datos de muestra de las formas de §11.

## 4. Las puertas, en las pantallas que ya hay
Nuevo: `public/js/ui/temporada-entrada.js` (Inicio y mapa de juegos), con su CSS aparte: el de la temporada no entra en la primera carga.
**Sin maqueta todavía**, hay que dibujarlas antes de construir: la línea «+46 de confeti», la carroza en «Mi clan» y «Mis clases», la carroza en grande para la pizarra, la lista del profe y la medalla en el perfil.
Cambia: `public/js/ui/rewards.js` (línea de confeti, también al recoger las misiones del día; rareza de avatares y marcos de temporada) · `public/js/core/control.js` · `public/js/views/` → `inicio.js`, `juegos.js`, `planeta.js`, `modos/comun.js`, `tienda.js`, `tienda/piezas.js`, `coleccion.js`, `perfil.js`, `perfil/vitrina.js`, `clan/comun.js`, `clan/misiones.js`, `clan/portada.js`, `panel-profe.js`, `mis-clases/alumno.js`, `mis-clases/profe-clase.js` y el nuevo `mis-clases/profe-temporada.js` · los CSS de esas pantallas que hagan falta · `tests/integration/temporada-puertas.test.js`.

## 5. Cierre
Cambia: `shared/version.js` · `public/js/views/ayuda.js` · `docs/` (`TEMPORADAS.md` §4, `CLAN.md` §6, `CONTROL.md`, `API.md`, `ARCHITECTURE.md` con el 700, `DEPLOY.md` con la vuelta atrás) · `README.md` · «37 planetas» en `public/js/views/portada.js` y los documentos que dicen 36 (`TEMPORADAS.md` §2), con `tests/unit/recuentos.test.js` · tests de antes que cuenten planetas, avatares o marcos.
Comprueba §12 entero, mira cada pantalla en los seis tamaños y deja capturas en `carnaval/capturas/`. Arregla lo ajeno solo cuando su dueño haya terminado.

## 6. Unir con el planeta de la clase (más adelante)
Con las dos ramas juntas y sin escribir en `planeta1`: las 16 piezas en `shared/planeta/catalogo.js`, sus dibujos en `public/img/planeta/`, los dos tipos nuevos en `reader()` de `server/services/home.js`, los nombres de adornos en el camino, y las líneas cruzadas de REGLAS §9. Versión siguiente.
