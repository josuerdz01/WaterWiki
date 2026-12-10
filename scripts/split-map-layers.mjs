import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
const layers=JSON.parse(await readFile('src/map-layers.json','utf8'));
const directory='public/data/map-segments';await rm(directory,{recursive:true,force:true});await mkdir(directory,{recursive:true});
const catalog=[];
for(const layer of layers){
 const geo=JSON.parse(await readFile(`public${layer.url}`,'utf8')),groups=new Map();
 for(const feature of geo.features){
  const points=feature.geometry.coordinates.flat(feature.geometry.type==='MultiPolygon'?2:1);
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);const bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
  const key=`${Math.floor((bounds[0]+bounds[2])/2/.05)}_${Math.floor((bounds[1]+bounds[3])/2/.05)}`;
  if(!groups.has(key))groups.set(key,{features:[],bounds:[Infinity,Infinity,-Infinity,-Infinity]});
  const group=groups.get(key);group.features.push(feature);group.bounds=group.bounds.map((v,i)=>i<2?Math.min(v,bounds[i]):Math.max(v,bounds[i]));
 }
 for(const [key,group] of groups){const id=`${layer.id}-${key}`,url=`/data/map-segments/${id}.geojson`;await writeFile(`public${url}`,JSON.stringify({type:'FeatureCollection',features:group.features}));catalog.push({id,city:layer.id,url,bounds:group.bounds,count:group.features.length})}
}
await writeFile('src/map-segments.json',JSON.stringify(catalog));
console.log(JSON.stringify({segments:catalog.length,features:catalog.reduce((n,l)=>n+l.count,0)}));
