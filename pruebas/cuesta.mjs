// Lo que cuesta cada efecto: milisegundos de más por fotograma, y cuántas veces hace copiar la pantalla (lo peor en el móvil).
// node pruebas/cuesta.mjs CARPETA PUERTO ; URLJ, AN y AL. Solo: si hay otra cosa dibujando, no vale.
import {abrir} from './base.mjs';
await abrir(+process.argv[3],+(process.env.AN??1920),+(process.env.AL??1080),false,async({ev})=>{console.log(await ev(`(async()=>{const J=juego,R=J.renderer,E=J.escena,C=J.camara,c=C.camara,q=R.backend.device.queue;R.setAnimationLoop(null);
const p=J.jugador.grupo.position,V=p.constructor,g=J.jugador.grupo.rotation.y,L=J.cuadrilla.latigadora,X=J.efectos,ar=new V(0,1,0);
let copias=0;const B=R.backend,cp=B.copyFramebufferToTexture;B.copyFramebufferToTexture=function(...a){copias++;return cp.apply(this,a)};
c.position.set(p.x+Math.sin(g+2.2)*3.6,p.y+1.7,p.z+Math.cos(g+2.2)*3.6);c.lookAt(p.x,p.y+1.1,p.z);c.updateMatrixWorld();J.seguir(p,c);
const vez=async()=>{const s=performance.now();for(let i=0;i<8;i++)R.render(E,c);await q.onSubmittedWorkDone();return (performance.now()-s)/8};
const mide=async()=>{for(let k=0;k<4;k++)await vez();const a=[];for(let k=0;k<13;k++)a.push(await vez());return a.sort((x,y)=>x-y)[4]};
const alto=new V(p.x,p.y+1.3,p.z),e=J.combate.miEstela;
const barre=k=>{e.lucir(k);for(let i=0;i<16;i++){const a=g+i*.2,o=new V(p.x,p.y+1.1,p.z),d=new V(p.x+Math.sin(a)*1.9,p.y+1.1,p.z+Math.cos(a)*1.9);e.actualizar(true,o,d,.016)}};
const ch=X.chispas,Q=ch.children;
const limpia=()=>{e.borrar();e.actualizar(false,alto,alto,.016);for(let i=0;i<60;i++)X.actualizar(c,.1,p.y);for(const m of [l.estela,l.estelaNegra])m.visible=false};
const l=L.chica.latigo;L.figura.visible=true;
const cinta=negra=>{l.suelto=1;l.negra=negra;for(let k=0;k<14;k++){const a=g+1+k*.16;l.nudos.forEach((n,i)=>n.set(p.x+Math.sin(a)*(.3+i*.12),p.y+1.2,p.z+Math.cos(a)*(.3+i*.12)));l.dejarEstela(.016)}};
const casos={cristal:()=>barre(.3),fuego:()=>barre(1),relampagos:()=>cinta(false),tinta:()=>cinta(true),choque:()=>{X.chocar(alto,ar);X.actualizar(c,.03,p.y)},ondaFuego:()=>{X.onda(p.clone(),2.4,true);X.actualizar(c,.12,p.y)},ondaAgua:()=>{X.onda(p.clone(),.8);X.actualizar(c,.12,p.y)}};
const out={};await mide();
for(const [n,f] of Object.entries(casos)){limpia();const a=await mide();f();copias=0;await vez();const k=copias/8;const b=await mide();limpia();const d=await mide();out[n]={base:+((a+d)/2).toFixed(2),mas:+(b-(a+d)/2).toFixed(2),copias:k}}
return JSON.stringify(out,null,1)})()`))});
