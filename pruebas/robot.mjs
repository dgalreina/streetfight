// node pruebas/robot.mjs CARPETA PUERTO 'nombre:grados:lejos[:alto:centro:antes]' [opciones de la dirección, "&ligera"]
// `antes`, lo que se le hace: entero, placas, trozos, agachado, paso, o piezas sueltas con + (placa_pecho+brazo_d). Con MIDE=1, triángulos, programas y tiempos.
import {spawn} from 'node:child_process';import fs from 'node:fs';
const [,,S,PU,QUE,MAS='']=process.argv,w=ms=>new Promise(r=>setTimeout(r,ms)),[AN,AL]=(process.env.TALLA??'900x1100').split('x').map(Number);
const hasta=async(f,t=60000)=>{const a=Date.now();while(Date.now()-a<t){try{const r=await f();if(r)return r}catch{}await w(100)}throw Error('sin respuesta')};
const c=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port='+PU,'--user-data-dir='+S+'/p'+PU,'--no-first-run','--enable-unsafe-webgpu','about:blank'],{stdio:'ignore'});
try{const t=await hasta(async()=>(await (await fetch(`http://127.0.0.1:${PU}/json`)).json()).find(x=>x.type==='page'));
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let n=0;const p=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)p.get(m.id)(m.result??m.error);else if(m.method==='Runtime.exceptionThrown')console.log('EXC',m.params.exceptionDetails.exception?.description?.slice(0,600));else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))console.log(m.params.type,m.params.args.map(a=>a.value).join(' ').slice(0,400))};
const s=(method,params={})=>new Promise(r=>{p.set(++n,r);ws.send(JSON.stringify({id:n,method,params}))});
const ev=async x=>{const r=await s('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)console.log('EV',r.exceptionDetails.exception?.description?.slice(0,500));return r.result?.value};
await s('Runtime.enable');await s('Page.enable');await s('Emulation.setDeviceMetricsOverride',{width:AN,height:AL,deviceScaleFactor:1,mobile:false});
await s('Page.navigate',{url:(process.env.URLJ??'http://localhost:5287')+'/taller.html?robot'+MAS});await hasta(()=>ev('!!window.taller'));
await ev("taller.aMano();document.querySelector('#menu').style.display='none';Math.random=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(77)");
for(const q of QUE.split(',').filter(Boolean)){const [nom,gr,le,al='0.93',ce='0.93',an='entero',seg='2.2']=q.split(':');
await ev(`(()=>{const T=taller;for(const R of T.robots){R.recomponer();const a='${an}';if(a==='agachado')T.encoger(R,.3);else if(a==='paso')T.encoger(R,.06,.22);else if(a!=='entero')for(const p of a==='placas'||a==='trozos'?[...R.modelo.reposo.keys()].filter(n=>n.startsWith('placa')||(a==='trozos'&&/^(cabeza|brazo|antebrazo|muslo|pierna)/.test(n))):a.split('+'))T.golpear(R,p);for(let i=0;i<${seg}*60;i++)R.caer(1/60)}
const g=${gr}*Math.PI/180,L=${le};T.camara.fov=2*Math.atan(.997/L*(${process.env.ZOOM??1}))*180/Math.PI;T.camara.updateProjectionMatrix();T.camara.position.set(-Math.sin(g)*L,${al},Math.cos(g)*L);T.camara.lookAt(0,${ce},0);const k=new T.THREE.Vector3(-2.2,5,4).applyAxisAngle(new T.THREE.Vector3(0,1,0),-g);T.sol.position.copy(k)})()`);
for(let i=0;i<5;i++){await ev('new Promise(r=>requestAnimationFrame(()=>{taller.pintar();r()}))');await w(60)}
fs.writeFileSync(`${S}/${nom}.png`,Buffer.from((await s('Page.captureScreenshot',{format:'png'})).data,'base64'))}
if(process.env.MIDE)console.log(await ev(`(async()=>{const T=taller,R=T.renderer,g=T.modelo.geometria;T.pintar();const i=R.info,q=R.backend.device.queue;const m=async()=>{const a=[];for(let k=0;k<9;k++){const s=performance.now();for(let i=0;i<20;i++)T.pintar();await q.onSubmittedWorkDone();a.push((performance.now()-s)/20)}return +a.sort((x,y)=>x-y)[4].toFixed(2)};await m();const con=await m();T.robots.forEach(r=>r.visible=false);const sin=await m();T.robots.forEach(r=>r.visible=true);T.pintar();
return JSON.stringify({robots:T.robots.length,triangulos:g.index.count/3,puntos:g.attributes.position.count,huesos:T.modelo.nombres.length,dibujos:i.render.drawCalls,tris:i.render.triangles,programas:R._pipelines?.programs?{v:R._pipelines.programs.vertex.size,f:R._pipelines.programs.fragment.size}:null,memoria:i.memory,con,sin})})()`));
s('Browser.close');await w(300)}finally{c.kill()}
