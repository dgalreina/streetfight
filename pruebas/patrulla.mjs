// Los soldados de la pérgola: se planta delante de uno, deja que lo vea y hace una foto por segundo de la alarma y la pelea en grupo, contando cómo está cada uno.
// node pruebas/patrulla.mjs CARPETA PUERTO   (con npm run dev en marcha)
import {abrir} from './base.mjs';
const [,,S,PU]=process.argv,w=ms=>new Promise(r=>setTimeout(r,ms));process.env.ESPERA??='90000';
await abrir(+PU,430,932,true,async({ev,foto})=>{
await ev(`document.querySelector('.portada')?.click();document.querySelector('.portada')?.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))`);await w(2000);
const estado=()=>ev(`(()=>{const J=juego,p=J.cuadrilla.patrulla;return JSON.stringify({vida:Math.round(J.jugador.vida),al:p.alerta,s:p.todos.map(e=>[e.estado,e.soldado?.gesto,e.vida,+e.sabe,+e.ve,+e.grupo.position.distanceTo(J.jugador.grupo.position).toFixed(1)])})})()`);
// Delante de uno, mirándose.
await ev(`(async()=>{const J=juego;J.cuadrilla.paseo.metros=1e9;const e=J.cuadrilla.patrulla.todos[0],g=e.grupo,r=g.rotation.y,p=J.jugador.grupo.position;p.set(g.position.x+Math.sin(r)*9,0,g.position.z+Math.cos(r)*9);J.jugador.grupo.rotation.y=r+Math.PI;J.camara.giro=r;J.camara.cortar()})()`);
for(let i=0;i<22;i++){await w(i<6?350:900);console.log(i,await estado());await foto('g'+String(i).padStart(2,'0')+'.png');await ev(`juego.jugador.vida<40&&juego.jugador.curar(999)`)}
});
