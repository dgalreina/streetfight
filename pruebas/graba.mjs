// Graba los efectos en vídeo, con el reloj del juego en la mano: sale a 60 fotogramas por segundo aunque el PC no llegue.
// node pruebas/graba.mjs CARPETA PUERTO estela|choque|pelea NOMBRE foto|video|fin   (deja id_QUE_NOMBRE.mp4 y sus fotogramas)
// En «pelea», SERIE=doble,combo,latigazo,restallido,magia,picado graba esos golpes de lado; sin SERIE, el combo con la cámara del juego (N, ANTES, PEGA, PLAN, ATAQUE, TODO).
import {abrir} from './base.mjs';import {execFileSync} from 'node:child_process';import fs from 'node:fs';
const [,,S,PU,QUE,NOM,MODO='foto']=process.argv;const [AN,AL]=(process.env.MIDE??'960x540').split('x').map(Number);
await abrir(+PU,AN,AL,false,async({ev,s})=>{
const foto=async f=>fs.writeFileSync(f,Buffer.from((await s('Page.captureScreenshot',{format:'jpeg',quality:92})).data,'base64'));
await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{code:'Enter',key:'Enter'}));window.dispatchEvent(new KeyboardEvent('keyup',{code:'Enter',key:'Enter'}));document.querySelector('.portada')?.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));document.head.insertAdjacentHTML('beforeend','<style>body>*:not(canvas):not(:has(canvas)):not(.sombra){visibility:hidden!important}</style>')`);
await new Promise(r=>setTimeout(r,900));
await ev(`(async()=>{const {enCalle}=await import('/src/calle.ts');window.enCalle=enCalle;
let T=performance.now(),q=[];const real=window.requestAnimationFrame.bind(window);performance.now=()=>T;window.requestAnimationFrame=f=>{q.push(f);return 1};window.paso=ms=>new Promise(r=>real(()=>{T+=ms;const a=q;q=[];for(const f of a)f(T);real(()=>r())}));
window.tecla=k=>{for(const t of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(t,{code:k,key:k}))};
const J=juego;J.sofi.grupo.visible=false;J.sofi.actualizar=()=>{};const l=J.cuadrilla.latigadora;l.actualizar=()=>{};J.ella.actualizar=()=>{};J.ella.empezar=()=>{};
window.sitio=(m,la=0)=>{const p=enCalle(m,la),n=enCalle(m+3,la);J.jugador.grupo.position.set(p.x,p.y??J.jugador.grupo.position.y,p.z);J.jugador.grupo.rotation.y=Math.atan2(n.x-p.x,n.z-p.z)};
await new Promise(r=>setTimeout(r,50))})()`);
for(const n of NOM.split(',')){
const dir=`${S}/id_${QUE}_${n}`;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir);let k=0;const saca=()=>foto(`${dir}/${String(k++).padStart(4,'0')}.jpg`);
if(QUE==='pelea'){
await ev(`(async()=>{const J=juego,l=J.cuadrilla.latigadora;J.jugador.vidaMaxima=J.jugador.vida=1e5;l.vidaMaxima=l.vida=3000;delete l.actualizar;let r=22;for(let i=0;i<150&&(l.estado==='fuera'||J.cuadrilla.paseando);i++){r+=.6;const q=enCalle(r,0),p=J.jugador.grupo.position;p.x=q.x;p.z=q.z;await paso(33)}for(let i=0;i<${+(process.env.ANTES??170)};i++)await paso(33);J.fijado.alternar();})()`);
if(process.env.SERIE){for(const a of process.env.SERIE.split(',')){
const cerca=['doble','estocada','combo'].includes(a);
await ev(`(async()=>{const J=juego,l=J.cuadrilla.latigadora,p=J.jugador.grupo.position,q=l.grupo.position;l.pensando=false;for(let i=0;i<70||(i<260&&(l.estado!=='pie'||J.jugador.derribado));i++){J.jugador.vida=1e5;l.espera=9;await paso(33)}const d=Math.hypot(q.x-p.x,q.z-p.z)||1,m=${cerca?1.3:a==='magia'?4.6:3.3};p.x=q.x+(p.x-q.x)/d*m;p.z=q.z+(p.z-q.z)/d*m;for(let i=0;i<30;i++){l.espera=9;await paso(33)}const e=Math.hypot(q.x-p.x,q.z-p.z)||1;p.x=q.x+(p.x-q.x)/e*m;p.z=q.z+(p.z-q.z)/e*m;const C=J.camara,c=C.camara,u=Math.atan2(q.x-p.x,q.z-p.z)+${process.env.LADO??2.1},R=${cerca?2.9:4.3},x=(p.x+q.x)/2,z=(p.z+q.z)/2,y=p.y;C.actualizar=()=>{c.position.set(x+Math.sin(u)*R,y+1.75,z+Math.cos(u)*R);c.lookAt(x,y+1.15,z);c.fov=${cerca?52:62};c.updateProjectionMatrix();c.updateMatrixWorld()};if('${a}'==='picado'){l.espera=99}else if('${a}'==='magia'){l.espera=99;l.actualizar=()=>{};window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyL',key:'l'}))}else l.atacarCon('${a}')})()`);
if(a==='picado'){await ev(`tecla('Space')`);for(let i=0;i<110;i++){if(i===16)await ev(`window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ',key:'j'}))`);if(i===60)await ev(`window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyJ',key:'j'}))`);await ev(`paso(16.67)`);await saca()}console.log(a,k);continue}
if(a==='magia'){for(let i=0;i<150;i++){if(i===85)await ev(`delete juego.cuadrilla.latigadora.actualizar;window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyL',key:'l'}))`);await ev(`paso(16.67)`);await saca()}console.log(a,k);continue}
const de=k;for(let i=0;i<190;i++){const sigue=await ev(`(async()=>{const l=juego.cuadrilla.latigadora;juego.jugador.vida=1e5;await paso(16.67);return l.estado==='ataca'&&l.tiempo<${{doble:1.9,estocada:1.5,combo:2.7,latigazo:1.85,restallido:2.1}[a]}})()`);await saca();if(!sigue)break}console.log(a,de,k)}continue}
const N=+(process.env.N??420);for(let i=0;i<N;i++){const f=i%210;await ev(`(async()=>{const J=juego,l=J.cuadrilla.latigadora,p=J.jugador.grupo.position,q=l.grupo.position;J.jugador.vida=1e5;${process.env.PLAN?`if(${i}===0){const d=Math.hypot(q.x-p.x,q.z-p.z)||1;p.x=q.x+(p.x-q.x)/d*3.6;p.z=q.z+(p.z-q.z)/d*3.6}l.plan={que:'${process.env.PLAN}',queda:9};l.pensando=false;if(${i}===0&&'${process.env.ATAQUE??''}')l.atacarCon('${process.env.ATAQUE??''}');`:''}${process.env.PEGA==='0'?'':"if("+f+"===1){const d=Math.hypot(q.x-p.x,q.z-p.z)||1;p.x=q.x+(p.x-q.x)/d*1.5;p.z=q.z+(p.z-q.z)/d*1.5}if("+(f<130&&f%17===2)+")tecla('KeyJ');"}await paso(16.67)})()`);if(process.env.TODO?i>=+process.env.TODO:i%2===0)await saca()}
}else{
if(QUE==='estela'){
await ev(`(async()=>{sitio(22);for(let i=0;i<50;i++)await paso(33);})()`);
// La cámara, quieta, por delante y a un lado.
await ev(`(()=>{const C=juego.camara,c=C.camara;if(!window.quieta){window.quieta=1;const g=juego.jugador.grupo;const f=g.position.clone(),r=g.rotation.y;const a=C.actualizar.bind(C);C.actualizar=()=>{const p=juego.jugador.grupo.position;const u=r+0.62;c.position.set(p.x+Math.sin(u)*3.1,p.y+1.55,p.z+Math.cos(u)*3.1);c.lookAt(p.x+Math.sin(r)*0.45,p.y+1.08,p.z+Math.cos(r)*0.45);c.fov=50;c.updateProjectionMatrix();c.updateMatrixWorld()}}})()`);
const vuelta=async(ms,total,cada)=>{let t=0,d=0,f=0;await ev(`tecla('KeyJ')`);while(t<total){await ev(`paso(${ms})`);t+=ms;d+=ms;if(d>=290&&t<total-500){d=0;await ev(`tecla('KeyJ')`)}if(f++%cada===0&&(MODO!=='foto'||[4,5,6,7,10,11,12,13,16,17,18,19].includes(f/cada|0)))await saca()}};
if(MODO==='fin'){for(let i=0,d=0;i<104;i++,d++){if(d%17===0)await ev(`tecla('KeyJ')`);await ev(`paso(16.67)`)}for(let i=0;i<150;i++){await ev(`paso(8.33)`);if(i%2===0)await saca()}}else if(MODO==='foto'){await vuelta(16.67,1150,3)}else{await vuelta(16.67,2300,2);await ev(`(async()=>{for(let i=0;i<40;i++)await paso(33)})()`);await vuelta(8.33,1300,1)}
}else{
await ev(`(()=>{const C=juego.camara,c=C.camara;if(!window.quieta){window.quieta=1;C.actualizar=()=>{const p=juego.jugador.grupo.position,r=juego.jugador.grupo.rotation.y,u=r+1.3;const x=p.x+Math.sin(r)*.75,z=p.z+Math.cos(r)*.75;c.position.set(x+Math.sin(u)*2.9,p.y+1.5,z+Math.cos(u)*2.9);c.lookAt(x,p.y+1.2,z);c.fov=50;c.updateProjectionMatrix();c.updateMatrixWorld()}}})()`);
for(const lento of MODO==='foto'?[0]:[0,1]){
await ev(`(async()=>{const J=juego,l=J.cuadrilla.latigadora,c=J.combate;J.jugador.vidaMaxima=J.jugador.vida=1e5;
if(!window.lista){window.lista=1;delete l.actualizar;for(const o of [l,J.jugador])Object.defineProperty(o,'chocable',{get:()=>true,configurable:true});let r=22;for(let i=0;i<150&&(l.estado==='fuera'||J.cuadrilla.paseando);i++){r+=.6;const q=enCalle(r,0),p=J.jugador.grupo.position;p.x=q.x;p.z=q.z;await paso(33)}for(let i=0;i<150;i++)await paso(33)}
for(let i=0;i<200&&J.combate.choque.rival;i++)await paso(33);l.latigo?.cortar?.();l.vida=l.vidaMaxima;sitio(66);const p=J.jugador.grupo.position,r=J.jugador.grupo.rotation.y;const pon=()=>{l.grupo.position.set(p.x+Math.sin(r)*1.5,p.y,p.z+Math.cos(r)*1.5);l.grupo.rotation.y=r+Math.PI};J.camara.giro=r+Math.PI;for(let i=0;i<45;i++){pon();await paso(33)}pon()})()`);
console.log(n,await ev(`(()=>{const J=juego,l=J.cuadrilla.latigadora;return JSON.stringify([l.estado,l.vida,J.enemigos.length,J.combate.choque.rival?1:0])})()`));
console.log(await ev(`(()=>{const J=juego,l=J.cuadrilla.latigadora;const c=J.combate.choque;const d=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(l),'tajo');Object.defineProperty(l,'tajo',{get:()=>({derriba:true}),configurable:true});l.golpe=l.golpe;const r=c.probar(l);delete l.tajo;return r})()`));
const N=MODO==='foto'?12:lento?120:150;for(let i=0;i<N;i++){await ev(`paso(${MODO==='foto'?25:lento?8.33:16.67})`);if(i%(lento?18:9)===5&&i<130)await ev(`tecla('KeyJ')`);if(MODO==='foto'||lento||i%2===0)await saca()}
}
await ev(`(async()=>{for(let i=0;i<60;i++)await paso(33)})()`);
}
}
if(MODO==='foto')execFileSync('ffmpeg',['-y','-loglevel','error','-i',`${dir}/%04d.jpg`,'-frames:v','1','-vf',`scale=${QUE==='choque'?800:640}:-1,tile=${QUE==='choque'?3:4}x${QUE==='choque'?4:3}`,`${S}/id_${QUE}_${n}.jpg`]);
else execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','30','-i',`${dir}/%04d.jpg`,'-c:v','libx264','-pix_fmt','yuv420p','-crf','18',`${S}/id_${QUE}_${n}.mp4`]);console.log(n,k)}
});
