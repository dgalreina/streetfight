import {abrir} from './base.mjs';const w=ms=>new Promise(r=>setTimeout(r,ms));
await abrir(+process.argv[3],1000,620,false,async({ev,s,foto})=>{
const est=()=>ev(`(()=>{const c=juego.cuadrilla,l=c.latigadora;return JSON.stringify({paseando:c.paseando,porVenir:c.porVenir,n:juego.enemigos.length,ella:l.estado,vida:l.vida,x:document.querySelector('.cuenta').textContent,cartel:document.querySelector('.cartel strong').textContent,final:document.querySelector('.final:not(.portada)').className})})()`);
const pulsa=async(k)=>{await s('Input.dispatchKeyEvent',{type:'keyDown',code:k,key:k});await w(60);await s('Input.dispatchKeyEvent',{type:'keyUp',code:k,key:k})};
await w(700);await pulsa('Enter');await w(800);console.log('inicio',await est());
const lleva=(m)=>ev(`(async()=>{const {enCalle,recorrido}=await import('/src/calle.ts');const p=juego.jugador.grupo.position;let r=recorrido(p);for(let i=0;i<${m};i++){r+=1;const q=enCalle(r,0);p.x=q.x;p.z=q.z;await new Promise(f=>setTimeout(f,25))}})()`);
await lleva(44);await w(600);console.log('aparece',await est());await foto('solo_a.png');
await ev(`juego.jugador.vidaMaxima=1e5;juego.jugador.vida=1e5`);await w(5000);console.log('pelea',await est());
await ev(`(()=>{const l=juego.cuadrilla.latigadora;const p=juego.jugador.grupo.position;l.golpear?0:0;l.vida=1})()`);
await ev(`(async()=>{for(let i=0;i<60&&juego.cuadrilla.latigadora.vida>0;i++){const l=juego.cuadrilla.latigadora,p=juego.jugador.grupo.position,q=l.grupo.position;p.x=q.x+Math.sin(l.grupo.rotation.y)*1.2;p.z=q.z+Math.cos(l.grupo.rotation.y)*1.2;juego.jugador.grupo.rotation.y=l.grupo.rotation.y+Math.PI;window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ',key:'j'}));window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyJ',key:'j'}));await new Promise(f=>setTimeout(f,250))}})()`);
console.log('tras pegar',await est());
if(!/"vida":0/.test(await est()))console.log('NO MUERE');
for(let i=0;i<14;i++){await w(1000);if(/"paseando":true/.test(await est()))break}console.log('sola',await est());await lleva(80);await w(1500);console.log('tras 80 m',await est());await foto('solo_b.png');
await ev(`document.querySelector('.engranaje').dispatchEvent(new PointerEvent('pointerup'))`);await w(300);await foto('solo_c.png');await ev(`document.querySelector('.ajustes .otra').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))`);await w(400);console.log('otra vez',await est());await lleva(18);await w(500);console.log('vuelve',await est())});
