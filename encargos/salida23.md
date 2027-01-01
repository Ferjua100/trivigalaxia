# Salida 23: unir y comprobar (sin publicar)
Ramas: royale-profe (lleva royale-igual), birds-carga (964e619d), cuentas-de-golpe. Todas ya en VIEWS_VERSION 23.
- Chocan docs/CLIENT.md y el paquete de Birds (public/birds/*): conservar los dos lados y regenerar con `npm run birds:juntar`.
- **Comprobar en Operation Royale lo mismo que falló en Birds:** una descarga colgada, 502, reinicio a media carga, red lenta que avanza, memoria al entrar y salir varias veces. Si tiene el mismo punto débil, arreglarlo reutilizando lo de Birds.
- royale-igual y birds-carga tocan las dos la partida guardada común: repetir juntas las pruebas de sin conexión.
- Repetir: 22→23 y vuelta, 19 a la vez con 512 MB, todas las pruebas.
- cuentas-de-golpe CERRADO (3691383e). Ramas de la 23: royale-profe, birds-pantalla (incluye birds-carga), cuentas-de-golpe.
- «Última partida» tiene que contar también Operation Royale (en la rama no existía). Torres desaparece al entrar Royale.
- Comprobar que una cuenta creada de golpe entra directa a Royale y a Birds.
- royale-profe CERRADO (5aa05683), incluye royale-igual. **Mirar: en «Desafíos del día» pulsar «¡Jugar!» no cambió la pantalla en una prueba**; comparar con el original y arreglar si es fallo.
- birds-pantalla sigue en marcha: unir primero royale-profe + birds-carga + cuentas-de-golpe; birds-pantalla, al final.

## birds-pantalla CERRADO (3c9a8bba) — PARA QUIEN CIERRA LA VERSIÓN («cerrar»); manda sobre lo anterior
Antes de pasar todas las pruebas: unir la rama birds-pantalla (regenerar el paquete de Birds y la foto de vistas) y usar su pieza común (public/js/ui/pantalla-completa.js, docs/CLIENT.md §6.19) en Operation Royale: pantalla completa en móvil y tableta. Royale de pie ya tiene su propio reparto vertical: **no girarlo** si de pie se ve bien; solo aprovechar todo el hueco. Comprobar con toques que se juega una carta. Lleva también un arreglo de la pausa de Birds («Continuar» no quitaba el menú): probar que Royale no tiene algo parecido.
(Quien une al principio y quienes prueban: no tocar esto.)
