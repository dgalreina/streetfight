import {abrir} from './base.mjs';const w=ms=>new Promise(r=>setTimeout(r,ms));
await abrir(+process.argv[3],1000,620,false,async({ev,s,foto})=>{
await ev(`(()=>{window.pedidos=[];const f=window.fetch;window.fetch=function(u,o){try{pedidos.push(String(u.url??u).slice(0,80)+' '+String(o?.body??'').slice(0,160))}catch{}return f.apply(this,arguments)}})()`);
const est=()=>ev(`JSON.stringify({paseando:juego.cuadrilla.paseando,porVenir:juego.cuadrilla.porVenir,ella:juego.cuadrilla.latigadora.estado,yo:juego.jugador.estado,vida:juego.jugador.vida,final:document.querySelector('.final:not(.portada)').innerText.replace(/\\n+/g,' | '),clase:document.querySelector('.final:not(.portada)').className})`);
const pulsa=async(k)=>{await s('Input.dispatchKeyEvent',{type:'keyDown',code:k,key:k});await w(60);await s('Input.dispatchKeyEvent',{type:'keyUp',code:k,key:k})};
await w(700);await pulsa('Enter');await w(500);
const lleva=(m)=>ev(`(async()=>{const {enCalle,recorrido}=await import('/src/calle.ts');const p=juego.jugador.grupo.position;let r=recorrido(p);for(let i=0;i<${m};i++){r+=1;const q=enCalle(r,0);p.x=q.x;p.z=q.z;await new Promise(f=>setTimeout(f,25))}})()`);
await lleva(44);await w(500);await ev(`juego.jugador.vida=1`);
for(let i=0;i<25;i++){await w(1000);if(/"vida":0/.test(await est()))break}await w(2500);console.log('caído',await est());await foto('cae.png');
await pulsa('Enter');await w(1200);console.log('otra vez',await est());
console.log(await ev(`JSON.stringify(pedidos.filter(p=>!/\\.(ts|js|glb|jpg|png|wasm)/.test(p)))`));});
