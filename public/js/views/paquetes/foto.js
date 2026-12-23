// TriviGalaxia — preparar y subir una foto del profe para una pregunta (docs/IMAGENES.md §4 y §5).
//
//   const foto = await readPhoto(file)            abre el archivo (lanza PhotoError con un mensaje para enseñar)
//   const blob = await preparePhoto(foto, turns)  reducida a 1000 px, girada `turns` cuartos de vuelta y convertida para que quepa
//   const image = await uploadPhoto(ctx, blob, signal)   → { ref: 'foto:…', src, w, h }
//   foto.close()                                  suelta la memoria del archivo
//
// Todo pasa en el navegador: del móvil solo sale la imagen reducida, sin la ubicación ni los demás datos que lleva una foto.

export const PHOTO_SIDE = 1000;                    // lado mayor de lo que se envía
export const PHOTO_BYTES = 150_000;                // máximo que admite el servidor
const PHOTO_MIN = 32;                              // lado menor
const FILE_BYTES = 40 * 1024 * 1024;               // más que cualquier foto de móvil
/** Se prueban en orden hasta que quepa: primero se baja la calidad y solo después el tamaño. */
const STEPS = [[1, 0.86], [1, 0.76], [1, 0.66], [1, 0.55], [0.8, 0.62], [0.64, 0.6], [0.5, 0.55], [0.4, 0.45]];

/** Error con un mensaje listo para enseñar al profe. */
export class PhotoError extends Error {}

/** ¿Es un archivo de imagen? (los HEIC de algunos móviles llegan sin tipo) */
export const isImageFile = (file) => !!file && (/^image\//.test(file.type) || /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf])$/i.test(file.name ?? ''));

/** Primera imagen de un arrastre o del portapapeles, o null. */
export const imageFrom = (data) => [...(data?.files ?? [])].find(isImageFile) ?? null;

/** Abre la foto. El navegador ya la endereza según la posición en que se hizo (EXIF). */
export async function readPhoto(file) {
  if (!isImageFile(file)) throw new PhotoError('Eso no es una imagen. Elige una foto o un dibujo.');
  if (file.size > FILE_BYTES) throw new PhotoError('Esa foto pesa muchísimo (más de 40 MB). Prueba con otra.');
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    if (/hei[cf]/i.test(`${file.type} ${file.name}`)) throw new PhotoError('Este navegador no puede abrir fotos HEIC (las del iPhone). Súbela desde el propio móvil, o guárdala antes como JPG.');
    throw new PhotoError('No hemos podido abrir esa imagen. Puede que esté dañada: prueba con otra.');
  }
  return { img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

const encode = (canvas, type, quality) => new Promise((resolve) => { canvas.toBlob(resolve, type, quality); });

function draw({ img, w, h }, side, turns) {
  const scale = Math.min(1, side / Math.max(w, h));
  const dw = Math.round(w * scale), dh = Math.round(h * scale);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = turns % 2 ? [dh, dw] : [dw, dh];
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';                            // un PNG con fondo transparente se queda sobre blanco, como la tarjeta
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingQuality = 'high';
  g.translate(canvas.width / 2, canvas.height / 2);
  g.rotate((turns * Math.PI) / 2);
  g.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  return canvas;
}

export async function preparePhoto(photo, turns = 0) {
  if (!photo.w || !photo.h) throw new PhotoError('No hemos podido abrir esa imagen. Prueba con otra.');
  if (Math.min(photo.w, photo.h) < PHOTO_MIN) throw new PhotoError('Esa imagen es demasiado pequeña y no se vería bien. Prueba con otra más grande.');
  let canvas = null, side = 0;
  for (const [size, quality] of STEPS) {
    const wanted = Math.round(PHOTO_SIDE * size);
    if (wanted !== side) { side = wanted; canvas = draw(photo, side, turns); }
    if (Math.min(canvas.width, canvas.height) < PHOTO_MIN) throw new PhotoError('Esa imagen es demasiado alargada. Recórtala un poco y prueba otra vez.');
    let blob = await encode(canvas, 'image/webp', quality);
    if (blob?.type !== 'image/webp') blob = await encode(canvas, 'image/jpeg', quality);     // Safari no escribe WebP
    if (blob && blob.size <= PHOTO_BYTES) return blob;
  }
  throw new PhotoError('No conseguimos que esa foto quepa. Prueba con otra o recórtala un poco.');
}

/** La sube. Los errores del servidor (sin sitio, demasiadas seguidas…) llegan con su mensaje. */
export async function uploadPhoto(ctx, blob, signal) {
  const { image } = await ctx.api.post('/custom-images', blob, { headers: { 'Content-Type': blob.type }, timeout: 45_000, signal, silent429: true });
  return image;
}
