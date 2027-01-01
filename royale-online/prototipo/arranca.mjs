import { banco } from './banco.mjs';
const espejo = process.env.ORACULO ? (await import('./oraculo/espejo.mjs')).espejo : null;
const B = await banco({ port: Number(process.argv[2] || 9000), espejo, limite: !!process.env.LIMITE });
if (process.env.BASE) {
  const Db = (await import('/home/user/trivigalaxia/node_modules/better-sqlite3/lib/index.js')).default, db = new Db(process.env.BASE), { creaGuarda } = await import('./guarda.js'), fs = await import('node:fs');
  const G = creaGuarda({ almacen: B.A, db }); try { for (const [k, v] of JSON.parse(fs.readFileSync(`${process.env.BASE}.pases`))) B.pases.set(k, v); } catch { /* nada */ }
  process.on('SIGINT', async () => { const a = performance.now(); G.cierra(); fs.writeFileSync(`${process.env.BASE}.pases`, JSON.stringify([...B.pases])); db.close(); console.log('guardado', Math.round(performance.now() - a), 'ms'); process.exit(0); });
}
const arbitro = process.env.ARBITRO ? await (await import('./arbitro.js')).creaArbitro({ almacen: B.A, juego: '/home/user/ferjua100/multiplication-royale', tope: 60, mazo: (uid, p) => !(p.deck || []).includes('globo_bombastico') || process.env.MAZO === '0', copias: process.env.COPIAS !== '0', alAcabar: (f) => console.log('FIN', JSON.stringify({ sala: f.ruta, modo: f.meta.mode ?? 'duo', lg: f.meta.lg, ev: f.meta.ev, war: f.meta.war, draft: f.meta.draft, w: f.w, r: f.r, t: f.t, h: f.h, raras: f.raras })) }) : null;
const di = () => console.log(JSON.stringify({ ...B.A.stats, reglasMs: Math.round(B.A.stats.reglasMs), oyentes: B.A.oyentes(), arbitro: arbitro?.stats, rss: Math.round(process.memoryUsage().rss / 1e6), espejo: espejo?.cuenta }));
process.on('SIGUSR2', di); process.on('SIGTERM', async () => { await espejo?.fin(); di(); process.exit(0); });
console.log('listo', B.port);
