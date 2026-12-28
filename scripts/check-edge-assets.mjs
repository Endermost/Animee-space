import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SECURITY } from '../functions/_lib/security-headers.js';
import worker from '../worker.js';
import { ASSETS } from '../worker-assets.js';
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d,e.name)]);
const source = ['js', 'css', 'fonts'].flatMap(d => walk('public/' + d));
const staged = walk('edge-assets/__static');
assert.equal(staged.length, source.length);
for (const path of source) {
  const rel = path.slice(7);
  assert.deepEqual(readFileSync('edge-assets/__static/' + rel), readFileSync(path));
}
const headers = readFileSync('edge-assets/_headers', 'utf8');
for (const [name, value] of Object.entries(SECURITY)) assert.ok(headers.includes(name + ': ' + value));
const config = readFileSync('wrangler.toml','utf8');
assert.match(config, /\[assets\][\s\S]*directory = "\.\/edge-assets"[\s\S]*not_found_handling = "none"[\s\S]*run_worker_first = false/);
const ctx = {waitUntil() {}};
for (const host of ['animee.endermost.space','cinemee.endermost.space','mangee.endermost.space','animee.space','cinemee.animee.space','mangee.animee.space']) {
  const origin = 'https://' + host;
  for(const path of ['/js/app.js','/css/style.css','/fonts/inter.woff2']) {
    const oldRes = await worker.fetch(new Request(origin+path), {},ctx);
    const newRes = await worker.fetch(new Request(origin+'/__static'+path), {},ctx);
    assert.equal(newRes.status, 200, host+path);
    assert.deepEqual(new Uint8Array(await oldRes.arrayBuffer()),new Uint8Array(await newRes.arrayBuffer()));
    assert.equal(newRes.headers.get('Content-Security-Policy'), SECURITY['Content-Security-Policy']);
  }
  const robots = await (await worker.fetch(new Request(origin+'/robots.txt'),{},ctx)).text();
  if (!host.endsWith('.animee.space') || host === 'animee.space') {
    for (const agent of ['Googlebot','bingbot','GPTBot','OAI-SearchBot','ClaudeBot','Claude-SearchBot']) assert.ok(robots.includes('User-agent: '+agent));
    assert.match(robots,/User-agent: \*\nDisallow: \//);
    assert.match(robots,/Disallow: \/api\//);
  }
  const forbidden = await worker.fetch(new Request(origin+'/sites/cinemee/og.png'),{},ctx);
  assert.ok([301,404].includes(forbidden.status));
}
const my = await worker.fetch(new Request('https://my.endermost.space/js/app.js'),{},ctx);
assert.equal(my.status, 404);
const shell=ASSETS['/index.html'];
for(const path of shell.matchAll(/(?:src|href)="(\/__static\/[^"?]+)"/g)) assert.ok(staged.includes('edge-assets'+path[1]),path[1]);
console.log('Verified '+staged.length+' exact public assets, headers, fallback routes across six domains, MySpace isolation and shell references.');
