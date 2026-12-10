import{CookingPot,Bath,Container,Truck,Waves,Droplets}from'lucide-react';
export const origins=[{value:'Llave de cocina',label:'Cocina',Icon:CookingPot},{value:'Llave de baño',label:'Baño',Icon:Bath},{value:'Cisterna o tinaco',label:'Cisterna / tinaco',Icon:Container},{value:'Pipa',label:'Pipa',Icon:Truck},{value:'Lavadero',label:'Lavadero',Icon:Waves},{value:'Pozo',label:'Pozo',Icon:Droplets}];
export function sampleOrigin(report){
 const specified=origins.find(o=>o.value===report.source||o.label===report.source);
 if(specified)return specified;
 if(!report.demo)return {value:report.source||'Sin especificar',label:report.source&&report.source!=='Escenario de prueba'?report.source:'Sin especificar',Icon:Droplets};
 // A repeatable simulated origin for legacy demo records without a source.
 const hash=Array.from(String(report.id)).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0);
 return origins[hash%origins.length];
}
