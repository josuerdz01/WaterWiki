import express from 'express';
import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {ApiError, createAI, validatePhoto, photoHash} from '../ai.mjs';
import {zones, canonicalReport} from '../../src/data.js';
import {ensureNationalCity, ensureNationalZone} from '../national-zones.mjs';
import {mergeZones, validateZone} from '../dynamic-zones.mjs';
import {reportView, reportQuery} from '../report-view.mjs';
import {summaryContext, summarizePanorama} from '../panorama-summary.mjs';

const consentVersion = 'public-water-sample-v1';
const validToken = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);
const safe = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
export function createApp({storage, config, aiFactory = createAI, logger = console, loadCatalog = async () => []}) {
  const app = express();
  app.disable('x-powered-by');
  let keyCache;
  async function model() {
    if (!keyCache || keyCache.until < Date.now()) keyCache = {key: await storage.apiKey(), until: Date.now() + 60000};
    return aiFactory({apiKey: keyCache.key, model: config.model, visionModel: config.visionModel});
  }
  app.use((req, res, next) => {
    res.set({'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=()', 'Cache-Control': 'no-store'});
    if (req.method === 'POST') {
      let origin;
      try { origin = new URL(req.get('origin')).origin; } catch {}
      if (origin !== config.publicOrigin || req.get('sec-fetch-site') === 'cross-site') return res.status(403).json({error: 'Origen no autorizado.'});
      if (!req.is('application/json')) return res.status(415).json({error: 'Se requiere JSON.'});
    }
    next();
  });
  app.use(express.json({limit: '6mb', strict: true}));
  async function rate(req, action) {
    const now = Math.floor(Date.now() / 1000), day = Math.floor(now / 86400), window = Math.floor(now / 300);
    // The shared daily cap also bounds use when a proxy cannot establish a distinct client IP.
    const forwarded = (req.get('x-forwarded-for') || '').split(',').map(ip => ip.trim()).filter(isIP);
    const address = forwarded.at(-1) || req.socket.remoteAddress || 'unknown';
    const hash = createHash('sha256').update(`${day}:${address}`).digest('hex');
    await storage.rate([
      {id: `${action}:${window}:${hash}`, count: 20, expiresAt: (window + 2) * 300},
      {id: `${action === 'zones' ? 'zones' : 'ai'}:${day}:global`, count: action === 'zones' ? 1000 : config.dailyAiLimit || 100, expiresAt: (day + 2) * 86400},
    ], now);
  }
  app.get('/api/health', safe(async (_req, res) => {
    await storage.check();
    const ai = await model();
    const ready = ai.configured && config.mapsConfigured === true;
    res.status(ready ? 200 : 503).json({ready, storage: 'aws', mode: 'real', aiConfigured: ai.configured, mapsConfigured: config.mapsConfigured === true});
  }));
  app.get('/api/ai/status', safe(async (_req, res) => res.json({configured: (await model()).configured, storage: 'aws', mode: 'real'})));
  let zoneCache = {rows: [], until: 0}, zonePending;
  async function communityZones() {
    if (zoneCache.until < Date.now()) {
      zonePending ||= storage.zones().then(rows => {zoneCache = {rows, until: Date.now() + 5000};}).finally(() => {zonePending = null;});
      await zonePending;
    }
    return mergeZones(zoneCache.rows);
  }
  async function records() {
    const rows = (await storage.list()).filter(r => r.demo === false).map(canonicalReport);
    await Promise.all([...new Set(rows.map(r => r.zone))].map(id => ensureNationalZone(id, loadCatalog)));
    return rows;
  }
  app.get('/api/zones', safe(async (_req, res) => res.json(await communityZones())));
  app.post('/api/zones', safe(async (req, res) => {
    const zone = validateZone(req.body);
    await rate(req, 'zones');
    const saved = await storage.registerZone(zone);
    zoneCache.until = 0;
    mergeZones([saved]);
    res.status(201).json(saved);
  }));
  app.get('/api/reports', safe(async (req, res) => {
    await communityZones();
    const query = reportQuery(new URL(req.originalUrl, config.publicOrigin));
    await ensureNationalCity(query.city, loadCatalog);
    res.json(reportView(await records(), query));
  }));
  app.post('/api/analyze', safe(async (req, res) => {
    validatePhoto(req.body.photo);
    await rate(req, 'analyze');
    const ai = await model(), result = await ai.analyze(req.body.photo);
    await storage.putTicket(result.token, await photoHash(req.body.photo), result.analysis, Math.floor(Date.now() / 1000) + 1800);
    ai.consume(result.token);
    res.json(result);
  }));
  app.post('/api/reports', safe(async (req, res) => {
    const b = req.body;
    await communityZones();
    await ensureNationalZone(b.zone, loadCatalog);
    if (!Number.isInteger(b.zone) || !zones.some(z => z.id === b.zone) || b.confirmed !== true || !validToken(b.analysisToken)) throw new ApiError(400, 'Selecciona la colonia y confirma el envío de una fotografía analizada.');
    validatePhoto(b.photo);
    const hash = await photoHash(b.photo);
    // Derive a stable ID from the analysis ticket so a lost HTTP response can be retried safely.
    const id = createHash('sha256').update(b.analysisToken).digest('hex');
    const previous = await storage.report(id);
    if (previous) {
      if (previous.photoHash !== hash) throw new ApiError(422, 'El análisis corresponde a otra fotografía.');
      return res.json(previous.report);
    }
    const ticket = await storage.ticket(b.analysisToken), now = Math.floor(Date.now() / 1000);
    if (!ticket || ticket.hash !== hash || ticket.expiresAt <= now || ![0, 1, 2].includes(ticket.analysis?.state) || ticket.analysis.acceptable !== true) throw new ApiError(422, 'Analiza esta fotografía antes de guardarla.');
    const report = {id, zone: b.zone, state: ticket.analysis.state, analysis: ticket.analysis, photo: `/media/${id}`, note: String(b.note || '').trim().slice(0, 500), source: String(b.source || 'Llave de cocina').slice(0, 60), date: new Date().toISOString(), demo: false, consent: {version: consentVersion, acceptedAt: new Date().toISOString()}};
    const bytes = Buffer.from(b.photo.split(',')[1], 'base64'), mime = b.photo.slice(5, b.photo.indexOf(';'));
    // Each attempt has its own object. A losing request must never delete a concurrent winner's photo.
    const objectId = `${id}-${crypto.randomUUID()}`;
    report.photo = `/media/${objectId}`;
    await storage.putPhoto(objectId, bytes, mime);
    try { await storage.save(report, b.analysisToken, hash, now); }
    catch (error) {
      // A transaction may have committed even if its response was lost. Check before cleanup.
      const saved = await storage.report(id).catch(() => null);
      if (saved?.photoHash === hash) {
        if (saved.report.photo !== report.photo) await storage.deletePhoto(objectId).catch(() => {});
        return res.json(saved.report);
      }
      // Leave the object on an unknown transport outcome; deleting it could break a committed record.
      if (error instanceof ApiError) await storage.deletePhoto(objectId).catch(() => {});
      throw error;
    }
    res.status(201).json(report);
  }));
  app.post('/api/panorama-summary', safe(async (req, res) => {
    await communityZones();
    await ensureNationalCity(req.body.city, loadCatalog);
    const rows = await records(), context = summaryContext(req.body, rows);
    if (!context.estado.muestras) return res.json({text: null, empty: true, context});
    await rate(req, 'summary');
    res.json(await summarizePanorama(req.body, rows, await model()));
  }));
  app.get('/media/:id', safe(async (req, res) => {
    if (!/^[a-f0-9-]{64,101}$/.test(req.params.id)) return res.sendStatus(404);
    const photo = await storage.photo(req.params.id);
    if (!photo) return res.sendStatus(404);
    res.set({'Content-Type': photo.type, 'Cache-Control': 'public, max-age=3600'}).send(Buffer.from(photo.bytes));
  }));
  app.use(['/api', '/media', '/live'], (_req, res) => res.status(404).json({error: 'Ruta no disponible.'}));
  app.use((error, _req, res, _next) => {
    if (!(error instanceof ApiError)) logger.error('WaterWiki request failed', {name: error.name, code: error.code});
    const status = error instanceof ApiError ? error.status : error.type === 'entity.too.large' ? 413 : error instanceof SyntaxError ? 400 : 503;
    res.status(status).json({error: error instanceof ApiError ? error.message : status === 413 ? 'La imagen es demasiado grande.' : status === 400 ? 'Solicitud no válida.' : 'No se pudo completar la operación. Intenta de nuevo.'});
  });
  return app;
}
