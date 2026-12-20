// Carga automática de módulos de una carpeta (servicios, rutas, módulos de tiempo real).
// Así cada área añade SUS archivos sin tocar los de los demás.
import { readdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

/** 'daily-rewards.js' | 'custom_packs.js' → 'dailyRewards' | 'customPacks' */
export function moduleKey(filename) {
  return filename.replace(/\.js$/, '').replace(/[-_]+([a-z0-9])/gi, (_, c) => c.toUpperCase());
}

/** Nombres de los .js de `dir` (sin subcarpetas), en orden alfabético, sin los que empiezan por '_' o '.'. */
export function listModuleFiles(dir, { exclude = [] } = {}) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js') && !/^[._]/.test(entry.name) && !exclude.includes(entry.name))
    .map((entry) => entry.name)
    .sort();
}

/**
 * Crea un cargador que anota los fallos en vez de tumbar el servidor (salvo en producción o en los
 * módulos marcados como obligatorios): durante el desarrollo, un módulo a medio escribir de un área
 * no debe impedir que arranquen las demás. Los fallos quedan en `errors` y SIEMPRE se escriben en
 * consola, aunque el log esté en silencio.
 * @param {{ strict: boolean }} opts
 */
export function createLoader({ strict }) {
  /** @type {Array<{ file: string, phase: string, error: Error }>} */
  const errors = [];

  function report(file, phase, error, required) {
    if (strict || required) throw error;
    errors.push({ file, phase, error });
    console.error(`[carga] ${file} (${phase}) ha fallado y se omite:`, error);
  }

  /**
   * Importa los módulos de `dir` y llama a `use(entry)` con cada uno: { file, key, module }.
   * @param {string} dir
   * @param {{ exclude?: string[], required?: string[], order?: string[] }} opts
   *        order: nombres de archivo que van primero, en ese orden; required: los que no pueden fallar
   * @param {(entry: { file: string, key: string, module: any }) => any} use
   */
  async function each(dir, { exclude = [], required = [], order = [] }, use) {
    const found = listModuleFiles(dir, { exclude });
    const files = [...order.filter((f) => found.includes(f)), ...found.filter((f) => !order.includes(f))];
    for (const file of required) if (!found.includes(file)) throw new Error(`Falta el módulo obligatorio ${join(dir, file)}`);
    for (const file of files) {
      let module;
      try {
        module = await import(pathToFileURL(join(dir, file)).href);
      } catch (error) {
        report(file, 'import', error, required.includes(file));
        continue;
      }
      try {
        await use({ file, key: moduleKey(file), module });
      } catch (error) {
        report(file, 'registro', error, required.includes(file));
      }
    }
  }

  return { each, errors, report };
}
