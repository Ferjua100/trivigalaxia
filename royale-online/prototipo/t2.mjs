import { AJUSTES } from './sdk.js'; import * as S from './sdk.js'; AJUSTES.ritmoMs=8;
import { createFirebaseClient } from '/home/user/ferjua100/multiplication-royale/src/net/firebaseClient.js'; import {emulatorConfig} from '/home/user/ferjua100/multiplication-royale/src/net/onlineConfig.js';
const fb=createFirebaseClient({config:emulatorConfig({host:'127.0.0.1',dbPort:9000,authPort:9099}),sdk:S,persistence:'memory'}); await fb.connect(); console.log(fb.uid, fb.serverOffset);
S.onValue(fb.ref('presence/AAAAAA'),(s)=>console.log('val',s.val()),(e)=>console.log('no',e.code));
await S.set(fb.ref('classes/AAAAAA/meta'),{owner:fb.uid,createdAt:S.serverTimestamp()}).then(()=>console.log('ok'),e=>console.log(e.code));
S.onValue(fb.ref('classes/AAAAAA/meta'),(s)=>console.log('val',s.val()),(e)=>console.log('no',e.code));
await S.set(fb.ref('classes/AAAAAA/otra'),1).catch(e=>console.log(e.code));
const r=await S.runTransaction(fb.ref('classes/AAAAAA/meta'),(c)=>c?{...c,label:'x'}:undefined); console.log(r.committed,r.snapshot.val());
await new Promise(r=>setTimeout(r,200)); await fb.close(); console.log('fin');
