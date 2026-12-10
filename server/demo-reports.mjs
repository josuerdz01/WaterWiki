import {zones,labels,canonicalReport} from '../src/data.js';
import {gdlColonias} from '../src/gdl-colonias.js';
// Reused user-supplied images are explicit UI fixtures, never lab data or AI results.
const imageStates=[1,2,2,2,0,0,2,0,2,0,1,2,0,0,0,1,1,2,0,2,4,2,2,1,2];
const latestImages=[6,1,9,16,13,21,15];
const centralDemoReports=Array.from({length:7},(_,zoneIndex)=>Array.from({length:60},(_,i)=>{
  let imageNumber=i===0?latestImages[zoneIndex]:((i+zoneIndex*7)%25)+1;
  if(imageStates[imageNumber-1]===4)imageNumber=6;
  const state=imageStates[imageNumber-1],zone=zoneIndex===1?100:100+zoneIndex;
  const datePart=new Date(Date.UTC(2026,9,28)-Math.floor(i/2)*86400000).toISOString().slice(0,10);
  const hour=String(9+(i%2)*7).padStart(2,'0'),minute=String((i*7+zoneIndex*3)%60).padStart(2,'0');
  return {id:`demo-gdl-v2-${100+zoneIndex}-${i}`,zone,state,date:`${datePart}T${hour}:${minute}:00-06:00`,note:`Escenario ficticio de apariencia ${labels[state].toLowerCase()}. Imagen reutilizada para probar el histórico; no corresponde a una muestra tomada en esta colonia.`,demo:true,source:'Escenario de prueba',photo:`/demo/user/agua-${String(imageNumber).padStart(2,'0')}.jpeg`,photoCredit:'Imagen proporcionada para la demo',photoSource:'/demo/user/SOURCES.md'};
})).flat();
// Select geographically separated neighborhoods in every AMG municipality.
const covered=new Set(centralDemoReports.map(r=>r.zone));
export const extendedDemoZones=[...new Set(gdlColonias.map(z=>z.municipality))].flatMap(municipality=>{
 const candidates=gdlColonias.filter(z=>z.municipality===municipality&&!covered.has(z.id));if(!candidates.length)return [];
 const lat=candidates.reduce((n,z)=>n+z.lat,0)/candidates.length,lng=candidates.reduce((n,z)=>n+z.lng,0)/candidates.length;
 const distance=(a,b)=>(a.lat-b.lat)**2+(a.lng-b.lng)**2;
 const picked=[candidates.reduce((best,z)=>distance(z,{lat,lng})<distance(best,{lat,lng})?z:best)];
 while(picked.length<Math.min(4,candidates.length)){const rest=candidates.filter(z=>!picked.includes(z));picked.push(rest.reduce((best,z)=>Math.min(...picked.map(p=>distance(z,p)))>Math.min(...picked.map(p=>distance(best,p)))?z:best))}return picked;
});
const extendedDemoReports=extendedDemoZones.flatMap((zone,k)=>Array.from({length:8},(_,i)=>{
 let imageNumber=((k*3+i*7)%25)+1;if(imageStates[imageNumber-1]===4)imageNumber=6;
 const state=imageStates[imageNumber-1],datePart=new Date(Date.UTC(2026,9,28)-i*3*86400000).toISOString().slice(0,10);
 return {id:`demo-gdl-coverage-v1-${zone.id}-${i}`,zone:zone.id,state,date:`${datePart}T${String(9+k%8).padStart(2,'0')}:20:00-06:00`,demo:true,note:'Escenario ficticio para verificar cobertura territorial e histórico.',source:'Escenario de prueba',photo:`/demo/user/agua-${String(imageNumber).padStart(2,'0')}.jpeg`,photoCredit:'Imagen proporcionada para la demo',photoSource:'/demo/user/SOURCES.md'};
}));
// Stable, municipality-balanced coverage: exactly 60% of the 2,335 AMG polygons.
const targetCoverage=Math.round(gdlColonias.length*.6);
const priorReports=[...centralDemoReports,...extendedDemoReports];
const priorZones=new Set(priorReports.map(r=>canonicalReport(r).zone));
const hash=value=>{let h=2166136261;for(const char of String(value))h=Math.imul(h^char.charCodeAt(0),16777619);return h>>>0};
const groups=[...new Set(gdlColonias.map(z=>z.municipality))].map(name=>{const rows=gdlColonias.filter(z=>z.municipality===name);return {name,rows,target:Math.floor(rows.length*.6),fraction:rows.length*.6%1}});
let remainder=targetCoverage-groups.reduce((n,g)=>n+g.target,0);for(const group of [...groups].sort((a,b)=>b.fraction-a.fraction||a.name.localeCompare(b.name)))if(remainder-->0)group.target++;
export const gdlCoverage60Zones=groups.flatMap(group=>{const selected=group.rows.filter(z=>priorZones.has(z.id));const rest=group.rows.filter(z=>!priorZones.has(z.id)).sort((a,b)=>hash(a.sourceId??a.id)-hash(b.sourceId??b.id)||a.id-b.id);return [...selected,...rest.slice(0,Math.max(0,group.target-selected.length))]});
const sampleOrigins=['Llave de cocina','Llave de baño','Cisterna o tinaco','Pipa','Lavadero','Pozo'];
export const gdlCoverage60Reports=gdlCoverage60Zones.flatMap((zone,k)=>Array.from({length:4},(_,i)=>{let imageNumber=((hash(zone.id)+i*7)%25)+1;if(imageStates[imageNumber-1]===4)imageNumber=6;const datePart=new Date(Date.UTC(2026,9,29)-i*7*86400000).toISOString().slice(0,10);return {id:`demo-gdl-coverage60-v1-${zone.id}-${i}`,zone:zone.id,state:imageStates[imageNumber-1],date:`${datePart}T${String(9+k%8).padStart(2,'0')}:30:00-06:00`,demo:true,note:'Escenario ficticio: imagen reutilizada y origen simulado. No representa las condiciones reales del agua de esta colonia.',source:sampleOrigins[(k+i)%sampleOrigins.length],photo:`/demo/user/agua-${String(imageNumber).padStart(2,'0')}.jpeg`,photoCredit:'Imagen proporcionada para la demo',photoSource:'/demo/user/SOURCES.md'}}));
export const gdlDemoReports=[...priorReports,...gdlCoverage60Reports];
export const seedSentinel=gdlCoverage60Reports.at(-1).id;

