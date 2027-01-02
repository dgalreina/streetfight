// El protagonista en la partida, fotograma a fotograma y desde donde se diga: node pruebas/prota.mjs CARPETA PUERTO 'caso:grados:lejos:alto:centro:cada:desde:hasta,…' ["?maqueta"]
// Casos: agachado, agachaanda, guarda, saca, celebra, salto (quieto), saltoanda, saltolargo (cae de 2,5 m), simple (un salto). Grados `j`: la cámara del juego. DESNUDO=1, sin camiseta. ARMADO=1, con la espada en la mano. DELANTE=.4, la cámara mira esos metros por delante de él. NOM=…, para no pisar las fotos.
import {abrir} from './base.mjs';import {execFileSync} from 'node:child_process';import fs from 'node:fs';
const [,,S,PU,CASOS,DIR='?maqueta']=process.argv,V=process.env.VERTICAL?[540,900]:[640,640];process.env.URLJ??='http://localhost:5287/'+DIR;
await abrir(+PU,...V,false,async({ev,s})=>{
const foto=async f=>fs.writeFileSync(f,Buffer.from((await s('Page.captureScreenshot',{format:'jpeg',quality:93})).data,'base64'));
await ev(`document.querySelector('.portada')?.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));document.head.insertAdjacentHTML('beforeend','<style>body>*:not(canvas):not(:has(canvas)){visibility:hidden!important}</style>')`);
await new Promise(r=>setTimeout(r,900));
await ev(`(async()=>{const {enCalle}=await import('/src/calle.ts');const J=juego;
let T=performance.now(),q=[];const real=window.requestAnimationFrame.bind(window);performance.now=()=>T;window.requestAnimationFrame=f=>{q.push(f);return 1};window.paso=ms=>new Promise(r=>real(()=>{T+=ms;const a=q;q=[];for(const f of a)f(T);real(()=>r())}));
window.tecla=(k,que)=>{for(const t of que?[que]:['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(t,{code:k,key:k}))};
J.sofi.grupo.visible=false;J.sofi.actualizar=()=>{};J.cuadrilla.actualizar=()=>{};J.ella.actualizar=()=>{};J.jugador.ponerCamiseta(${!process.env.DESNUDO});${process.env.PON??''};window.peligro=false;J.jugador.hayPeligro=()=>window.peligro;
const C=J.camara,c=C.camara,suyo=C.actualizar.bind(C);window.plano=null;C.actualizar=(...a)=>{suyo(...a);if(!plano)return;const [gr,L,al,ce]=plano,g=J.jugador.grupo,u=g.rotation.y+gr*Math.PI/180,p0=g.position,A=${+(process.env.DELANTE??0)},p={x:p0.x+Math.sin(g.rotation.y)*A,y:p0.y,z:p0.z+Math.cos(g.rotation.y)*A};const y=window.pisoFijo??p.y;c.position.set(p.x+Math.sin(u)*L,y+al,p.z+Math.cos(u)*L);c.lookAt(p.x,y+ce,p.z);c.fov=32;c.updateProjectionMatrix();c.updateMatrixWorld()};
window.sitio=m=>{const p=enCalle(m,0),n=enCalle(m+3,0),g=J.jugador.grupo;g.position.x=p.x;g.position.z=p.z;g.rotation.y=Math.atan2(n.x-p.x,n.z-p.z);C.giro=g.rotation.y+Math.PI};
window.corre=async(n)=>{for(let i=0;i<n;i++)await paso(16.67)}})()`);
for(const caso of CASOS.split(',')){const [q,gr,L='4',al='1.5',ce='1',cada='6',de='0',a='9']=caso.split(':');
const n=`${q}_${gr}${process.env.NOM??''}`,d=`${S}/f_${n}`;fs.rmSync(d,{recursive:true,force:true});fs.mkdirSync(d,{recursive:true});
await ev(`(async()=>{for(const k of ['KeyW','ShiftLeft','Space'])tecla(k,'keyup');peligro=${q==='guarda'||!!process.env.ARMADO};window.pisoFijo=undefined;const j=juego.jugador;if(j.agachado)tecla('KeyC');if(${q==='guarda'})j.enCalma=0;sitio(12);plano=null;await corre(110);plano=${gr==='j'?'null':`[${[gr,L,al,ce]}]`};
const Q='${q}';if(Q==='guarda'){peligro=false;j.enCalma=99}if(Q==='saca')peligro=true;if(Q==='celebra')j.celebrar();if(Q.startsWith('agacha'))tecla('KeyC');if(Q.endsWith('anda')){tecla('KeyW','keydown');await corre(40)}
if(Q.startsWith('salto')||Q==='simple'){if(plano)pisoFijo=j.grupo.position.y;tecla('Space');}
if(Q==='saltolargo'){await corre(2);j.grupo.position.y+=2.5}})()`);
const N=Math.round(Math.min(+a,{guarda:1.6,saca:.9,celebra:2.4,agachado:1.2,agachaanda:1.3}[q]??1.8)*60);let k=0;const t=[];
for(let f=0;f<N;f++){if(q.startsWith('salto')&&f===18)await ev(`tecla('Space')`);await ev('paso(16.67)');if(process.env.DICE&&f%+cada===0)console.log((f/60).toFixed(2),await ev(process.env.DICE));if(f>=+de*60&&f%+cada===0){await foto(`${d}/${String(k++).padStart(4,'0')}.jpg`);t.push((f/60).toFixed(2))}}
console.log(n,k,t.join(' '),await ev(`JSON.stringify({y:juego.jugador.grupo.position.y,suelo:juego.jugador.enSuelo,sacada:juego.jugador.muneco.sacada,ag:juego.jugador.agachado,est:juego.jugador.estado})`));
const col=Math.min(+(process.env.COLUMNAS??6),k);execFileSync('ffmpeg',['-y','-loglevel','error','-i',`${d}/%04d.jpg`,'-frames:v','1','-vf',`scale=${process.env.ANCHO??(process.env.VERTICAL?300:340)}:-1,tile=${col}x${Math.ceil(k/col)}`,`${S}/${n}.jpg`]);fs.rmSync(d,{recursive:true})}
});
