import {mergeNationalZones} from './nationalZones';
// Resolve containment locally: precise coordinates never leave the browser.
import {visibleSegments,geometry} from './mapGeometry';
const ringContains=([x,y],ring)=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside}return inside};
const polygonContains=(point,rings)=>ringContains(point,rings[0])&&!rings.slice(1).some(r=>ringContains(point,r));
export async function locateColony(coords,municipality){
 if(coords.accuracy>150)return null;
 const entries=await visibleSegments([coords.longitude,coords.latitude,coords.longitude,coords.latitude],15);
 let layers;try{layers=await Promise.all(entries.map(geometry))}catch{return null}
 const layer={features:layers.flatMap(l=>l.features)};
 const point=[coords.longitude,coords.latitude];
 const found=layer.features.filter(f=>f.geometry.type==='Polygon'?polygonContains(point,f.geometry.coordinates):f.geometry.type==='MultiPolygon'&&f.geometry.coordinates.some(p=>polygonContains(point,p)));
 if(found.length===1){if(found[0].properties.zone)mergeNationalZones([found[0].properties.zone]);return Number(found[0].properties.zoneId)}return null;
}
