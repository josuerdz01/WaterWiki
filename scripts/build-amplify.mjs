import {build as viteBuild} from 'vite';
import {build as bundle} from 'esbuild';
import {readFile, writeFile, mkdir, rm, cp} from 'node:fs/promises';

const names = {region: 'WATERWIKI_REGION', reportsTable: 'WATERWIKI_REPORTS_TABLE', pendingTable: 'WATERWIKI_PENDING_TABLE', photoBucket: 'WATERWIKI_PHOTO_BUCKET', openaiSecretArn: 'WATERWIKI_OPENAI_SECRET_ARN', publicOrigin: 'WATERWIKI_PUBLIC_ORIGIN'};
const config = process.env.AWS_CONFIG_FILE_JSON ? JSON.parse(await readFile(process.env.AWS_CONFIG_FILE_JSON, 'utf8')) : {};
for (const [key, env] of Object.entries(names)) config[key] ||= process.env[env];
for (const name of Object.keys(names)) if (!config[name]) throw new Error(`Missing ${names[name]}. See AWS_SETUP.md.`);
if (new URL(config.publicOrigin).origin !== config.publicOrigin || !config.publicOrigin.startsWith('https://')) throw new Error('WATERWIKI_PUBLIC_ORIGIN must be an HTTPS origin without a trailing slash.');
config.model = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
config.visionModel = process.env.OPENAI_VISION_MODEL || 'gpt-5.4-mini';
config.dailyAiLimit = Number(process.env.WATERWIKI_DAILY_AI_LIMIT || 100);
if (!Number.isInteger(config.dailyAiLimit) || config.dailyAiLimit < 1 || config.dailyAiLimit > 10000) throw new Error('WATERWIKI_DAILY_AI_LIMIT must be between 1 and 10000.');
config.mapsConfigured = !!process.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
// Deliberately allow only public resource identifiers in the compute configuration.
const publicConfig = Object.fromEntries([...Object.keys(names), 'model', 'visionModel', 'dailyAiLimit', 'mapsConfigured'].map(key => [key, config[key]]));
await rm('.amplify-hosting', {recursive: true, force: true});
const compute = '.amplify-hosting/compute/default';
await mkdir(compute, {recursive: true});
process.env.VITE_REAL_DATA_ONLY = 'true';
process.env.VITE_AWS_BACKEND = 'true';
await viteBuild({build: {outDir: '.amplify-hosting/static', emptyOutDir: true}});
// The prototype's runtime map config and demo photos must not enter the new installation.
await rm('.amplify-hosting/static/maps-config.json', {force: true});
await rm('.amplify-hosting/static/demo', {recursive: true, force: true});
await cp('.amplify-hosting/static/index.html', `${compute}/index.html`);
await cp('public/data/national/catalog', `${compute}/catalog`, {recursive: true});
await writeFile(`${compute}/aws-config.json`, JSON.stringify(publicConfig));
await bundle({entryPoints: ['server/aws/index.mjs'], bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile: `${compute}/server.mjs`, banner: {js: "import {createRequire as __createRequire} from 'node:module'; const require = __createRequire(import.meta.url);"}});
const manifest = {version: 1, framework: {name: 'WaterWiki', version: '1.0.0'}, routes: [
  {path: '/api/*', target: {kind: 'Compute', src: 'default'}},
  {path: '/media/*', target: {kind: 'Compute', src: 'default'}},
  {path: '/*', target: {kind: 'Static'}, fallback: {kind: 'Compute', src: 'default'}},
], computeResources: [{name: 'default', runtime: 'nodejs22.x', entrypoint: 'server.mjs'}]};
await writeFile('.amplify-hosting/deploy-manifest.json', JSON.stringify(manifest, null, 2));
console.log('Amplify bundle ready: React, AWS compute, real observations only.');
if (!config.mapsConfigured) console.warn('Google Maps is not configured. Set VITE_GOOGLE_MAPS_API_KEY before launch.');
