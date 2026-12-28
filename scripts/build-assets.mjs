// Regenerates worker-assets.js from the files in public/. Run with `npm run build`.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { join, relative, sep, dirname } from 'node:path';

import { SECURITY } from '../functions/_lib/security-headers.js';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const publicDir = join(root, 'public');
const walk = dir => readdirSync(dir, { withFileTypes: true })
  .flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);

// Images and fonts are stored as base64 ({ b64 }) and decoded by worker.js; everything else as text.
const BINARY = /\.(png|jpe?g|webp|ico|gif|woff2)$/i;
const assets = {};
for (const file of walk(publicDir).sort()) {
  const key = '/' + relative(publicDir, file).split(sep).join('/');
  assets[key] = BINARY.test(file) ? { b64: readFileSync(file).toString('base64') } : readFileSync(file, 'utf8');
}
writeFileSync(join(root, 'worker-assets.js'), 'export const ASSETS = ' + JSON.stringify(assets) + ';\n');
console.log('worker-assets.js: ' + Object.keys(assets).length + ' files');

// Publish only shared, public script, stylesheet and font files through native Workers
// Static Assets. Dynamic API/HTML, host-specific assets and private site paths remain
// inside the existing Worker. No Worker invocation is needed for a matching asset.
const edgeDir = join(root, 'edge-assets');
rmSync(edgeDir, { recursive: true, force: true });
let count = 0;
for (const type of ['js', 'css', 'fonts']) {
  for (const file of walk(join(publicDir, type))) {
    const rel = relative(publicDir, file);
    // Fail closed if a site-specific override would differ from the public file.
    for (const site of ['cinemee','mangee','my']) {
      if (Object.hasOwn(assets, '/sites/' + site + '/' + rel.split(sep).join('/'))) {
        throw new Error('Cannot offload host-specific asset ' + rel);
      }
    }
    const dest = join(edgeDir, '__static', rel);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(file, dest);
    count += 1;
  }
}
const headerBlock = (path, headers) => path + '\n' + Object.entries(headers).map(([name, value]) => '  ' + name + ': ' + value).join('\n') + '\n';
writeFileSync(join(edgeDir, '_headers'), [
  headerBlock('/__static/*', SECURITY),
  headerBlock('/__static/js/*', { 'Cache-Control': 'no-cache' }),
  headerBlock('/__static/css/*', { 'Cache-Control': 'no-cache' }),
  headerBlock('/__static/fonts/*.woff2', { 'Cache-Control': 'public, max-age=31536000, immutable' }),
].join('\n'));
console.log('edge-assets: ' + count + ' request-free static files');
