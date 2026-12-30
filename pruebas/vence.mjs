import {abrir} from './base.mjs';const w=ms=>new Promise(r=>setTimeout(r,ms));
await abrir(+process.argv[3],900,560,false,async({ev,s,foto})=>{
await ev('window.CABEZA=true;1');const ent=async()=>{await s('Input.dispatchKeyEvent',{type:'keyDown',code:'Enter',key:'Enter'});await s('Input.dispatchKeyEvent',{type:'keyUp',code:'Enter',key:'Enter'});await w(300)};await ent();
const lleva=(m)=>ev(`(async()=>{const {enCalle,recorrido}=await import('/src/calle.ts');const p=juego.jugador.grupo.position;let r=recorrido(p);for(let i=0;i<${m};i++){r+=1;const q=enCalle(r,0);p.x=q.x;p.z=q.z;await new Promise(f=>setTimeout(f,20))}})()`);
await lleva(41);await ev(`window.diario=[];window.t0=performance.now();{const v=juego.cuadrilla.voces;const g=v.soltar;v.soltar=function(...a){diario.push(((performance.now()-t0)/1000).toFixed(1)+' HABLA '+pensado.at(-1)?.dice);return g.apply(this,a)}}`);
for(let i=0;i<14;i++){await w(1000);if(i===3)await foto('ven_a.png');if(await ev(`juego.ella.saludo`)&&i>8)break}
// Se pone a su lado y se deja pegar.
await ev(`(()=>{const L=juego.cuadrilla.latigadora,J=juego.jugador;J.vida=22;const f=()=>{if(J.vida<=0)return;const p=J.grupo.position,q=L.grupo.position,d=Math.hypot(q.x-p.x,q.z-p.z);if(d>2&&J.estado==='libre'){p.x+=(q.x-p.x)/d*.06;p.z+=(q.z-p.z)/d*.06}requestAnimationFrame(f)};f()})()`);
for(let i=0;i<25;i++){await w(1000);if(await ev('juego.jugador.vida<=0'))break}
await ev(`diario.push(((performance.now()-t0)/1000).toFixed(1)+' cae él')`);for(let i=0;i<9;i++){await w(1000);if(await ev('juego.ella.gano'))break}await w(700);await foto('ven_b.png');
await ent();await w(500);await lleva(18);for(let i=0;i<14;i++){await w(1000);if(await ev(`juego.ella.saludo`))break}
console.log(await ev(`diario.join('\\n')+pensado.map((p,i)=>'\\n['+i+'] VE: '+p.ve+'\\n    '+p.hace+' ('+p.tono+') «'+p.dice+'»').join('')`))});
