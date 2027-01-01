// Los movimientos del soldado robot, en el taller. Con el reloj en la mano: cada fotograma lleva escrito su momento.
// node pruebas/robot_anim.mjs CARPETA PUERTO 'gesto:grados:lejos[:alto:centro:cada:desde:hasta]' [&noche]   → tira de fotogramas (an_GESTO_GRADOS.jpg); `cada`, fotogramas de 1/60 entre foto y foto
// Grados: 0, de frente; 90, desde su derecha. Con MIDE=1: lo más hondo que se mete algo en el suelo, lo que patina el pie apoyado y lo que le falta a cada mano para llegar.
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';
const [,,S,PU,QUE,MAS='']=process.argv,w=ms=>new Promise(r=>setTimeout(r,ms)),[AN,AL]=[420,440];
const hasta=async(f,t=60000)=>{const a=Date.now();while(Date.now()-a<t){try{const r=await f();if(r)return r}catch{}await w(100)}throw Error('sin respuesta')};
const c=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port='+PU,'--user-data-dir='+S+'/p'+PU,'--no-first-run','--enable-unsafe-webgpu','about:blank'],{stdio:'ignore'});
try{const t=await hasta(async()=>(await (await fetch(`http://127.0.0.1:${PU}/json`)).json()).find(x=>x.type==='page'));
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let n=0;const p=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)p.get(m.id)(m.result??m.error);else if(m.method==='Runtime.exceptionThrown')console.log('EXC',m.params.exceptionDetails.exception?.description?.slice(0,600));else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))console.log(m.params.type,m.params.args.map(a=>a.value).join(' ').slice(0,600))};
const s=(method,params={})=>new Promise(r=>{p.set(++n,r);ws.send(JSON.stringify({id:n,method,params}))});
const ev=async x=>{const r=await s('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)console.log('EV',r.exceptionDetails.exception?.description?.slice(0,600));return r.result?.value};
await s('Runtime.enable');await s('Page.enable');await s('Emulation.setDeviceMetricsOverride',{width:AN,height:AL,deviceScaleFactor:1,mobile:false});
await s('Page.navigate',{url:'http://localhost:5287/taller.html?robot'+MAS});await hasta(()=>ev('!!window.taller'));
await ev(`(async()=>{window.G=(await import('/src/gestos-robot.ts')).GESTOS_ROBOT;taller.aMano();document.querySelector('#menu').style.display='none';document.body.insertAdjacentHTML('beforeend','<b id="hora" style="position:fixed;left:8px;top:6px;font:700 19px Arial;color:#fff;text-shadow:0 0 4px #000,0 0 4px #000"></b>')})()`);
if(process.env.MIDE)console.log(await ev(`(()=>{const T=taller,V=T.THREE.Vector3,S=T.soldados[0],R=S.robot,o=[];S.clavado=false;const v=new V(),u=new V();
for(const g in G){R.position.set(0,0,0);S.reponer();S.hacer(g,true);let hondo=[0],pat={i:[0],d:[0]},mano=[0],corta=[0];const ant={};const N=Math.round(G[g].dura*60*(G[g].bucle?2:1));for(let f=0;f<=N;f++){S.actualizar(f?1/60:0);R.updateMatrixWorld(true);const t=+(f/60).toFixed(2);
for(const [b,pp] of T.modelo.picos){if(!R.tiene(b))continue;const h=R.huesos.get(b);if(!h.scale.x)continue;for(const p of pp){v.copy(p).applyMatrix4(h.matrixWorld);if(v.y<hondo[0])hondo=[+v.y.toFixed(3),t,b]}}
for(const l of 'id'){if(!R.tiene('pie_'+l)){continue}const q=S.postura['p'+l];R.huesos.get('punta_'+l).getWorldPosition(u);if(ant[l]&&q[2]<.004&&ant[l].y<.004){const d=Math.hypot(u.x-ant[l].x,u.z-ant[l].z)*60;if(d>pat[l][0])pat[l]=[+d.toFixed(2),t]}ant[l]={x:u.x,z:u.z,y:q[2]}}
if(S.postura.coge[0]>.99&&R.tiene('brazo_d')&&R.tiene('metralleta')){const a=R.huesos.get('mano_i').getWorldPosition(new V()),b=R.huesos.get('guardamanos').getWorldPosition(new V()),d=a.distanceTo(b);if(d>mano[0])mano=[+d.toFixed(3),t]}
if(S.postura.suelo[0]>.99){const h=R.worldToLocal(R.huesos.get('mano_i').getWorldPosition(new V())),d=h.distanceTo(new V(...S.postura.mi));if(d>corta[0])corta=[+d.toFixed(3),t]}
}o.push(g+' hondo '+hondo+' | patina m/s i '+pat.i+' d '+pat.d+' | mano-guardamanos '+mano+(corta[0]?' | a la mano del suelo le falta '+corta:''))}return o.join('\\n')})()`));
for(const q of QUE.split(',').filter(Boolean)){const [g,gr,le,al='1.3',ce='0.95',cada='6',de='0',ha='']=q.split(':');const dir=`${S}/an_${g}_${gr}`;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
const dura=+ha||await ev(`G.${g}.dura+(G.${g}.bucle?0:G.${g}.sucesos?.9:.2)`);
await ev(`Math.random=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(77);{const T=taller,S=T.soldados[0];S.robot.position.set(0,0,0);S.reponer();T.mover(0);S.hacer('${g}',true);S.clavado=true;T.camara.fov=32;T.camara.updateProjectionMatrix();const a=${gr}*Math.PI/180,L=${le};T.camara.position.set(-Math.sin(a)*L,${al},Math.cos(a)*L);T.camara.lookAt(0,${ce},0);T.sol.position.copy(new T.THREE.Vector3(-2.2,5,4).applyAxisAngle(new T.THREE.Vector3(0,1,0),-a))}0`);
let k=0;const F=Math.round(dura*60);for(let f=0;f<=F;f++){await ev(`taller.mover(${f?1/60:0})`);if(f/60<+de||f%+cada)continue;await ev(`hora.textContent='${(f/60).toFixed(2)} s';new Promise(r=>requestAnimationFrame(()=>{taller.pintar();r()}))`);if(!k)for(let i=0;i<3;i++){await ev('new Promise(r=>requestAnimationFrame(()=>{taller.pintar();r()}))');await w(80)}
fs.writeFileSync(`${dir}/${String(k++).padStart(4,'0')}.jpg`,Buffer.from((await s('Page.captureScreenshot',{format:'jpeg',quality:90})).data,'base64'))}
const col=Math.min(6,k);execFileSync('ffmpeg',['-y','-loglevel','error','-i',`${dir}/%04d.jpg`,'-frames:v','1','-vf',`scale=330:-1,tile=${col}x${Math.ceil(k/col)}`,`${S}/an_${g}_${gr}.jpg`]);fs.rmSync(dir,{recursive:true,force:true});console.log(g,gr,k)}
s('Browser.close');await w(300)}finally{c.kill()}
