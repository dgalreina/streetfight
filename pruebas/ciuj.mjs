import {abrir} from './base.mjs';import fs from 'node:fs';
const [,,S,PU,SAL,EX='']=process.argv;process.env.URLJ='http://localhost:5287/?'+EX.replace(/^&/,'');const w=ms=>new Promise(r=>setTimeout(r,ms));
await abrir(+PU,1280,720,false,async({ev,foto})=>{
await ev(`document.querySelector('.portada')?.click();document.querySelector('.portada')?.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));window.__f=[];(function f(t){__f.push(t);requestAnimationFrame(f)})(0)`);
const T=(k,t)=>ev(`window.dispatchEvent(new KeyboardEvent('${t}',{code:'${k}',key:'${k}',bubbles:true}))`);
await w(1500);await foto(SAL+'_a.png');await T('KeyW','keydown');await w(1600);await T('KeyW','keyup');await foto(SAL+'_b.png');await w(2500);await foto(SAL+'_c.png');
for(let i=0;i<6;i++){await T('KeyJ','keydown');await w(60);await T('KeyJ','keyup');await w(240);if(i==3)await foto(SAL+'_d.png')}
console.log(await ev(`(()=>{const f=__f.slice(20),d=f.slice(1).map((t,i)=>t-f[i]).sort((a,b)=>a-b);return JSON.stringify({n:d.length,med:d[d.length>>1],p95:d[d.length*.95|0],ella:juego.cuadrilla.latigadora.estado,portada:!!document.querySelector('.portada')})})()`));
});
