#!/usr/bin/env node
// Reduce los dibujos del juego de origen y deja al lado los dos temas de música. Se hace UNA vez: lo que ya está no se vuelve a hacer.
//
//   TORRES_ORIGEN=/ruta/al/juego node tools/torres/dibujos.mjs            hace los que falten en public/torres/{dibujos,musica}/v1
//
// Usa `convert` (ImageMagick, con WebP). Los originales se leen donde están; no se copian. Un archivo ya publicado no se cambia nunca:
// si hay que cambiar uno, se cambia la carpeta (v1 → v2) aquí, en cartas.mjs, en juntar.mjs y en PAQUETE (docs/TORRES.md §6).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAMPOS, CRIATURAS, TROPA_DE_TORRE, campo, cartel, torre, tropa } from './cartas.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), ORIGEN = process.env.TORRES_ORIGEN;
if (!ORIGEN || !existsSync(join(ORIGEN, 'assets/cards'))) { console.error('Falta TORRES_ORIGEN: la carpeta del juego de origen.'); process.exit(2); }

/** Tamaño y calidad de cada clase. Los campos se dejan tal cual: se ven a pantalla entera y ya pesan poco. */
const CLASES = { cartas: ['420x', 78], tropas: ['256x256', 82], torres: ['300x', 84] };
const json = (f) => JSON.parse(readFileSync(join(ORIGEN, 'content', f), 'utf8'));
const lista = [];
for (const c of json('cards.json').cards.filter((x) => CAMPOS.includes(x.unlockArena))) lista.push([c.art, cartel(c.id), 'cartas'], [c.sprite, tropa(c.id), 'tropas'], [c.spriteBack, tropa(c.id, true), 'tropas']);
for (const t of json('tokens.json').tokens.filter((x) => CRIATURAS.includes(x.id))) lista.push([t.sprite, tropa(t.id), 'tropas'], [t.spriteBack, tropa(t.id, true), 'tropas']);
const arquera = json('tower_troops.json').troops.find((t) => t.id === TROPA_DE_TORRE);
lista.push([arquera.artFront, tropa(arquera.id), 'tropas'], [arquera.artBack, tropa(arquera.id, true), 'tropas']);
for (const a of json('arenas.json').arenas.filter((x) => CAMPOS.includes(x.id))) {
  lista.push([a.field, campo(a.id), 'campos']);
  for (const central of [true, false]) lista.push([`assets/towers/${a.towerSkin}_${central ? 'king' : 'princess'}.webp`, torre(a.towerSkin, central), 'torres']);
}

let hechos = 0, estaban = 0; const kb = {};
for (const [de, a, clase] of lista) {
  if (!de) continue;
  const destino = join(RAIZ, 'public', a);
  if (existsSync(destino)) estaban++;
  else {
    mkdirSync(dirname(destino), { recursive: true });
    const [tam, calidad] = CLASES[clase] ?? [];
    if (!tam) copyFileSync(join(ORIGEN, de), destino);
    else execFileSync('convert', [join(ORIGEN, de), '-resize', `${tam}>`, '-strip', '-define', 'webp:method=6', '-define', 'webp:alpha-quality=90', '-quality', String(calidad), destino]);
    hechos++;
  }
  kb[clase] = (kb[clase] ?? 0) + statSync(destino).size / 1024;
}
for (const f of ['batalla_epica.ogg', 'batalla_final.ogg']) {
  const destino = join(RAIZ, 'public/torres/musica/v1', f);
  if (!existsSync(destino)) { mkdirSync(dirname(destino), { recursive: true }); copyFileSync(join(ORIGEN, 'assets/music', f), destino); hechos++; } else estaban++;
}
console.log(`${hechos} hechos, ${estaban} ya estaban · ${Object.entries(kb).map(([k, v]) => `${k} ${v.toFixed(0)} KB`).join(' · ')}`);
