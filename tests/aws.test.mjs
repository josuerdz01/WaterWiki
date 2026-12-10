import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../server/aws/app.mjs';
import {createStorage} from '../server/aws/storage.mjs';
import {ApiError} from '../server/ai.mjs';

const photo = 'data:image/png;base64,' + Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), Buffer.alloc(24)]).toString('base64');
const config = {publicOrigin: 'https://water.example', mapsConfigured: true, dailyAiLimit: 100};
function memory() {
  const tickets = new Map(), reports = new Map(), photos = new Map(), counters = new Map();
  return {tickets, reports, photos,
    check: async () => {}, apiKey: async () => 'mock-key',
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
});
async function fixture(t, options = {}) {
  const storage = options.storage || memory();
  const app = createApp({storage, config: {...config, ...options.config}, aiFactory, logger: {error() {}}});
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
