// TriviGalaxia — iconos del arte para logros y categorías de logros.
//
// El servidor manda cada logro con un emoji de referencia (`icon`), pero en la interfaz no se pintan emojis
// del sistema (docs/CLIENT.md §5.5): cada logro tiene aquí su icono de `icon()` (§9.6). Si llega un logro
// que no está en la tabla se usa el icono de su categoría y, en último caso, `logros`.
//
//   import { iconoLogro, iconoCategoria, nivelLogro, insigniaLogro } from '/js/views/logros/iconos.js';
//   badgeEl(iconoLogro(a.id, a.category), nivelLogro(a.tierName), { size: 84, locked: a.tier === 0 })
//   showRewards(res.rewards, { render: { achievement: insigniaLogro } })      // logros con icono propio en la secuencia

import { badgeEl } from '/js/art/index.js';

const POR_LOGRO = {
  // sabiduría
  'primer-acierto': 'check', 'aciertos-100': 'estrella', 'aciertos-500': 'cerebro', 'respuestas-250': 'editar', 'dificiles-25': 'fuego',
  // habilidad
  'combo-5': 'rayo', 'combo-10': 'rayo', 'combo-15': 'aventura', 'rapido-10': 'cronometro', 'rapido-50': 'reloj',
  'perfecta-1': 'estrella', 'perfectas-5': 'corona', 'partidas-10': 'jugar',
  // campaña
  'primer-nivel': 'bandera', 'niveles-20': 'planeta', 'estrellas-30': 'estrella', 'niveles-perfectos-5': 'estrella',
  'primer-jefe': 'escudo', 'aventura-5-jefes': 'escudo', 'aventura-completa': 'corona',
  // modos
  'supervivencia-10': 'corazon', 'contrarreloj-10': 'cronometro', 'reto-diario-1': 'calendario', 'reto-perfecto': 'calendario',
  'repaso-1': 'cerebro', 'repaso-limpio-10': 'recargar',
  'escalera-peldanos': 'flecha-arriba', 'escalera-sin-comodines': 'estrella', 'escalera-cimas': 'corona',
  // online
  'primera-batalla': 'online', 'batallas-10': 'escudo', 'victorias-online-1': 'trofeo',
  'liga-plata': 'ranking', 'liga-oro': 'ranking', 'liga-platino': 'ranking', 'liga-diamante': 'gema', 'liga-leyenda': 'corona',
  'torneo-1': 'bandera', 'torneo-dias': 'corazon', 'torneo-duelos': 'online', 'torneo-cielos': 'planeta', 'torneo-remontada': 'aventura', 'torneo-no-me-rindo': 'estrella', 'torneo-grada': 'amigos', 'torneo-copa': 'corona',
  // colección
  'primer-planeta': 'planeta', 'planetas-10': 'planeta', 'coleccion-15': 'mochila', 'cofres-1': 'cofre-madera',
  'primera-compra': 'tienda', 'ruleta-1': 'ruleta',
  // constancia
  'racha-3-dias': 'calendario', 'racha-7-dias': 'calendario', 'racha-30-dias': 'calendario', 'nivel-5': 'flecha-arriba', 'nivel-50': 'estrella',
  'misiones-5': 'misiones', 'dia-completo-1': 'misiones', 'recompensas-7': 'regalo',
  // amigos
  'primer-amigo': 'amigos', 'amigos-5': 'amigos',
  // crucigramas
  'cruci-primero': 'crucigrama', 'cruci-hechos': 'editar', 'cruci-estrellas': 'estrella', 'cruci-mapas': 'aventura', 'cruci-secretas': 'candado-abierto',
  'cruci-sin-ayuda': 'corona', 'cruci-diario': 'calendario', 'cruci-online': 'online', 'cruci-duo': 'amigos', 'cruci-enviar': 'compartir',
  'cruci-gigantes': 'escudo', 'cruci-coronas': 'corona',
  'cruci-album': 'aventura', 'cruci-veinte-gigantes': 'escudo', 'cruci-todas-coronas': 'corona',
  // Multiplica Birds
  'birds-niveles': 'bandera', 'birds-estrellas': 'estrella', 'birds-mundos': 'planeta', 'birds-jefes': 'escudo', 'birds-perfectos': 'check', 'birds-bestiario': 'buscar',
  'birds-explorador': 'mapa', 'birds-desafios': 'trofeo', 'birds-adornos': 'mochila', 'birds-multiverso': 'corona',
  // clásicos
  'clasicos-primera': 'juegos', 'clasicos-partidas': 'recargar', 'clasicos-ganar': 'trofeo', 'clasicos-avisar': 'altavoz-voz', 'clasicos-pillar': 'ojo',
  'clasicos-farol': 'buscar', 'clasicos-comodin': 'estrella', 'clasicos-mesa-llena': 'sala', 'clasicos-calculo': 'cerebro', 'clasicos-seguidas': 'rayo',
  'clasicos-sin-fallo': 'corona', 'clasicos-tablas': 'cuadrado', 'clasicos-y-tu': 'ayuda', 'clasicos-domar': 'escudo', 'clasicos-variado': 'mochila',
  // ajedrez
  'ajedrez-primera': 'juegos', 'ajedrez-partidas': 'recargar', 'ajedrez-mate': 'corona', 'ajedrez-enroque': 'escudo', 'ajedrez-coronar': 'flecha-arriba',
  'ajedrez-caballo': 'estrella', 'ajedrez-paso': 'rayo', 'ajedrez-lecciones': 'cerebro', 'ajedrez-retos': 'buscar', 'ajedrez-repasar': 'ojo',
  // dibujar
  'dibuja-primera': 'editar', 'dibuja-aciertos': 'cerebro', 'dibuja-claros': 'ojo', 'dibuja-todos': 'rayo', 'dibuja-marco': 'trofeo', 'dibuja-racha': 'fuego',
  'dibuja-secreto': 'candado', 'dibuja-ingles': 'online', 'dibuja-clase': 'mochila', 'dibuja-duo': 'amigos', 'dibuja-tipos': 'cuadrado', 'dibuja-vuelta': 'recargar',
};

const POR_CATEGORIA = {
  aciertos: 'cerebro', habilidad: 'rayo', campana: 'aventura', modos: 'jugar', online: 'online',
  coleccion: 'mochila', constancia: 'calendario', social: 'amigos', crucigramas: 'crucigrama', birds: 'estrella', calculo: 'cerebro', clasicos: 'juegos', ajedrez: 'corona', dibuja: 'editar',
};

/** Nombre del icono del arte para un logro. */
export const iconoLogro = (id, categoria) => POR_LOGRO[id] ?? POR_CATEGORIA[categoria] ?? 'logros';

/** Nombre del icono del arte para una categoría de logros. */
export const iconoCategoria = (id) => POR_CATEGORIA[id] ?? 'logros';

/** Nivel de `badgeEl` a partir del `tierName` del servidor: bronce | plata | oro | null (logro de un solo nivel). */
export const nivelLogro = (tierName) => (tierName === 'bronce' || tierName === 'plata' || tierName === 'oro' ? tierName : null);

/** `render.achievement` para `showRewards`: la insignia con el icono propio del logro. */
export const insigniaLogro = (a) => badgeEl(iconoLogro(a.id, a.category), nivelLogro(a.tierName), { size: 132, animated: true });
