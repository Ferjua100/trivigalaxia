import { spawn } from 'node:child_process'; import * as S from './sdk.js';
const pon=()=>new Promise(ok=>{const p=spawn(process.execPath,['arranca.mjs','9291'],{stdio:['ignore','pipe','inherit']});p.stdout.on('data',d=>String(d).includes('listo')&&ok(p));});
let p=await pon(); const app=S.initializeApp({},'x'),auth=S.initializeAuth(app,{persistence:['memoria']}),db=S.getDatabase(app); S.connectDatabaseEmulator(db,'127.0.0.1',9291); await S.signInAnonymously(auth); console.log(db.uid);
S.onValue(S.ref(db,'.info/connected'),s=>console.log('con',s.val(),Date.now()%100000));
p.kill('SIGKILL'); await new Promise(r=>setTimeout(r,1500)); p=await pon(); console.log('listo otra vez'); for(let i=0;i<5;i++){await new Promise(r=>setTimeout(r,1500)); console.log(db.ws?.readyState,db.vuelta,db.listo,db.parada);} p.kill('SIGKILL'); process.exit();
