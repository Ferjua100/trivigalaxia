import {readFileSync} from 'node:fs'; import {creaReglas} from './reglas.js';
const a=performance.now(); const m0=process.memoryUsage().heapUsed; const r=creaReglas(readFileSync('/home/user/ferjua100/multiplication-royale/database.rules.json','utf8')); console.log(r.expresiones,(performance.now()-a).toFixed(0)+'ms',((process.memoryUsage().heapUsed-m0)/1e6).toFixed(1)+'MB');
