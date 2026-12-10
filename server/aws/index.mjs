import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {createApp} from './app.mjs';
import {createStorage} from './storage.mjs';
// Only resource identifiers enter the bundle. OpenAI's key is read using the compute IAM role.
const config = JSON.parse(readFileSync(new URL('./aws-config.json', import.meta.url), 'utf8'));
for (const field of ['region', 'reportsTable', 'pendingTable', 'photoBucket', 'openaiSecretArn', 'publicOrigin']) if (!config[field]) throw new Error(`Missing AWS configuration: ${field}`);
if (!/^https:\/\//.test(config.publicOrigin)) throw new Error('AWS publicOrigin must use HTTPS');
const loadCatalog = async city => {
  if (!/^mx-\d{5}$/.test(city || '')) return [];
  try { return JSON.parse(await readFile(new URL(`./catalog/${city}.json`, import.meta.url), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
};
const app = createApp({config, storage: createStorage(config), loadCatalog});
const html = readFileSync(new URL('./index.html', import.meta.url));
app.get('*', (req, res) => req.path.includes('.') ? res.sendStatus(404) : res.type('html').send(html));
app.listen(3000, '0.0.0.0', () => console.log('WaterWiki AWS listening on port 3000'));
