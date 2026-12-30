// node taller.mjs S puerto 'gesto:grados:lejos[:alto:centro:sigue],…' modo  -> tira: hoja de fotogramas; video: mp4
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';
const [,,S,PU,QUE,MODO='tira',CADA='6',HASTA='']=process.argv,w=ms=>new Promise(r=>setTimeout(r,ms));
const hasta=async(f,t=25000)=>{const a=Date.now();while(Date.now()-a<t){try{const r=await f();if(r)return r}catch{}await w(100)}throw Error('sin respuesta')};
const [AN,AL]=MODO==='tira'?[520,470]:[960,720];
const c=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port='+PU,'--user-data-dir='+S+'/p'+PU,'--no-first-run','--enable-unsafe-webgpu','about:blank'],{stdio:'ignore'});
try{const t=await hasta(async()=>(await (await fetch(`http://127.0.0.1:${PU}/json`)).json()).find(x=>x.type==='page'));
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let n=0;const p=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)p.get(m.id)(m.result??m.error);else if(m.method==='Runtime.exceptionThrown')console.log('EXC',m.params.exceptionDetails.exception?.description?.slice(0,600));else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))console.log(m.params.type,m.params.args.map(a=>a.value).join(' ').slice(0,400))};
const s=(method,params={})=>new Promise(r=>{p.set(++n,r);ws.send(JSON.stringify({id:n,method,params}))});
const ev=async x=>{const r=await s('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)console.log('EV',r.exceptionDetails.exception?.description?.slice(0,400));return r.result?.value};
await s('Runtime.enable');await s('Page.enable');await s('Emulation.setDeviceMetricsOverride',{width:AN,height:AL,deviceScaleFactor:1,mobile:false});
await s('Page.navigate',{url:'http://localhost:5287/taller.html'});await hasta(()=>ev('!!window.taller'));
await ev("taller.aMano();document.querySelector('#menu').style.display='none'");for(let i=0;i<4;i++){await ev('taller.pintar()');await w(120)}
const foto=async f=>fs.writeFileSync(f,Buffer.from((await s('Page.captureScreenshot',{format:'jpeg',quality:MODO==='tira'?88:93})).data,'base64'));
if(MODO==='mide'){console.log(await ev(`(()=>{let o='';for(const g in taller.gestos){taller.poner(g);const v=taller.chica.vueltas,M={};let sl=0;const n=Math.round(taller.gestos[g].dura*60);for(let f=0;f<=n;f++){for(const s of 'id')v[s].forEach((x,i)=>{const k=s+(i?'mano':'brazo');if(!M[k]||Math.abs(x.va)>Math.abs(M[k][0]))M[k]=[+x.va.toFixed(2),+(f/60).toFixed(2)]});taller.paso(1/60)}o+=g+' '+JSON.stringify(M)+'\\n'}return o})()`))}else for(const q of QUE.split(',')){const [g,gr,le,al='1.25',ce='0.95',si='1',ad='0']=q.split(':');const dir=`${S}/tl_${g}_${gr}`;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir);
await ev(`taller.poner('${g}')`);const dura=await ev(`taller.gestos.${g}.dura*(taller.gestos.${g}.bucle?(${MODO==='tira'?1:0}||Math.max(1,Math.round(4.5/taller.gestos.${g}.dura))):1)+(taller.gestos.${g}.bucle||${MODO==='tira'?1:0}?0:.35)`);
const F=Math.round((+HASTA||dura)*60);let k=0;const cada=MODO==='tira'?+CADA:2;
for(let f=0;f<=F;f++){if(f)await ev('taller.paso(1/60)');if(f%cada)continue;await ev(`taller.mirar(${gr},${le},${al},${ce},${si==='1'},${ad});0`);await ev('new Promise(r=>requestAnimationFrame(()=>{taller.pintar();r()}))');await foto(`${dir}/${String(k++).padStart(4,'0')}.jpg`)}
if(MODO==='tira'){execFileSync('ffmpeg',['-y','-loglevel','error','-i',`${dir}/%04d.jpg`,'-frames:v','1','-vf',`scale=330:-1,tile=6x${Math.ceil(k/6)}`,`${S}/tl_${g}_${gr}.png`])}else execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','30','-i',`${dir}/%04d.jpg`,'-c:v','libx264','-pix_fmt','yuv420p','-crf','19',`${S}/tl_${g}_${gr}.mp4`]);console.log(g,gr,k)}
s('Browser.close');await w(300)}finally{c.kill()}
