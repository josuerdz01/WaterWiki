import {zones} from '../data';
import coverage from '../national-coverage.json' with {type:'json'};
export {coverage};
const ids=new Set(zones.map(z=>z.id)),pending=new Map(),loaded=new Set();
export function mergeNationalZones(rows){let changed=false;for(const z of rows){if(!z?.national||!Number.isSafeInteger(z.id)||ids.has(z.id))continue;ids.add(z.id);zones.push(z);changed=true}if(changed&&typeof window!=='undefined')window.dispatchEvent(new Event('waterwiki:zones'));return changed}
export function loadMunicipalityZones(city){
 if(!coverage[city]||loaded.has(city))return Promise.resolve();
 if(!pending.has(city))pending.set(city,fetch(`/data/national/catalog/${city}.json`).then(r=>{if(!r.ok)throw Error('No pudimos cargar las colonias de este municipio.');return r.json()}).then(rows=>{mergeNationalZones(rows);loaded.add(city)}).finally(()=>pending.delete(city)));
 return pending.get(city);
}
