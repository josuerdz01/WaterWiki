import segments from '../map-segments.json' with {type:'json'};
export {segments};
export const intersects=(a,b)=>a[2]>=b[0]&&a[0]<=b[2]&&a[3]>=b[1]&&a[1]<=b[3];
const indexes=new Map();
function json(url){if(!indexes.has(url))indexes.set(url,fetch(url).then(r=>{if(!r.ok)throw Error('No pudimos cargar el catálogo del mapa.');return r.json()}).catch(error=>{indexes.delete(url);throw error}));return indexes.get(url)}
// Only a tiny national index loads first; state tile indexes follow the visible bounds.
export async function visibleSegments(bounds,zoom){
 const local=segments.filter(entry=>intersects(bounds,entry.bounds));
 if(zoom<11)return local;
 const states=(await json('/data/national/index.json')).filter(state=>intersects(bounds,state.bounds));
 const tiles=await Promise.all(states.map(state=>json(state.url)));
 return [...local,...tiles.flat().filter(entry=>intersects(bounds,entry.bounds))];
}
// Four downloads, bounded completed cache, and obsolete queued work skipped before fetch.
const cache=new Map(),pending=new Map(),queue=[];let running=0;
function drain(){while(running<4&&queue.length){const task=queue.shift(),{entry,resolve,reject,needed}=task;if(!needed.some(test=>test())){pending.delete(entry.id);reject(new DOMException('Vista fuera del mapa','AbortError'));continue}running++;fetch(entry.url).then(r=>{if(!r.ok)throw Error('No se pudo cargar este segmento del mapa');return r.json()}).then(data=>{cache.set(entry.id,data);while(cache.size>48)cache.delete(cache.keys().next().value);resolve(data)},reject).finally(()=>{pending.delete(entry.id);running--;drain()})}}
export function geometry(entry,{isNeeded=()=>true}={}){
 if(cache.has(entry.id)){const data=cache.get(entry.id);cache.delete(entry.id);cache.set(entry.id,data);return Promise.resolve(data)}
 if(pending.has(entry.id)){const task=pending.get(entry.id);task.needed.push(isNeeded);return task.promise}
 let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no}),task={entry,resolve,reject,promise,needed:[isNeeded]};pending.set(entry.id,task);queue.push(task);drain();return promise;
}
