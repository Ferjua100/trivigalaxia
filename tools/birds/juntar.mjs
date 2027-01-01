#!/usr/bin/env node
// Junta Multiplica Birds en tres archivos ya comprimidos: public/birds/{phaser.js, birds.js, birds.css} y sus .br (docs/BIRDS.md §2 y §5).
//
//   npm run birds:juntar                      los hace, y al lado hecho.json con las huellas de todo lo que ha entrado y salido
//   npm run birds:juntar -- --comprobar       no escribe: sale con error si lo que hay no es lo que saldría
//
// Necesita esbuild, que solo es de desarrollo (npm install). Si está en otro sitio: ESBUILD=/ruta/al/binario.
import { join } from 'node:path';
import { CONTRATO, FIJO, TOPES } from '../../shared/birds/contrato.js';
import { taller } from '../juntar-juego.mjs';

const { RAIZ, junta, lee, escribe } = taller('birds');
escribe({
  contrato: CONTRATO, fijo: join(RAIZ, 'public', FIJO), topes: { 'phaser.js': TOPES.motorBrKB, 'birds.js': TOPES.programaBrKB, 'birds.css': TOPES.estilosBrKB },
  archivos: {
    // Phaser va aparte y sin tocar: es la mitad del peso y no cambia aunque cambie el juego
    'phaser.js': lee('public/birds/phaser.js'),
    // --keep-names: el juego busca sus sistemas por el nombre de la clase (systems/SystemManager.js); encogidos, no los encontraría
    'birds.js': junta('birds/casa/entrada.js', ['--format=iife', '--keep-names']),
    'birds.css': junta('birds/casa/birds.css', ['--external:/fonts/*', '--external:/birds/*']),
  },
});
