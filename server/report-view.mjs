import {zones} from '../src/data.js';
import {externalDemoReport,isDemoCdnPhoto} from '../src/lib/demoImages.js';
export function reportView(rows,{city,zone,index=false}={}){
 const ids=city?new Set(zones.filter(z=>z.city===city).map(z=>z.id)):null;
 const selected=rows.filter(r=>(!ids||ids.has(r.zone))&&(!zone||r.zone===Number(zone)));
 const delivered=selected.map(externalDemoReport);
 if(!index)return delivered;
 const latest=new Map();for(const r of delivered)if(!latest.has(r.zone)||Date.parse(r.date)>Date.parse(latest.get(r.zone).date))latest.set(r.zone,r);
 return delivered.map(r=>({id:r.id,zone:r.zone,state:r.state,date:r.date,demo:!!r.demo,...(latest.get(r.zone)?.id===r.id&&typeof r.photo==='string'&&(r.photo.startsWith('/')||isDemoCdnPhoto(r.photo))?{photo:r.photo}:{} )}));
}
export const reportQuery=url=>({city:url.searchParams.get('city')||undefined,zone:url.searchParams.get('zone')||undefined,index:url.searchParams.get('view')==='index'});
