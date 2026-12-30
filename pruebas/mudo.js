(()=>{const f=window.fetch;window.falsas=0;const pito=(hz,s)=>{const n=24000*s|0,b=new Uint8Array(44+2*n),v=new DataView(b.buffer),t=(o,x)=>[...x].forEach((c,i)=>b[o+i]=c.charCodeAt(0));t(0,'RIFF');v.setUint32(4,36+2*n,true);t(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,24000,true);v.setUint32(28,48000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);t(36,'data');v.setUint32(40,2*n,true);for(let i=0;i<n;i++)v.setInt16(44+2*i,8000*Math.sin(i*hz/3820),true);let r='';for(const c of b)r+=String.fromCharCode(c);return btoa(r)};
window.pensado=[];window.fetch=async(u,o)=>{if(!/api\/frases|jkepo/.test(String(u)))return f(u,o);window.falsas++;const e=JSON.parse(o.body);let ls;
if(window.CABEZA){const r=await f('/api/frases?muda',o);ls=(await r.text()).trim().split('\n').map(l=>JSON.parse(l))}else{await new Promise(r=>setTimeout(r,2500));ls=[{decide:{dice:'prueba',tono:'baja',hace:'atacar'}},{gasto:{dolares:0,eleven:0}}]}
const d=ls.find(l=>l.decide)?.decide;pensado.push({ve:e.ve,...d});if(d?.dice){await new Promise(r=>setTimeout(r,700));ls.splice(1,0,{audio:pito(330,Math.max(1,d.dice.length/15))})}
return new Response(ls.map(l=>JSON.stringify(l)).join('\n')+'\n')}})()
;try{localStorage.removeItem('streetfight-ciudad-a-medias')}catch{}

;window.sinIntro=!window.conIntro
