import {spawn} from 'node:child_process';import fs from 'node:fs';
export const S=process.argv[2],w=ms=>new Promise(r=>setTimeout(r,ms));
const hasta=async(f,t=+(process.env.ESPERA??15000))=>{const a=Date.now();while(Date.now()-a<t){try{const r=await f();if(r)return r}catch{}await w(100)}throw Error('sin respuesta: '+f)};
export async function abrir(puerto,ancho,alto,tactil,fn){
const c=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port='+puerto,'--user-data-dir='+S+'/p'+puerto,'--no-first-run','--enable-unsafe-webgpu','about:blank'],{stdio:'ignore'});
try{const t=await hasta(async()=>(await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find(x=>x.type==='page'));
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let n=0;const p=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)p.get(m.id)(m.result??m.error);else if(m.method==='Runtime.exceptionThrown')console.log('EXC',m.params.exceptionDetails.exception?.description);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))console.log(m.params.type,m.params.args.map(a=>a.value).join(' ').slice(0,900))};
const s=(method,params={})=>new Promise(r=>{p.set(++n,r);ws.send(JSON.stringify({id:n,method,params}))});
const ev=async x=>{const r=await s('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)console.log('EV',r.exceptionDetails.exception?.description);return r.result?.value};
await s('Runtime.enable');await s('Page.enable');await s('Emulation.setDeviceMetricsOverride',{width:ancho,height:alto,deviceScaleFactor:tactil?2:1,mobile:tactil});
if(tactil)await s('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
await s('Page.addScriptToEvaluateOnNewDocument',{source:(process.env.ENTRADA?'window.conIntro=1;':'')+fs.readFileSync(new URL('mudo.js',import.meta.url),'utf8')});await s('Page.navigate',{url:(process.env.URLJ??'http://localhost:5287/')});await hasta(()=>ev('!!window.juego?.combate'));await w(500);
const foto=async(f,clip)=>fs.writeFileSync(S+'/'+f,Buffer.from((await s('Page.captureScreenshot',{format:'png',...(clip?{clip}:{})})).data,'base64'));
await fn({s,ev,foto});s('Browser.close');await w(300)}finally{c.kill()}}
