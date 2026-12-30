// Lo que cuesta dibujar con cada estela en pantalla. node cuesta.mjs CARPETA PUERTO ; URLJ
import {abrir} from './base.mjs';
await abrir(+process.argv[3],+(process.env.AN??1920),+(process.env.AL??1080),false,async({ev})=>{console.log(await ev(`(async()=>{const J=juego,R=J.renderer,E=J.escena,c=J.camara.camara,q=R.backend.device.queue;R.setAnimationLoop(null);
const p=J.jugador.grupo.position;J.camara.actualizar(p,0,undefined,undefined,J.jugador.marcha);J.seguir(p,c);
const mide=async()=>{const a=[];for(let k=0;k<9;k++){const s=performance.now();for(let i=0;i<8;i++)R.render(E,c);await q.onSubmittedWorkDone();a.push((performance.now()-s)/8)}return +a.sort((x,y)=>x-y)[4].toFixed(2)};
const e=J.combate.miEstela,V=p.constructor,barre=g=>{e.lucir(g);for(let i=0;i<16;i++){const a=c.rotation.y+i*.2;const o=new V(p.x,p.y+1.1,p.z),d=new V(p.x+Math.sin(a)*1.9,p.y+1.1,p.z+Math.cos(a)*1.9);e.actualizar(true,o,d,.016)}};
await mide();const nada=await mide();barre(.3);await mide();const cristal=await mide();e.borrar();barre(1);J.efectos.chocar(new V(p.x,p.y+1.4,p.z),new V(0,1,0));J.efectos.actualizar(c,.03,0);await mide();const fuego=await mide();return JSON.stringify({nada,cristal,fuego_y_chispas:fuego})})()`))});
