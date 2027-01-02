#!/usr/bin/env node
// Junta Operation Royale en tres archivos ya comprimidos: public/royale/{royale.js, royale.css, contenido.json} y sus .br (docs/ROYALE.md §2 y §5).
//
//   npm run royale:juntar                      los hace, y al lado hecho.json con las huellas de todo lo que ha entrado y salido
//   npm run royale:juntar -- --comprobar       no escribe: sale con error si lo que hay no es lo que saldría
//
// Necesita esbuild, que solo es de desarrollo (npm install). Si está en otro sitio: ESBUILD=/ruta/al/binario.
import { readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { CONTRATO, FIJO, TOPES } from '../../shared/royale/contrato.js';
import { COPAS_PARA_LA_LIGA } from '../../shared/royale/linea.js';
import { taller } from '../juntar-juego.mjs';
import { aMonedas } from './monedas.mjs';

const { RAIZ, junta, lee, escribe, fin } = taller('royale');
lee('tools/royale/monedas.mjs'); lee('shared/royale/linea.js');
// El contenido de origen, con sus precios y sus premios en monedas de MultiGalaxia (docs/ROYALE.md §6)
const contenido = aMonedas(Object.fromEntries(readdirSync(join(RAIZ, 'royale/content'), { recursive: true }).filter((f) => f.endsWith('.json')).map((f) => f.split(sep).join('/')).sort().map((f) => [f, JSON.parse(lee(`royale/content/${f}`))])));
// Las batallas en línea van con un servidor de verdad en medio: las órdenes tardan algo más que en origen, y siempre lo mismo (docs/ROYALE-EN-LINEA.md §8)
Object.assign(contenido['online_config.json'].lockstep, { inputDelayTicks: 12, adaptive: 0 });
// A quien no encuentra rival se le ofrece jugar contra la máquina a los 30 s, no al minuto
contenido['online_config.json'].matchmaking.aiOfferAfterSec = 30;
// La Liga en línea se abre con bastantes menos copas que en origen (5.000)
contenido['competitive_online.json'].unlock.onlineTrophies = COPAS_PARA_LA_LIGA;
// La hora y los dados del juego son los de casa, en el ordenador y en el servidor (royale/casa/hora-y-azar.js)
const HORA = ['--define:Date=__Fecha', '--define:Math.random=__azar', '--inject:royale/casa/hora-y-azar.js', '--log-override:duplicate-object-key=silent'];
const archivos = {
  // El almacén del navegador es otro: el de casa, que manda la partida a la cuenta (royale/casa/almacen.js)
  'royale.js': junta('royale/casa/entrada.js', ['--format=iife', '--define:localStorage=__almacen', '--define:globalThis.localStorage=__almacen', '--inject:royale/casa/almacen.js', ...HORA]),
  'royale.css': junta('royale/casa/royale.css', ['--external:/fonts/*', '--external:/royale/*', '--log-override:css-syntax-error=silent']),
  'contenido.json': Buffer.from(JSON.stringify(contenido)),
};
// Si el juego empezase a guardar algo por su cuenta en el ordenador, se vería aquí
if (/\b(window\.localStorage|sessionStorage|indexedDB)\b/.test(archivos['royale.js'].toString())) fin('El programa guarda algo en el ordenador sin pasar por royale/casa/almacen.js.');

// Y las órdenes del juego para el servidor, que es quien paga, cobra y sortea (royale/casa/servidor.js). Sin relojes: cada orden acaba donde empieza.
const motor = junta('royale/casa/servidor.js', ['--format=esm', '--platform=neutral', '--define:setTimeout=__nunca', '--define:setInterval=__nunca', '--inject:royale/casa/nunca.js', ...HORA]);
if (/\b(document|window)\.(createElement|addEventListener)/.test(motor.toString())) fin('El motor del servidor lleva algo de pantalla.');

// Y las batallas en línea, que el servidor juega a la vez que los niños (royale/casa/batallas.js). Aparte y en CommonJS: así se puede soltar de la memoria cuando nadie juega.
const batallas = junta('royale/casa/batallas.js', ['--format=cjs', '--platform=neutral', '--define:setTimeout=__nunca', '--define:setInterval=__nunca', '--inject:royale/casa/nunca.js', ...HORA]);
if (/\b(document|window)\.(createElement|addEventListener)/.test(batallas.toString())) fin('El motor de las batallas lleva algo de pantalla.');

escribe({ archivos, otros: { 'server/royale/motor.js': motor, 'server/royale/batallas.cjs': batallas }, contrato: CONTRATO, fijo: join(RAIZ, 'public', FIJO), topes: { 'royale.js': TOPES.programaBrKB, 'royale.css': TOPES.estilosBrKB, 'contenido.json': TOPES.contenidoBrKB } });
