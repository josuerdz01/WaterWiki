import {readFileSync} from 'node:fs';
import {createApp} from './app.mjs';
import {createStorage} from './storage.mjs';
// Only resource identifiers enter the bundle. OpenAI's key is read using the compute IAM role.
const config = JSON.parse(readFileSync(new URL('./aws-config.json', import.meta.url), 'utf8'));
for (const field of ['region', 'reportsTable', 'pendingTable', 'photoBucket', 'openaiSecretArn', 'publicOrigin']) if (!config[field]) throw new Error(`Missing AWS configuration: ${field}`);
if (!/^https:\/\//.test(config.publicOrigin)) throw new Error('AWS publicOrigin must use HTTPS');
const app = createApp({config, storage: createStorage(config)});
const html = readFileSync(new URL('./index.html', import.meta.url));
app.get('*', (req, res) => req.path.includes('.') ? res.sendStatus(404) : res.type('html').send(html));
app.listen(3000, '0.0.0.0', () => console.log('WaterWiki AWS listening on port 3000'));
