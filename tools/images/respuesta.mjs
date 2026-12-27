#!/usr/bin/env node
// Lo que pasa de verdad en un dibujo de Planeta Probeta, calculado por families/_fisica.mjs. No necesita paquetes.
//   node tools/images/respuesta.mjs tanque:corcho+piedra engranes:16-10-12:h     la respuesta de esas referencias
//   node tools/images/respuesta.mjs --preguntas content/image-questions/laboratorio.json      cada pregunta con su dibujo, lo que da por buena y lo que pasa
import { readFileSync } from 'node:fs';
import { FISICA, respuesta } from './families/_fisica.mjs';

const args = process.argv.slice(2), conFisica = (r) => Object.hasOwn(FISICA, String(r).split(':')[0]);
if (!args.length) { console.log(`Uso: node tools/images/respuesta.mjs familia:parámetros… | --preguntas archivo.json…\nFamilias con respuesta: ${Object.keys(FISICA).join(', ')}`); process.exit(1); }
let mal = 0;
const di = (r) => { try { return conFisica(r) ? respuesta(r) : (mal++, `ERROR ${r}: esa familia no tiene respuesta calculada`); } catch (e) { mal++; return `ERROR ${e.message}`; } };
if (args[0] === '--preguntas') {
  for (const q of args.slice(1).flatMap((f) => { const j = JSON.parse(readFileSync(f, 'utf8')); return j.questions ?? j; })) {
    const refs = [...new Set([q.img, ...(q.oi ?? [])].filter((r) => r && conFisica(r)))]; if (!refs.length) continue;
    console.log(`\n${q.id}  ${q.q}\n   da por buena: ${q.oi ? `${q.oi[q.a]} (${q.o?.[q.a] ?? ''})` : Array.isArray(q.o) ? q.o[q.a] : q.a ? 'Verdadero' : 'Falso'}`);
    for (const r of refs) console.log(`   ${r} → ${di(r)}`);
  }
} else for (const r of args) console.log(`${r}\n   ${di(r)}`);
process.exitCode = mal ? 1 : 0;
