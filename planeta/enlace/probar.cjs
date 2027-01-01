const http=require('http'),fs=require('fs'),{createRequire}=require('module');const {chromium}=createRequire('/home/user/trivigalaxia/')('playwright');
const csp="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; worker-src blob:; connect-src data: blob:";
const s=http.createServer((q,r)=>{const f=q.url==='/index.html'?'index.html':'marco.html';r.writeHead(200,{'content-type':'text/html; charset=utf-8',...(f==='index.html'?{'content-security-policy':csp}:{})});r.end(fs.readFileSync(__dirname+'/'+f))}).listen(6365,async()=>{
const b=await chromium.launch();const e=[];
for(const [n,w,h] of [['portatil',1366,657],['movil',390,664]]){const p=await b.newPage({viewport:{width:w,height:h}});p.on('console',m=>m.type()==='error'&&e.push(n+' '+m.text().slice(0,200)));p.on('pageerror',x=>e.push(n+' '+String(x).slice(0,200)));
await p.goto('http://127.0.0.1:6365/');await p.waitForTimeout(9000);await p.screenshot({path:n+'.jpg',type:'jpeg',quality:80});
const f=p.frames()[1];const bs=await f.evaluate(()=>[...document.querySelectorAll('button')].filter(x=>x.offsetParent).map(x=>(x.innerText||x.ariaLabel||'').trim().replace(/\s+/g,' ').slice(0,28)));console.log(n,JSON.stringify(bs));
if(n==='portatil'){const c=f.getByRole('button',{name:'La luna',exact:true});if(await c.count()){await c.click({timeout:6000}).catch(x=>e.push('luna '+x.message.slice(0,120)));await p.waitForTimeout(6000);await p.screenshot({path:'luna.jpg',type:'jpeg',quality:80})}}await p.close()}
console.log('errores',e.length,e.slice(0,6));await b.close();s.close()});
