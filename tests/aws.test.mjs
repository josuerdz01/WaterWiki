import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../server/aws/app.mjs';
import {createStorage} from '../server/aws/storage.mjs';
import {ApiError} from '../server/ai.mjs';
import {readFileSync} from 'node:fs';

const photo = 'data:image/png;base64,' + Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), Buffer.alloc(24)]).toString('base64');
const config = {publicOrigin: 'https://water.example', mapsConfigured: true, dailyAiLimit: 100};
function memory() {
  const tickets = new Map(), reports = new Map(), photos = new Map(), counters = new Map(), community = new Map();
  return {tickets, reports, photos,
    check: async () => {}, apiKey: async () => 'mock-key',
    zones: async () => [...community.values()],
    registerZone: async zone => { const previous = community.get(zone.placeId); const saved = {...zone, id: previous?.id || 2000000001 + community.size}; community.set(zone.placeId, saved); return saved; },
    list: async () => [...reports.values()].map(r => r.report),
    report: async id => reports.get(id), ticket: async token => tickets.get(token),
    putTicket: async (token, hash, analysis, expiresAt) => tickets.set(token, {hash, analysis, expiresAt}),
    save: async (report, token, hash, now) => {
      const ticket = tickets.get(token);
      if (!ticket || ticket.expiresAt <= now || ticket.hash !== hash || reports.has(report.id)) throw new ApiError(422, 'Used ticket');
      reports.set(report.id, {report, photoHash: hash}); tickets.delete(token);
    },
    rate: async limits => {
      if (limits.some(l => (counters.get(l.id) || 0) >= l.count)) throw new ApiError(429, 'Rate limit');
      for (const l of limits) counters.set(l.id, (counters.get(l.id) || 0) + 1);
    },
    putPhoto: async (id, bytes, type) => photos.set(id, {bytes, type}),
    deletePhoto: async id => photos.delete(id), photo: async id => photos.get(id),
  };
}
const aiFactory = ({apiKey}) => ({configured: !!apiKey, consume() {},
  analyze: async () => {if (!apiKey) throw new ApiError(503, 'Missing key');return {token: crypto.randomUUID(), analysis: {acceptable: true, state: 1, model: 'mock', promptVersion: 'test'}};},
  chat: async ({context}) => ({answer: 'mock', context}),
  summarize: async () => ({text: 'Sólo registros aportados, sin inferir potabilidad.', model: 'mock'}),
});
async function fixture(t, options = {}) {
  const storage = options.storage || memory();
  const app = createApp({storage, config: {...config, ...options.config}, aiFactory, logger: {error() {}}, loadCatalog: options.loadCatalog});
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise(resolve => {server.close(resolve); server.closeAllConnections();}));
  const url = `http://127.0.0.1:${server.address().port}`;
  const call = (path, body, headers = {}) => fetch(url + path, body === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json', Origin: config.publicOrigin, ...headers}, body: JSON.stringify(body)});
  return {storage, call, analyze: async () => (await (await call('/api/analyze', {photo})).json()).token};
}
test('new AWS installation is empty and health reflects its configuration', async t => {
  const f = await fixture(t);
  assert.deepEqual(await (await f.call('/api/reports')).json(), []);
  assert.equal((await f.call('/api/health')).status, 200);
  const missing = await fixture(t, {config: {mapsConfigured: false}});
  assert.equal((await missing.call('/api/health')).status, 503);
});
test('analysis persists a photo-bound ticket and report uses server classification', async t => {
  const f = await fixture(t), token = await f.analyze();
  const result = await f.call('/api/reports', {zone: 100, confirmed: true, photo, analysisToken: token, state: 0, demo: true, note: 'n'.repeat(800)});
  assert.equal(result.status, 201); const report = await result.json();
  assert.equal(report.state, 1); assert.equal(report.demo, false); assert.equal(report.note.length, 500);
  assert.equal(report.consent.version, 'public-water-sample-v1'); assert.equal(f.storage.tickets.size, 0);
  assert.equal((await f.call(report.photo)).status, 200);
  const other = await fixture(t, {storage: f.storage});
  assert.equal((await (await other.call('/api/reports')).json())[0].id, report.id);
});
test('a retried save returns the original report and never duplicates a photo', async t => {
  const f = await fixture(t), analysisToken = await f.analyze(), body = {zone: 100, confirmed: true, photo, analysisToken};
  const first = await (await f.call('/api/reports', body)).json();
  const second = await f.call('/api/reports', {...body, zone: 102});
  assert.equal(second.status, 200); assert.deepEqual(await second.json(), first);
  assert.equal(f.storage.reports.size, 1); assert.equal(f.storage.photos.size, 1);
});
test('two concurrent saves retain the winner photo', async t => {
  const f = await fixture(t), analysisToken = await f.analyze();
  const body = {zone: 100, confirmed: true, photo, analysisToken};
  const results = await Promise.all([f.call('/api/reports', body), f.call('/api/reports', body)]);
  assert(results.every(r => [200,201].includes(r.status)));
  const records = await Promise.all(results.map(r => r.json()));
  assert.equal(records[0].id, records[1].id); assert.equal((await f.call(records[0].photo)).status, 200);
  assert.equal(f.storage.photos.size, 1);
});
test('expired analysis and mismatched photo are rejected without writing', async t => {
  const f = await fixture(t), analysisToken = await f.analyze();
  const ticket = f.storage.tickets.get(analysisToken); ticket.hash = 'another-photo';
  assert.equal((await f.call('/api/reports', {zone: 100, confirmed: true, photo, analysisToken})).status, 422);
  ticket.expiresAt = 1;
  assert.equal((await f.call('/api/reports', {zone: 100, confirmed: true, photo, analysisToken})).status, 422);
  assert.equal(f.storage.photos.size, 0);
});
test('public confirmation, known zone, analysis and origin are mandatory', async t => {
  const f = await fixture(t), analysisToken = await f.analyze();
  for (const bad of [{confirmed: false}, {zone: -1}, {analysisToken: 'fake'}]) assert.equal((await f.call('/api/reports', {zone: 100, confirmed: true, photo, analysisToken, ...bad})).status, 400);
  assert.equal((await f.call('/api/analyze', {photo}, {Origin: 'https://elsewhere.example'})).status, 403);
  assert.equal((await f.call('/api/analyze', {photo}, {Origin: 'null'})).status, 403);
  assert.equal((await f.call('/api/analyze', {photo: 'data:image/png;base64,YmFk'})).status, 400);
});
test('shared daily AI cap applies across server instances', async t => {
  const storage = memory(), a = await fixture(t, {storage, config: {dailyAiLimit: 1}}), b = await fixture(t, {storage, config: {dailyAiLimit: 1}});
  assert.equal((await a.call('/api/analyze', {photo})).status, 200);
  assert.equal((await b.call('/api/analyze', {photo})).status, 429);
});
test('missing OpenAI key closes readiness and analysis with an explicit error', async t => {
  const storage = memory(); storage.apiKey = async () => '';
  const f = await fixture(t, {storage});
  assert.equal((await f.call('/api/health')).status, 503);
  assert.equal((await f.call('/api/analyze', {photo})).status, 503);
});
test('demo records are never exposed from production API', async t => {
  const storage = memory();storage.reports.set('demo', {report: {id: 'demo', zone: 100, demo: true}});
  const f = await fixture(t, {storage});assert.deepEqual(await (await f.call('/api/reports')).json(), []);
});
test('transaction rejection cleans up failed upload', async t => {
  const storage = memory();storage.save = async () => {throw new ApiError(422, 'Expired');};
  const f = await fixture(t, {storage}), analysisToken = await f.analyze();
  assert.equal((await f.call('/api/reports', {zone: 100, confirmed: true, photo, analysisToken})).status, 422);
  assert.equal(storage.photos.size, 0);
});
test('transport error after commit preserves the saved photo', async t => {
  const storage = memory(), save = storage.save;storage.save = async (...args) => {await save(...args);throw Error('lost response');};
  const f = await fixture(t, {storage}), analysisToken = await f.analyze();
  const response = await f.call('/api/reports', {zone: 100, confirmed: true, photo, analysisToken});
  assert.equal(response.status, 200);const r = await response.json();assert.equal((await f.call(r.photo)).status, 200);
});
test('DynamoDB query follows every page and uses shared TTL/transaction contracts', async () => {
  const requests = [];
  const db = {send: async command => {
    requests.push(command);
    if (command.constructor.name === 'QueryCommand') return command.input.ExclusiveStartKey ? {Items: [{report: {id: 'second'}}]} : {Items: [{report: {id: 'first'}}], LastEvaluatedKey: {id: 'cursor'}};
    return {};
  }};
  const storage = createStorage({reportsTable: 'reports', pendingTable: 'pending'}, {db, s3: {}, secrets: {}});
  assert.deepEqual(await storage.list(), [{id: 'first'}, {id: 'second'}]);
  await storage.putTicket('token', 'hash', {state: 1}, 123456);
  assert.equal(requests.at(-1).input.Item.expiresAt, 123456);
  await storage.save({id: 'id', date: 'date'}, 'token', 'hash', 123);
  assert.equal(requests.at(-1).input.TransactItems.length, 2);
  await storage.rate([{id: 'global', count: 100, expiresAt: 456}], 123);
  assert.equal(requests.at(-1).input.TransactItems[0].Update.ExpressionAttributeValues[':limit'], 100);
});
test('city index and selected-zone details retain the published API contract', async t => {
  const f = await fixture(t), token = await f.analyze();
  const saved = await (await f.call('/api/reports', {zone: 104, confirmed: true, photo, analysisToken: token, note: 'Aporte'})).json();
  const index = await (await f.call('/api/reports?city=gdl&view=index')).json();
  assert.equal(index.length, 1); assert.equal(index[0].id, saved.id); assert.equal(index[0].note, undefined);
  const details = await (await f.call('/api/reports?city=gdl&zone=104')).json();
  assert.equal(details[0].note, 'Aporte');
  assert.deepEqual(await (await f.call('/api/reports?city=cdmx&view=index')).json(), []);
});
test('community zones persist and can receive a report from another instance', async t => {
  const f = await fixture(t);
  const response = await f.call('/api/zones', {city: 'gdl', name: 'Colonia de prueba de integración', placeId: 'valid-place-id-12345', lat: 20.67, lng: -103.35});
  assert.equal(response.status, 201); const zone = await response.json();
  const other = await fixture(t, {storage: f.storage});
  assert.equal((await (await other.call('/api/zones')).json())[0].id, zone.id);
  assert.equal((await other.call('/api/reports', {zone: zone.id, confirmed: true, photo, analysisToken: await other.analyze()})).status, 201);
});
test('panorama handles an empty real registry without a model call', async t => {
  const f = await fixture(t);
  const result = await f.call('/api/panorama-summary', {city: 'gdl', selected: 104, date: new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City'}).format(new Date())});
  assert.equal(result.status, 200); assert.equal((await result.json()).empty, true);
});
test('panorama summarizes actual contributions with the current product endpoint', async t => {
  const f = await fixture(t);
  await f.call('/api/reports', {zone: 104, confirmed: true, photo, analysisToken: await f.analyze()});
  const result = await f.call('/api/panorama-summary', {city: 'gdl', selected: 104, date: new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City'}).format(new Date())});
  assert.equal(result.status, 200); const data = await result.json(); assert.equal(data.context.colonia.reales, 1); assert.equal(data.empty, false);
});
test('national catalog zones can be selected and receive real reports', async t => {
  const row = JSON.parse(readFileSync(new URL('../public/data/national/catalog/mx-01001.json', import.meta.url), 'utf8'))[0];
  const f = await fixture(t, {loadCatalog: async city => city === 'mx-01001' ? [row] : []});
  assert.equal((await f.call('/api/reports?city=mx-01001&view=index')).status, 200);
  const saved = await f.call('/api/reports', {zone: row.id, confirmed: true, photo, analysisToken: await f.analyze()});
  assert.equal(saved.status, 201);
  assert.equal((await (await f.call(`/api/reports?city=mx-01001&zone=${row.id}`)).json()).length, 1);
});
test('AWS community-zone IDs are stable and expired Google coordinates are withheld', async () => {
  const items = new Map();
  const db = {send: async command => {
    if (command.constructor.name === 'GetCommand') return {Item: items.get(command.input.Key.id)};
    if (command.constructor.name === 'PutCommand') {items.set(command.input.Item.id, command.input.Item);return {};}
    if (command.constructor.name === 'QueryCommand') return {Items: [...items.values()]};
    throw Error('Unexpected command');
  }};
  const storage = createStorage({reportsTable: 'reports'}, {db, s3: {}, secrets: {}});
  const zone = {city: 'gdl', name: 'Colonia de prueba', placeId: 'stable-place-12345', lat: 20.67, lng: -103.35, dynamic: true, coordinateExpiresAt: Date.now() + 60000};
  const first = await storage.registerZone(zone), second = await storage.registerZone({...zone, name: 'New untrusted name', coordinateExpiresAt: 0});
  assert.equal(first.id, second.id); assert(first.id < 10000000000000); assert.equal(second.name, first.name);
  const returned = (await storage.zones())[0]; assert.equal(returned.needsLocationRefresh, true);
  assert.equal(returned.lat, 20.6736);
});
