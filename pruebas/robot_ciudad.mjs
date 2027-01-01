// El soldado robot en la ciudad, con su luz y su lluvia y la cámara del juego, al lado del protagonista. No entra en la partida: se cuelga en la escena desde aquí.
// node pruebas/robot_ciudad.mjs CARPETA PUERTO 'nombre:delante:lado:giro[:postura[:metro de la calle]]' ["&ligera"]   (en vertical; ANCHA=1, apaisada)
// `giro`: 0, mirándolo a él; 180, de espaldas. `postura`: entero, agachado, roto. Con CUANTOS=5, los demás detrás. Con MIDE=1, fps y programas con él y sin él.
import {abrir} from './base.mjs';
const [,,S,PU,QUE,MAS='']=process.argv,w=ms=>new Promise(r=>setTimeout(r,ms));process.env.URLJ='http://localhost:5287/?'+MAS.replace(/^&/,'');process.env.ESPERA??='90000';
const [an,al]=process.env.ANCHA?[1280,720]:[430,932];
await abrir(+PU,an,al,!process.env.ANCHA,async({ev,foto})=>{
await ev(`document.querySelector('.portada')?.click();document.querySelector('.portada')?.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))`);await w(1500);
const lee=()=>ev(`(()=>{const R=juego.renderer,p=R._pipelines?.programs,i=R.info.render;return JSON.stringify({programas:p?[p.vertex.size,p.fragment.size]:null,dibujos:i.drawCalls,tris:i.triangles})})()`);
const ritmo=()=>ev(`(async()=>{const f=[];await new Promise(r=>{let n=0;(function g(t){f.push(t);++n<150?requestAnimationFrame(g):r()})(performance.now())});const d=f.slice(30).map((t,i)=>t-f[i+29]).sort((a,b)=>a-b);return (d[d.length>>1]).toFixed(1)+' ms de mediana, p95 '+(d[d.length*.95|0]).toFixed(1)})()`);
if(process.env.MIDE)console.log('sin él',await lee(),await ritmo());
await ev(`(async()=>{const M=await import('/src/robot.ts');const J=juego;for(const [id,e] of [['barra','progress'],...'tanto detalle reloj ahora avisos registro mensaje tecnico otra-vez reintentar sin-el fallo carga'.split(' ').map(x=>[x,'i'])])if(!document.getElementById(id)){const x=document.createElement(e);x.id=id;x.className='de-prueba';x.style.display='none';document.body.append(x)}const {abrirModelo}=await import('/src/modelos.ts?otra');const m=await M.montarRobot(await (await fetch('/'+M.ROBOT)).arrayBuffer(),abrirModelo);window.robots=Array.from({length:${+(process.env.CUANTOS??1)}},()=>{const r=new M.Robot(m);J.escena.add(r,r.sueltos);r.visible=false;return r});document.querySelectorAll('.de-prueba').forEach(x=>x.remove())})()`);
for(const q of QUE.split(',')){const [nom,de='3',la='0.9',gi='0',po='entero',me='']=q.split(':');
await ev(`(async()=>{const J=juego,c=J.camara.camara,{enCalle}=await import('/src/calle.ts');${me?`{const p=enCalle(${me},0);J.jugador.grupo.position.x=p.x;J.jugador.grupo.position.z=p.z}`:''}})()`);await w(1800);
await ev(`(()=>{const J=juego,c=J.camara.camara,V=c.position.constructor,f=c.getWorldDirection(new V()).setY(0).normalize(),d=new V(-f.z,0,f.x),p=J.jugador.grupo.position;
robots.forEach((r,i)=>{r.visible=true;r.recomponer();r.position.copy(p).addScaledVector(f,${de}+i*1.3).addScaledVector(d,${la}*(i%2?-1:1)+(i>2?.5:0));r.rotation.y=Math.atan2(-f.x,-f.z)+${gi}*Math.PI/180;
if('${po}'==='agachado'){const pies=['i','d'].map(l=>[l,r.sitio('pie_'+l,new V())]);r.huesos.get('pelvis').position.y-=.3;for(const [l,t] of pies)r.pisar(l,t,l==='i'?.17:-.17)}
if('${po}'==='roto'){r.updateMatrixWorld(true);for(const k of ['brazo_i','placa_pecho','placa_muslo_d','placa_casco'])r.romper(k,new V(d.x*1.5,1.5,d.z*1.5),new V(3,2,4));for(let k=0;k<150;k++)r.caer(1/60,()=>p.y)}})})()`);
await w(900);await foto(nom+'.png');}
if(process.env.MIDE)console.log('con',await ev('robots.length'),await lee(),await ritmo());
});
