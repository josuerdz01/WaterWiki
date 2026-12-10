import {zones} from '../src/data.js';
const cities=new Map(),registered=new Set(zones.map(z=>z.id));
// Resolve only the requested municipality on the server, too.
export async function ensureNationalCity(city,load){
 if(!/^mx-\d{5}$/.test(city||''))return;
 if(!cities.has(city)){const task=load(city).then(rows=>{for(const z of rows)if(!registered.has(z.id)){zones.push(z);registered.add(z.id)}}).catch(error=>{cities.delete(city);throw error});cities.set(city,task)}
 await cities.get(city);
}
export async function ensureNationalZone(id,load){if(!Number.isSafeInteger(id)||id<10000000000000)return;const source=String(id-10000000000000).padStart(13,'0');await ensureNationalCity('mx-'+source.slice(0,5),load)}
