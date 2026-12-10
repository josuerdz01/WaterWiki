import {mtyColonias} from './mty-colonias.js';
import {cdmxColonias} from './cdmx-colonias.js';
import metroZoneAliases from './metro-zone-aliases.json' with {type:'json'};
import municipalities from './mexico-municipalities.json' with {type:'json'};
import {gdlColonias} from './gdl-colonias.js';
const mtyNames=new Set(['Abasolo','Apodaca','Cadereyta Jiménez','El Carmen','Ciénega de Flores','García','San Pedro Garza García','General Escobedo','General Zuazua','Guadalupe','Juárez','Monterrey','Pesquería','Salinas Victoria','San Nicolás de los Garza','Hidalgo','Santa Catarina','Santiago']);
export const metroMunicipalities={mty:municipalities.filter(m=>m.stateCode==='19'&&mtyNames.has(m.name)),cdmx:municipalities.filter(m=>m.stateCode==='09')};
export const metroForMunicipality=code=>Object.entries(metroMunicipalities).find(([,rows])=>rows.some(m=>m.code===code))?.[0];
const metroBounds=id=>{const rows=metroMunicipalities[id];return [Math.min(...rows.map(m=>m.bounds[0])),Math.min(...rows.map(m=>m.bounds[1])),Math.max(...rows.map(m=>m.bounds[2])),Math.max(...rows.map(m=>m.bounds[3]))]};
export const cities = [
  {id:'gdl',name:'Guadalajara metropolitana',region:'Jalisco',center:{lat:20.6736,lng:-103.3618},zoom:11},
  {id:'cdmx',name:'Ciudad de México',region:'Ciudad de México',center:{lat:19.417,lng:-99.151},zoom:10,bounds:metroBounds('cdmx')},
  {id:'mty',name:'Monterrey metropolitano',region:'Nuevo León',center:{lat:25.675,lng:-100.322},zoom:10,bounds:metroBounds('mty')},
  ...municipalities.map(m=>({id:'mx-'+m.code,name:m.name,region:m.state,center:{lat:m.lat,lng:m.lng},zoom:11,municipalityCode:m.code,bounds:m.bounds})),
];
// These positions identify approximate neighborhood centers, never administrative boundaries.
const cdmx=[['Roma Norte',19.419,-99.162,0],['Juárez',19.427,-99.163,1],['Condesa',19.413,-99.174,0],['Hipódromo',19.406,-99.169,1],['Roma Sur',19.406,-99.159,2],['Doctores',19.414,-99.145,2],['Obrera',19.407,-99.139,1],['Centro',19.432,-99.134,1],['San Rafael',19.439,-99.163,0],['Santa María la Ribera',19.448,-99.156,3],['Tabacalera',19.436,-99.154,3],['Escandón',19.4,-99.182,3],['Del Valle Norte',19.391,-99.164,0],['Buenos Aires',19.402,-99.144,3],['Tránsito',19.419,-99.129,3]];
const mty=[['Centro',25.671,-100.31],['Obispado',25.677,-100.346],['Mitras Centro',25.702,-100.353],['Roma',25.645,-100.3],['Del Valle',25.653,-100.371]];
function toZones(rows,city,offset){return rows.map(([name,lat,lng,state=3],i)=>({id:offset+i,name,city,lat,lng,state,municipality:city==='mty'?(name==='Del Valle'?'San Pedro Garza García':'Monterrey'):city==='cdmx'?(name==='Del Valle Norte'?'Benito Juárez':name==='Escandón'?'Miguel Hidalgo':'Cuauhtémoc'):undefined}))}
export const zones=[...cdmxColonias,...gdlColonias,...mtyColonias,...municipalities.map(m=>({id:1000000+Number(m.code),name:m.name,city:'mx-'+m.code,municipality:m.name,region:m.state,lat:m.lat,lng:m.lng,municipal:true}))];
export const labels=['Clara','Cambios leves','Cambios marcados','Sin aportes','No evaluable'];
export const colors=['#8cddc3','#e9cc7c','#dc9489','#777b80','#b5a1d5'];
// Lafayette belongs to Americana in this source. Keep prior stored reports accessible.
export const canonicalReport=r=>r.zone===101?{...r,zone:100}:metroZoneAliases[r.zone]!==undefined?{...r,zone:metroZoneAliases[r.zone]}:r;
export const firstMetroZone=code=>{const m=municipalities.find(m=>m.code===code),city=metroForMunicipality(code);return zones.find(z=>z.city===city&&z.municipality===m?.name&&!/^\d+$/.test(z.name))?.id};
export const normalizeSearch=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const matchesColonia=(zone,query)=>normalizeSearch(`${zone.name} ${zone.municipality||''}`).includes(normalizeSearch(query.trim()));
