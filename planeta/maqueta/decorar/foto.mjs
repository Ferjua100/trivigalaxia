import { createRequire } from 'node:module'; const { chromium } = createRequire('/home/user/trivigalaxia/')('playwright');
const b=await chromium.launch(), p=await b.newPage({viewport:{width:852,height:900},deviceScaleFactor:2}); p.on('console',(m)=>console.log(m.text())); p.on('pageerror',(e)=>console.log('ERROR',e.message));
await p.goto('http://127.0.0.1:5977/maqueta/decorar/ejemplo.html'); await p.waitForFunction(()=>document.title==='listo',null,{timeout:40000}); await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(600);
await p.locator('main').screenshot({path:'/tmp/claude-0/s/056496056383/scratchpad/planeta/capturas/ejemplo-decorar.png'}); await b.close();
