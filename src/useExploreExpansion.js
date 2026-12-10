import {useEffect} from 'react';
import useMapScrollSnap from './useMapScrollSnap';

export default function useExploreExpansion(section,hasTimeline,desktop){
 useMapScrollSnap(section);
 useEffect(()=>{
  if(section!=='map')return;
  const workspace=document.querySelector('.explore-workspace');
  if(!workspace)return;
  const media=matchMedia('(min-width:701px)');
  let frame;
  const update=()=>{
   const timeline=workspace.querySelector('.unified-map-timeline');
   workspace.style.setProperty('--map-timeline-height',`${media.matches&&timeline?timeline.getBoundingClientRect().height:0}px`);
   const top=workspace.getBoundingClientRect().top;
   workspace.style.setProperty('--explore-viewport-offset',`${media.matches?Math.max(0,top):0}px`);
   const progress=Math.max(0,Math.min(1,((media.matches?300:180)-top)/(media.matches?300:180)));
   if(!media.matches)workspace.style.setProperty('--mobile-gutter',getComputedStyle(workspace.parentElement).paddingLeft);
   workspace.style.setProperty('--explore-expansion',progress.toFixed(4));

   workspace.classList.toggle('is-expanded',progress>=.99);
   const remaining=document.documentElement.scrollHeight-innerHeight-scrollY;
   workspace.classList.toggle('show-bottom-timeline',media.matches&&remaining<=Math.min(120,innerHeight*.15));
   workspace.classList.toggle('show-panel-brand',media.matches&&top<=1);
   const coverage=workspace.querySelector('.coverage-note');if(media.matches&&coverage)workspace.style.setProperty('--explore-list-top',`${coverage.offsetTop+coverage.offsetHeight+8}px`);
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update)};
  const timeline=workspace.querySelector('.unified-map-timeline');const observer=new ResizeObserver(update);if(timeline)observer.observe(timeline);const coverage=workspace.querySelector('.coverage-note');if(coverage)observer.observe(coverage);
  update();addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule);
  return()=>{observer.disconnect();cancelAnimationFrame(frame);removeEventListener('scroll',schedule);removeEventListener('resize',schedule)};
 },[section,hasTimeline,desktop]);
}
