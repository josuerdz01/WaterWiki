import {cities,zones,metroForMunicipality} from '../src/data.js';
import {ApiError} from './ai.mjs';
export const zoneTable='CREATE TABLE IF NOT EXISTS community_zones(id INTEGER PRIMARY KEY AUTOINCREMENT, place_id TEXT NOT NULL UNIQUE, data TEXT NOT NULL)';
export function mergeZones(rows){for(const z of rows){const old=zones.find(x=>x.id===z.id);if(old)Object.assign(old,z);else zones.push(z)}return rows}
export function validateZone(body){
 const city=cities.find(c=>c.id===body.city),name=String(body.name||'').trim(),placeId=String(body.placeId||'');
 if(!city||name.length<2||name.length>120||!/^[A-Za-z0-9_-]{10,256}$/.test(placeId)||!Number.isFinite(body.lat)||!Number.isFinite(body.lng))throw new ApiError(400,'Selecciona una colonia válida del mapa.');
 const bounds=city.bounds;if(bounds){const [w,s,e,n]=bounds;if(body.lng<w-.02||body.lng>e+.02||body.lat<s-.02||body.lat>n+.02)throw new ApiError(400,'La ubicación no corresponde al municipio seleccionado.');}
 else if(Math.abs(body.lat-city.center.lat)>1||Math.abs(body.lng-city.center.lng)>1)throw new ApiError(400,'La ubicación no corresponde a la ciudad seleccionada.');
 return {city:city.id,name,municipality:String(body.municipality||city.name).trim().slice(0,120),lat:body.lat,lng:body.lng,placeId,dynamic:true,geometryType:'point',coordinateExpiresAt:Date.now()+29*86400000,state:3};
}
export function publicZone(row){const z=JSON.parse(row.data);z.city=metroForMunicipality(z.city.replace(/^mx-/,''))||z.city;const id=2000000000+Number(row.id);if(z.coordinateExpiresAt<Date.now()){const city=cities.find(c=>c.id===z.city);z.lat=city?.center.lat;z.lng=city?.center.lng;z.needsLocationRefresh=true}return {...z,id}}
