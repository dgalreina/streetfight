// node entrada.mjs S puerto nombre "ligera" 1.7,5.7 [vertical|ancha] : fotos de la entrada en esos segundos, con el reloj a mano (siempre el mismo fotograma)
import {abrir} from './base.mjs';
const [,,S,PU,SAL,EX='ligera',TS='1.7,5.7',FORMA='vertical']=process.argv;process.env.ENTRADA='1';process.env.URLJ='http://localhost:5287/?'+EX;process.env.ESPERA??='90000';
const v=FORMA==='vertical';
await abrir(+PU,v?393:1600,v?793:900,v,async({ev,foto})=>{
await ev(`(async()=>{const R=juego.renderer;window.__f=R.getAnimationLoop();R.setAnimationLoop(null);while(document.getElementById('carga'))await new Promise(r=>setTimeout(r,200));await new Promise(r=>setTimeout(r,900));window.__t=performance.now();performance.now=()=>__t;__f();
document.querySelector('.portada').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))})()`);
let t=0;for(const [i,k] of TS.split(',').entries()){const n=Math.round((+k-t)*30);t=+k;if(!i)await ev('new Promise(r=>setTimeout(r,1500))');
await ev(`(async()=>{for(let i=0;i<${n};i++){__t+=1000/30;__f();if(i%4===0)await juego.renderer.backend.device.queue.onSubmittedWorkDone()}await juego.renderer.backend.device.queue.onSubmittedWorkDone();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})()`);
await foto(`${SAL}_${k}.png`)}
console.log(await ev(`(()=>{const c=juego.camara.camara;return JSON.stringify({p:c.position.toArray().map(n=>+n.toFixed(2)),fov:c.fov})})()`))});
