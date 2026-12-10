import assert from 'node:assert/strict';
import {mkdtemp,rm,access} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {initialReports,gdlDemoReports,gdlCoverage60Zones,seedSentinel} from './server/demo-reports.mjs';
import {canonicalReport,zones} from './src/data.js';
import {reportView} from './server/report-view.mjs';
import {openReports} from './server/sqlite.mjs';
const gdl=zones.filter(z=>z.city==='gdl'),records=gdlDemoReports.map(canonicalReport),covered=new Set(records.map(r=>r.zone));
assert.equal(gdl.length,2335);assert.equal(covered.size,1401);assert.equal(gdlCoverage60Zones.length,1401);assert.equal(new Set(gdlCoverage60Zones.map(z=>z.municipality)).size,9);assert.equal(initialReports.at(-1).id,seedSentinel);
assert.equal(new Set(initialReports.map(r=>r.id)).size,initialReports.length);
for(const r of records){assert(r.demo);assert([0,1,2].includes(r.state));assert(Number.isFinite(Date.parse(r.date)));assert.match(r.photo,/^\/demo\/user\/agua-\d\d\.jpeg$/)}
for(const photo of new Set(records.map(r=>r.photo)))await access('public'+photo);
const index=reportView(initialReports.map(canonicalReport),{city:'gdl',index:true});assert.equal(new Set(index.map(r=>r.zone)).size,1401);assert(!index.some(r=>'note' in r||'analysis' in r||'photoCredit' in r));assert(index.filter(r=>r.photo).length<=1401);const detail=reportView(initialReports.map(canonicalReport),{city:'gdl',zone:100});assert(detail.length>0);assert(detail.every(r=>r.zone===100&&r.photo&&r.note));assert(reportView(initialReports,{city:'mty',index:true}).every(r=>!covered.has(r.zone)));
const directory=await mkdtemp(join(tmpdir(),'waterwiki-coverage60-'));try{let db=await openReports(directory,initialReports);const before=db.all().length;const real={id:'real-preserved-coverage-test',zone:100,date:'2026-10-29T12:00:00Z',state:0,demo:false,note:'Keep this observation'};db.add(real);db.close();db=await openReports(directory,initialReports);assert.equal(db.all().length,before+1);assert.deepEqual(db.all().find(r=>r.id===real.id),real);assert.equal(new Set(db.all().filter(r=>r.demo&&covered.has(r.zone)).map(r=>r.zone)).size,1401);db.close()}finally{await rm(directory,{recursive:true,force:true})}
console.log('PASS: exact 60% coverage in 9 municipalities, valid image fixtures, lazy metadata/detail contracts, idempotent seeding and real-report preservation.');
