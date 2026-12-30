import {abrir} from './base.mjs';
await abrir(+process.argv[3],393,793,true,async({ev,s})=>{
await ev(`juego.renderer.setAnimationLoop(null)`);await s('Profiler.enable');await s('Profiler.start');
console.log(await ev(`(async()=>{const m=await import('/src/ciudad.ts');const t=performance.now();await m.crearCiudad(juego.renderer);return performance.now()-t})()`));
const {profile:p}=await s('Profiler.stop');const dt=p.timeDeltas,own=new Map();p.samples.forEach((id,i)=>own.set(id,(own.get(id)??0)+dt[i]/1000));
const f={};for(const n of p.nodes){const k=n.callFrame.functionName+' '+n.callFrame.url.split('/').pop().split('?')[0]+':'+n.callFrame.lineNumber;f[k]=(f[k]??0)+(own.get(n.id)??0)}
console.log(Object.entries(f).sort((a,b)=>b[1]-a[1]).slice(0,22).map(([k,v])=>Math.round(v)+' '+k).join('\n'))
const {bloques}=await ev(`(async()=>{const {bloques}=await import('/src/obstaculos.ts');return {bloques:bloques.map(b=>({x:(b.x0+b.x1)/2,z:(b.z0+b.z1)/2,w:b.x1-b.x0,f:b.z1-b.z0,h:b.y1,m:!!b.mueble})).filter(b=>Math.hypot(b.x-40.1,b.z+50.7)<2.6)}})()`);console.log(JSON.stringify(bloques))});
