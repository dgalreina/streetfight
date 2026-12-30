// Pelea de verdad con la cabeza de verdad (sin voz): un jugador de mentira que entra, se aparta y tira fuego.
import {abrir} from './base.mjs';const w=ms=>new Promise(r=>setTimeout(r,ms));
await abrir(+process.argv[3],900,560,false,async({ev,s,foto})=>{
await ev('window.CABEZA=true;1');await s('Input.dispatchKeyEvent',{type:'keyDown',code:'Enter',key:'Enter'});await s('Input.dispatchKeyEvent',{type:'keyUp',code:'Enter',key:'Enter'});await w(300);
await ev(`(async()=>{const {enCalle,recorrido}=await import('/src/calle.ts');const p=juego.jugador.grupo.position;let r=recorrido(p);for(let i=0;i<41;i++){r+=1;const q=enCalle(r,0);p.x=q.x;p.z=q.z;await new Promise(f=>setTimeout(f,20))}
window.diario=[];window.t0=performance.now();const L=juego.cuadrilla.latigadora,J=juego.jugador,v=juego.cuadrilla.voces;const ap=t=>diario.push([((performance.now()-t0)/1000).toFixed(1),t]);
const g=v.soltar;v.soltar=function(...a){ap('HABLA: '+pensado.at(-1)?.dice);return g.apply(this,a)};const pl=L.atacarCon;L.atacarCon=function(a){ap('ataca '+a+' plan '+(L.plan?.que??'-'));return pl.call(this,a)};const m=L.pensando;let ant=false;setInterval(()=>{if(L.pensando!==ant){ant=L.pensando;ap((ant?'se para a pensar':'deja de pensar')+' lejos '+L.grupo.position.distanceTo(J.grupo.position).toFixed(1))}},50);})()`);
const tecla=(t,k)=>s('Input.dispatchKeyEvent',{type:t,code:k,key:k});
// Va hacia ella (o se aparta) moviéndolo un poco cada fotograma, y pega.
await ev(`(()=>{const L=juego.cuadrilla.latigadora,J=juego.jugador;let k=0;const T0=performance.now();let ult=T0;const paso=()=>{const h=performance.now(),dt=Math.min(.05,(h-ult)/1000);ult=h;const seg=(h-T0)/1000;if(L.estado==='fuera'||J.vida<=0||seg>75)return;requestAnimationFrame(paso);
const p=J.grupo.position,q=L.grupo.position,dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz)||1;if(!L.sabe||L.apuntando!==undefined){return}
const fase=seg%16;let v=0;if(fase<7)v=d>1.6?5:0;else if(fase<14)v=d<8?-5:0;if(['libre','esquiva'].includes(J.estado)&&v){const a=fase<7?.45:0;const ux=dx/d,uz=dz/d;p.x+=(ux*Math.cos(a)-uz*Math.sin(a))*v*dt;p.z+=(uz*Math.cos(a)+ux*Math.sin(a))*v*dt}
J.grupo.rotation.y=Math.atan2(dx,dz);if(fase<7&&d<2.2&&h-k>420){k=h;window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ',key:'j'}));window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyJ',key:'j'}))}};paso()})()`);
for(let i=0;i<78;i++){await w(1000);if(i===4)await foto('cab_a.png');if(await ev(`juego.cuadrilla.latigadora.estado==='fuera'||(juego.jugador.vida<=0&&juego.ella.gano)`))break}
await w(1500);console.log(await ev(`diario.map(d=>d.join(' ')).join('\\n')`));console.log(await ev(`pensado.map((p,i)=>'\\n['+i+'] VE: '+p.ve+'\\n    '+p.hace+' ('+p.tono+') «'+p.dice+'»').join('')`));
console.log(await ev(`JSON.stringify({ella:juego.cuadrilla.latigadora.vida,yo:juego.jugador.vida})`))});
