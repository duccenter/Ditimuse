import fs from 'node:fs';
import path from 'node:path';
import { generateKeyPairSync, randomBytes, createPublicKey } from 'node:crypto';
const urlArg = process.argv.indexOf('--script-url');
const prior = fs.existsSync('licensing/publisher.public.json') ? JSON.parse(fs.readFileSync('licensing/publisher.public.json', 'utf8')) : {};
const endpoint = urlArg >= 0 ? new URL(process.argv[urlArg + 1]) : prior.serverUrl ? new URL(prior.serverUrl) : undefined;
const count = Number(process.argv[process.argv.indexOf('--keys') + 1] ?? 100);
const size = process.argv.includes('--keys') ? count : 100;
if (!Number.isInteger(size) || size < 1 || size > 10000) throw new Error('Use 1..10000 keys.');
if (endpoint && (endpoint.protocol !== 'https:' || endpoint.hostname !== 'script.google.com' || endpoint.port || endpoint.username || endpoint.password || !/^\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/.test(endpoint.pathname) || endpoint.search || endpoint.hash || endpoint.pathname.includes('REPLACE_')))
  throw new Error('Use your deployed Apps Script /exec URL.');
const folder = path.resolve('licensing/private'); fs.mkdirSync(folder, { recursive: true });
const privateFile = path.join(folder, 'issuer-private.pem');
if (!fs.existsSync(privateFile)) {
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  fs.writeFileSync(privateFile, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }), { flag: 'wx', mode: 0o600 });
}
if (createPublicKey(fs.readFileSync(privateFile)).asymmetricKeyType !== 'rsa') throw new Error('Existing issuer is not RSA. Do not silently rotate a deployed signing identity.');
const config = { enabled: true, serverUrl: endpoint?.href ?? '', issuer: 'ditimuse-license', keyId: 'ditimuse-1',
  publicKey: createPublicKey(fs.readFileSync(privateFile)).export({ type: 'spki', format: 'pem' }),
  botUsername: 'ditisupport_bot', fanpageUrl: 'https://www.facebook.com/diticomsvnam' };
fs.writeFileSync('licensing/publisher.public.json', JSON.stringify(config, null, 2));
const { randomUUID } = await import('node:crypto');
const rows = ['license_id,key,state,telegram_id,device_id,issued_at,last_verified_at,admin_id,note'];
for (let i = 0; i < size; i++) rows.push(`${randomUUID()},DITI-${randomBytes(24).toString('base64url')},available,,,,,,`);
const inventory = path.join(folder, 'key-inventory-' + Date.now() + '.csv');
fs.writeFileSync(inventory, '\uFEFF' + rows.join('\r\n'), { flag: 'wx', mode: 0o600 });
console.log('Public app configuration and private key inventory generated. Keep licensing/private out of GitHub and the app; import its CSV into the private Google Sheet and paste issuer-private.pem into Apps Script Properties.');
