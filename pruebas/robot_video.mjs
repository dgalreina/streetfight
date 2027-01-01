// Los movimientos del soldado robot, grabados en la ciudad con su luz y su lluvia, cada uno con su nombre escrito. No entra en la partida: se cuelga en la escena desde aquí.
// node pruebas/robot_video.mjs CARPETA PUERTO [cuáles: 0,3,7…] ["&ligera"]   → plano_NN.mp4 y tira_NN_GESTO.jpg (con el momento de cada foto) por plano; sin decir cuáles, todos, y además soldado_movimientos.mp4
// FOTO=1, solo unas pocas fotos de cada plano, para encuadrar. SITIO=metro de la calle. Hace falta que nadie esté jugando.
import {abrir} from './base.mjs';import {execFileSync} from 'node:child_process';import fs from 'node:fs';
const [,,S,PU,CUALES='',MAS='']=process.argv;process.env.URLJ='http://localhost:5287/?'+(MAS.replace(/^&/,'')||'alta');process.env.ESPERA??='120000';
// Título, gesto, segundos, desde dónde (grados: 0, de frente; 90, desde su derecha), a cuánto, altura de la cámara y adónde mira, ritmo, y cada cuántas fotos una en la tira.
const P=[
['En guardia','guardia',6.4,-150,5.6,2.7,.7,1,12],
['Patrulla','patrulla',5.2,70,6.4,2.2,.7,1,7],
['Patrulla, de frente','patrulla',5.2,-8,4.6,1.2,1.05,1,7],
['Oye un ruido','ruido',4.9,-32,4.2,1.4,1.0,1,8],
['Te descubre y da la alarma','alarma',2.9,38,4.3,1.4,1.0,1,5],
['Corre','corre',2.4,70,4.6,1.1,.95,1,2],
['Corre, de frente','corre',1.8,-14,5,1.0,1.0,1,3],
['Apunta y dispara a ráfagas','dispara',4.1,62,4.4,1.45,1.1,1,5],
['Apunta y dispara, por detrás','dispara',3.6,146,4.3,1.75,1.1,1,5],
['Golpe con el arma','culatazo',1.8,60,4.3,1.4,1.0,1,3],
['Golpe con el arma, a cámara lenta','culatazo',1.5,-20,3.8,1.4,1.1,.4,8],
['Recibe un tajo flojo','golpe',1.5,-25,4.3,1.4,1.0,1,2],
['Recibe un tajo fuerte','golpeFuerte',2.4,48,4.4,1.4,1.0,1,4],
['Recibe un tajo fuerte, a cámara lenta','golpeFuerte',.9,20,4.2,1.3,1.05,.35,6],
['Sin media pierna: sigue a saltos','cojea',5.0,40,4.5,1.35,.9,1,8],
['Sin la pierna entera: a rastras','arrastra',6.4,56,4.3,1.3,.55,1,10],
['Sin el brazo del arma: a puñetazos','sinBrazo',3.3,-42,4.3,1.4,1.05,1,5],
['Sin cabeza: tantea y dispara a ciegas','ciego',5.4,22,4.5,1.45,1.05,1,8],
['Muere y se desarma','muerte',3.9,44,4.4,1.35,.75,1,7],
['Por la espalda: le cortan la cabeza, sin ruido','muerteEspalda',3.8,58,4.4,1.4,.75,1,6]];
const van=CUALES?CUALES.split(',').map(Number):P.map((_,i)=>i),FPS=30,foto1=process.env.FOTO;
fs.mkdirSync(S,{recursive:true});
await abrir(+PU,1280,720,false,async({ev,s})=>{
const foto=async f=>fs.writeFileSync(f,Buffer.from((await s('Page.captureScreenshot',{format:'jpeg',quality:93})).data,'base64'));
await ev(`document.querySelector('.portada')?.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));document.head.insertAdjacentHTML('beforeend','<style>body>*:not(canvas):not(:has(canvas)){visibility:hidden!important}#titulo{visibility:visible!important;position:fixed;left:34px;bottom:26px;font:600 30px "Segoe UI",Arial;color:#fff;text-shadow:0 0 8px #000,0 1px 3px #000;z-index:99}</style>');document.body.insertAdjacentHTML('beforeend','<div id="titulo"></div>')`);
await new Promise(r=>setTimeout(r,1500));
await ev(`(async()=>{const M=await import('/src/robot.ts'),{Soldado}=await import('/src/soldado.ts'),{Tiros}=await import('/src/tiros.ts'),{enCalle,libreHastaPared,alturaCalle}=await import('/src/calle.ts');const J=juego;
for(const [id,e] of [['barra','progress'],...'tanto detalle reloj ahora avisos registro mensaje tecnico otra-vez reintentar sin-el fallo carga'.split(' ').map(x=>[x,'i'])])if(!document.getElementById(id)){const x=document.createElement(e);x.id=id;x.className='de-prueba';x.style.display='none';document.body.append(x)}
const {abrirModelo}=await import('/src/modelos.ts?otra');const m=await M.montarRobot(await (await fetch('/'+M.ROBOT)).arrayBuffer(),abrirModelo);document.querySelectorAll('.de-prueba').forEach(x=>x.remove());
const C=J.camara,c=C.camara,V=c.position.constructor,chispas=J.efectos.chispas;
const S=window.S=new Soldado(m),T=window.T=new Tiros((p,r)=>chispas.estallar(p,r.clone().negate().setY(.5),.06));J.escena.add(S.robot,S.robot.sueltos,T);
const suelo=(x,z)=>alturaCalle({x,z});
S.alChispa=(p,r,k)=>chispas.estallar(p,r,k);S.alTirar=(b,r)=>T.tirar(b,r,Math.min(30,libreHastaPared(b,r.x,r.z,30,0)));
J.sofi.grupo.visible=false;J.sofi.actualizar=()=>{};J.cuadrilla.latigadora.actualizar=()=>{};J.ella.actualizar=()=>{};J.ella.empezar=()=>{};J.jugador.grupo.visible=false;
let t=performance.now(),q=[];const real=window.requestAnimationFrame.bind(window);performance.now=()=>t;window.requestAnimationFrame=f=>{q.push(f);return 1};
const paso=ms=>new Promise(r=>real(()=>{t+=ms;const a=q;q=[];for(const f of a)f(t);real(()=>r())}));
let plano;C.actualizar=()=>{if(!plano)return;const [gr,L,al,ce]=plano,p=S.robot.position,u=S.robot.rotation.y-gr*Math.PI/180;const o=window.ancla??p;c.position.set(o.x+Math.sin(u)*L,o.y+al,o.z+Math.cos(u)*L);c.lookAt(o.x,o.y+ce,o.z);c.fov=36;c.updateProjectionMatrix();c.updateMatrixWorld()};
window.empieza=async(g,...pl)=>{plano=pl;window.g=g;const s=${+(process.env.SITIO??58)},a=enCalle(s,0),b=enCalle(s+2,0),r=S.robot;const pj=J.jugador.grupo.position;const e=enCalle(s-6,0);pj.x=e.x;pj.z=e.z;r.position.set(a.x,suelo(a.x,a.z),a.z);r.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);S.reponer();
const anda='patrulla corre cojea arrastra'.includes(g);window.ancla=anda?null:r.position.clone();if(g==='patrulla'||g==='corre')S.hacer(g,true);for(let i=0;i<24;i++){await paso(33)}if(g!=='patrulla'&&g!=='corre')S.hacer(g,true)};
window.sigue=async(dt)=>{S.actualizar(dt,suelo);if(g==='patrulla'||g==='corre')S.robot.position.y=suelo(S.robot.position.x,S.robot.position.z);T.actualizar(c,dt);await paso(dt*1000)}})()`);
for(const i of van){const [nombre,g,seg,gr,L,al,ce,ritmo,cada]=P[i],n=String(i).padStart(2,'0'),dir=`${S}/f_${n}`;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir);
await ev(`titulo.textContent=${JSON.stringify(nombre)};empieza('${g}',${gr},${L},${al},${ce})`);
const N=Math.round(seg/ritmo*FPS);let k=0;
for(let f=0;f<N;f++){await ev(`(async()=>{await sigue(${ritmo/60});await sigue(${ritmo/60})})()`);if(!foto1||f%Math.ceil(N/6)===3)await foto(`${dir}/${String(k++).padStart(4,'0')}.jpg`)}
if(foto1)execFileSync('ffmpeg',['-y','-loglevel','error','-i',`${dir}/%04d.jpg`,'-frames:v','1','-vf',`scale=640:-1,tile=3x${Math.ceil(k/3)}`,`${S}/mira_${n}.jpg`]);
else{execFileSync('ffmpeg',['-y','-loglevel','error','-framerate',''+FPS,'-i',`${dir}/%04d.jpg`,'-c:v','libx264','-pix_fmt','yuv420p','-crf','17',`${S}/plano_${n}.mp4`]);
const fs2=Math.ceil(N/cada),col=5;execFileSync('ffmpeg',['-y','-loglevel','error','-framerate',''+FPS,'-i',`${dir}/%04d.jpg`,'-frames:v','1','-vf',`drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='%{eif\\:trunc(n/${FPS}*${ritmo})\\:d}.%{eif\\:mod(trunc(n/${FPS}*${ritmo}*100)\\,100)\\:d\\:2} s':x=250:y=18:fontsize=52:fontcolor=white:borderw=3,select='not(mod(n\\,${cada}))',crop=820:720,scale=400:-1,tile=${col}x${Math.ceil(fs2/col)}`,'-fps_mode','vfr',`${S}/tira_${n}_${g}.jpg`])}
fs.rmSync(dir,{recursive:true,force:true});console.log(n,nombre,k)}
if(!CUALES&&!foto1){fs.writeFileSync(S+'/lista.txt',van.map(i=>`file 'plano_${String(i).padStart(2,'0')}.mp4'`).join('\n'));execFileSync('ffmpeg',['-y','-loglevel','error','-f','concat','-safe','0','-i',S+'/lista.txt','-c','copy',S+'/soldado_movimientos.mp4']);fs.rmSync(S+'/lista.txt')}
});
