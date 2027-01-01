#!/usr/bin/env node
// Junta Multiplication Royale en tres archivos ya comprimidos: public/royale/{royale.js, royale.css, contenido.json} y sus .br (docs/ROYALE.md §2 y §5).
//
//   npm run royale:juntar                      los hace, y al lado hecho.json con las huellas de todo lo que ha entrado y salido
//   npm run royale:juntar -- --comprobar       no escribe: sale con error si lo que hay no es lo que saldría
//
// Necesita esbuild, que solo es de desarrollo (npm install). Si está en otro sitio: ESBUILD=/ruta/al/binario.
import { readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { CONTRATO, FIJO, TOPES } from '../../shared/royale/contrato.js';
import { taller } from '../juntar-juego.mjs';

const { RAIZ, junta, lee, escribe, fin } = taller('royale');
const contenido = Object.fromEntries(readdirSync(join(RAIZ, 'royale/content'), { recursive: true }).filter((f) => f.endsWith('.json')).map((f) => f.split(sep).join('/')).sort().map((f) => [f, JSON.parse(lee(`royale/content/${f}`))]));
const archivos = {
  // El almacén del navegador es otro: el de casa, que manda la partida a la cuenta (royale/casa/almacen.js)
  'royale.js': junta('royale/casa/entrada.js', ['--format=iife', '--define:localStorage=__almacen', '--define:globalThis.localStorage=__almacen', '--inject:royale/casa/almacen.js', '--log-override:duplicate-object-key=silent']),
  'royale.css': junta('royale/casa/royale.css', ['--external:/fonts/*', '--external:/royale/*', '--log-override:css-syntax-error=silent']),
  'contenido.json': Buffer.from(JSON.stringify(contenido)),
};
// Si el juego empezase a guardar algo por su cuenta en el ordenador, se vería aquí
if (/\b(window\.localStorage|sessionStorage|indexedDB)\b/.test(archivos['royale.js'].toString())) fin('El programa guarda algo en el ordenador sin pasar por royale/casa/almacen.js.');

escribe({ archivos, contrato: CONTRATO, fijo: join(RAIZ, 'public', FIJO), topes: { 'royale.js': TOPES.programaBrKB, 'royale.css': TOPES.estilosBrKB, 'contenido.json': TOPES.contenidoBrKB } });