export const metropolitanDemoZones=['mty','cdmx'].flatMap(city=>[...new Set(zones.filter(z=>z.city===city).map(z=>z.municipality))].flatMap(m=>{const candidates=zones.filter(z=>z.city===city&&z.municipality===m&&!/^\d+$/.test(z.name)&&!/sin nombre/i.test(z.name));return [0,.25,.5,.75].map(t=>candidates[Math.min(candidates.length-1,Math.floor(t*candidates.length))])}));
export const metropolitanDemoReports=['mty','cdmx'].flatMap(city=>metropolitanDemoZones.filter(z=>z.city===city).flatMap((zone,k)=>Array.from({length:8},(_,i)=>{
 let imageNumber=((k*5+i*3)%25)+1;if(imageStates[imageNumber-1]===4)imageNumber=6;const state=imageStates[imageNumber-1];const datePart=new Date(Date.UTC(2026,9,28)-i*3*86400000).toISOString().slice(0,10);
 return {id:`demo-${city}-polygons-v3-${zone.id}-${i}`,zone:zone.id,state,date:`${datePart}T${String(10+k%7).padStart(2,'0')}:30:00-06:00`,demo:true,note:'Escenario ficticio para verificar cobertura e histórico.',source:'Escenario de prueba',photo:`/demo/user/agua-${String(imageNumber).padStart(2,'0')}.jpeg`,photoCredit:'Imagen proporcionada para la demo',photoSource:'/demo/user/SOURCES.md'};
})));
export const initialReports=[...metropolitanDemoReports,...gdlDemoReports];

