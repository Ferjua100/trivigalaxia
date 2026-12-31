// Genera los iconos definitivos de la app a partir de appIconEl() (public/js/art/logo.js):
//   public/icons/icon-192.png, icon-512.png, icon-maskable-512.png, icon-maskable-192.png, apple-touch-icon.png, icon.svg (favicon)
//   y logo.svg (logotipo estático para la pantalla de arranque de index.html, a partir de logoEl()).
// Uso: node tools/gen-art-icons.mjs [puerto=4201]   (necesita tools/dev-static.mjs sirviendo en ese puerto)
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { GAME_NAME } from '../shared/constants.js';

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs')); }
const port = Number(process.argv[2] ?? 4201);
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 600, height: 600 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`http://localhost:${port}/dev/art.html?only=none`);
const shot = async (file, size, maskable) => {
  await page.evaluate(async ({ size, maskable }) => {
    const { appIconEl } = await import('/js/art/logo.js');
    document.body.replaceChildren(appIconEl({ size, maskable }));
    const s = document.body.firstChild; s.style.display = 'block'; s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0'; s.style.maxWidth = 'none';
  }, { size, maskable });
  await page.screenshot({ path: path.join(out, file), clip: { x: 0, y: 0, width: size, height: size }, omitBackground: true });
};
await shot('icon-192.png', 192, false);
await shot('icon-512.png', 512, false);
await shot('icon-maskable-512.png', 512, true);
await shot('icon-maskable-192.png', 192, true);
await shot('apple-touch-icon.png', 180, true);   // iOS no admite transparencia: versión a sangre
const svg = await page.evaluate(async (name) => {
  const { appIconEl } = await import('/js/art/logo.js');
  const s = appIconEl({ size: null, title: name });
  s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.removeAttribute('class'); s.removeAttribute('focusable');
  return new XMLSerializer().serializeToString(s);
}, GAME_NAME);
await writeFile(path.join(out, 'icon.svg'), svg + '\n');
const logo = await page.evaluate(async () => {
  const { logoEl } = await import('/js/art/logo.js');
  const s = logoEl({ size: null, variant: 'horizontal' });
  s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.removeAttribute('class'); s.removeAttribute('focusable');
  for (const n of s.querySelectorAll('[class]')) n.removeAttribute('class');
  return new XMLSerializer().serializeToString(s);
});
await writeFile(path.join(out, 'logo.svg'), logo + '\n');
await browser.close();
console.log('Iconos generados en', out);
