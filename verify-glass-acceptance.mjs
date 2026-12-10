import assert from 'node:assert/strict';
import {createAI} from './server/ai.mjs';
const photo='data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(24)]).toString('base64');
for(const [appearance,state] of [['clara',0],['alterada',1],['muy_alterada',2]])for(const quality of ['suficiente','insuficiente']){
 const result={glassWithWater:true,appearance,quality,reason:'Vaso con agua y sedimentos.',color:'Marrón',turbidity:'Marcada',particles:'Visibles'};
 const ai=createAI({apiKey:'test',fetcher:async()=>new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}]}))});
 const approved=await ai.analyze(photo);assert.equal(approved.analysis.state,state);assert(approved.analysis.acceptable);assert.equal((await ai.ticket(approved.token,photo)).state,state);
}
const ai=createAI({apiKey:'test',fetcher:async()=>new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({glassWithWater:false,appearance:'clara',quality:'suficiente',reason:'Vaso vacío'})}]}]}))});
await assert.rejects(ai.analyze(photo),e=>e.status===422&&e.message.includes('No se identificó'));
console.log('PASS: glass with water accepts all three appearances regardless of photo-quality flag; no-glass is rejected.');
