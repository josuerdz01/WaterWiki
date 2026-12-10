import {readFile,stat} from 'node:fs/promises';
import assert from 'node:assert/strict';
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const source=await read('public/data/national/source.json'),states=await read('public/data/national/index.json'),coverage=await read('src/national-coverage.json');
const ids=new Set(),perCity=new Map();let count=0,bytes=0;
for(const state of states){const entries=await read('public'+state.url);for(const entry of entries){const data=await read('public'+entry.url);bytes+=(await stat('public'+entry.url)).size;assert.equal(data.features.length,entry.count);assert(entry.count<=120);for(const f of data.features){assert(!ids.has(f.properties.zoneId));ids.add(f.properties.zoneId);const z=f.properties.zone;assert.equal(z.id,f.properties.zoneId);assert(Number.isSafeInteger(z.id));assert(['Polygon','MultiPolygon'].includes(f.geometry.type));assert(z.lng>=entry.bounds[0]-.000001&&z.lng<=entry.bounds[2]+.000001&&z.lat>=entry.bounds[1]-.000001&&z.lat<=entry.bounds[3]+.000001);if(!perCity.has(z.city))perCity.set(z.city,new Set());perCity.get(z.city).add(z.id);count++}}}
assert.equal(count,source.importedPolygons);assert.equal(perCity.size,source.municipalities);
for(const [city,expected] of Object.entries(coverage)){const rows=await read(`public/data/national/catalog/${city}.json`);assert.equal(rows.length,expected);assert.equal(rows.length,perCity.get(city).size);for(const z of rows)assert(perCity.get(city).has(z.id))}
assert.equal(source.exceptions.length,0);
console.log(JSON.stringify({polygons:count,municipalities:perCity.size,stateIndexes:states.length,tiles:source.segments,maxFeaturesPerTile:120,geometryBytes:bytes,exceptions:0}));
