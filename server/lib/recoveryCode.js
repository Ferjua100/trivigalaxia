// Códigos de recuperación legibles para niños: PALABRA-PALABRA-1234 (p. ej. LUNA-COMETA-4821).
// Palabras espaciales y simpáticas, sin tildes ni ñ para que se puedan apuntar y teclear sin dudas.
import { randomInt } from 'node:crypto';

export const RECOVERY_WORDS = [
  'LUNA', 'COMETA', 'ESTRELLA', 'PLANETA', 'COHETE', 'GALAXIA', 'ORBITA', 'SATELITE', 'NEBULOSA', 'METEORO',
  'ASTRO', 'SOL', 'MARTE', 'VENUS', 'JUPITER', 'SATURNO', 'NEPTUNO', 'URANO', 'PLUTON', 'TIERRA',
  'ROBOT', 'NAVE', 'CASCO', 'RADAR', 'LASER', 'TURBO', 'MOTOR', 'ANTENA', 'CAPSULA', 'MISION',
  'DRAGON', 'TIGRE', 'PANDA', 'KOALA', 'DELFIN', 'BALLENA', 'TORTUGA', 'BUHO', 'ZORRO', 'LEON',
  'GATO', 'PERRO', 'CONEJO', 'PINGUINO', 'FOCA', 'NUTRIA', 'JIRAFA', 'CEBRA', 'LOBO', 'OSO',
  'MAGO', 'PIRATA', 'NINJA', 'HEROE', 'CAPITAN', 'PILOTO', 'GENIO', 'DUENDE', 'HADA', 'GIGANTE',
  'TRUENO', 'RAYO', 'NUBE', 'VIENTO', 'LLUVIA', 'NIEVE', 'ARCOIRIS', 'AURORA', 'BRISA', 'VOLCAN',
  'RIO', 'MAR', 'ISLA', 'BOSQUE', 'SELVA', 'MONTE', 'PLAYA', 'LAGO', 'CUEVA', 'OASIS',
  'MELON', 'SANDIA', 'FRESA', 'LIMON', 'MANGO', 'KIWI', 'CEREZA', 'PERA', 'COCO', 'UVA',
  'GALLETA', 'HELADO', 'TURRON', 'CHURRO', 'PIZZA', 'QUESO', 'TARTA', 'FLAN', 'MIEL', 'CACAO',
  'TAMBOR', 'GUITARRA', 'PIANO', 'FLAUTA', 'VIOLIN', 'BALON', 'COMETIN', 'PATIN', 'TROMPO', 'YOYO',
  'RUBI', 'PERLA', 'ZAFIRO', 'TOPACIO', 'JADE', 'CRISTAL', 'TESORO', 'CORONA', 'ESCUDO', 'MEDALLA',
  'VERDE', 'AZUL', 'ROJO', 'DORADO', 'LILA', 'TURQUESA', 'NARANJA', 'BLANCO', 'ROSA', 'VIOLETA',
  'FELIZ', 'VELOZ', 'FUERTE', 'SABIO', 'VALIENTE', 'ALEGRE', 'GENIAL', 'BRILLANTE', 'MAGICO', 'CURIOSO',
];

/** Genera un código nuevo con el formato PALABRA-PALABRA-1234 (dos palabras distintas). */
export function generateRecoveryCode() {
  const first = RECOVERY_WORDS[randomInt(RECOVERY_WORDS.length)];
  let second = first;
  while (second === first) second = RECOVERY_WORDS[randomInt(RECOVERY_WORDS.length)];
  const digits = String(randomInt(10_000)).padStart(4, '0');
  return `${first}-${second}-${digits}`;
}

/**
 * Forma canónica para comparar/hashear: mayúsculas, sin tildes y solo letras y dígitos.
 * Así «luna cometa 4821», «Luna-Cometa-4821» y «LUNA-COMETA-4821» son el mismo código.
 */
export function normalizeRecoveryCode(input) {
  return String(input ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export const RECOVERY_CODE_REGEX = /^[A-Z]{2,12}-[A-Z]{2,12}-\d{4}$/;
