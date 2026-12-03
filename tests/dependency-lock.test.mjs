import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read = name => JSON.parse(readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
const manifest = read('package.json');
const {packages} = read('package-lock.json');

test('checked-in CI tooling lock never adds application runtime dependencies', () => {
 assert.deepEqual(packages[''].dependencies ?? {}, {});
 assert.deepEqual(packages[''].devDependencies, manifest.devDependencies);
 for (const [path, entry] of Object.entries(packages)) {
  if (path) assert.equal(entry.dev, true, path);
 }
});

test('the audited lock contains only the patched ws version selected for Miniflare', () => {
 const copies = Object.entries(packages).filter(([path]) => path.endsWith('/ws'));
 assert.ok(copies.length);
 assert.match(manifest.overrides.miniflare.ws, /^8\.\d+\.\d+$/);
 const [major, minor] = manifest.overrides.miniflare.ws.split('.').map(Number);
 assert.ok(major === 8 && minor >= 23);
 for (const [path, entry] of copies) assert.equal(entry.version, manifest.overrides.miniflare.ws, path);
});

test('paid production deployment uses only the locally audited and locked Wrangler', () => {
 const smoke = readFileSync(new URL('../.github/workflows/ai-smoke.yml', import.meta.url), 'utf8');
 const audit = smoke.indexOf('run: npm audit --audit-level=high');
 const install = smoke.indexOf('run: npm ci --ignore-scripts --no-audit --no-fund');
 const deploy = smoke.indexOf('./node_modules/.bin/wrangler versions upload');
 const dryRun = smoke.indexOf('./node_modules/.bin/wrangler deploy --dry-run --config wrangler.toml --name ladno --outdir');
 const token = smoke.indexOf('CLOUDFLARE_API_TOKEN:');
 assert.ok(audit >= 0 && audit < install && install < dryRun && dryRun < token && token < deploy);
 assert.match(smoke, /\.\/node_modules\/\.bin\/wrangler versions deploy/);
 assert.doesNotMatch(smoke, /npx\s+.*wrangler/);
 assert.match(smoke, /if: github\.ref == 'refs\/heads\/main' && inputs\.deploy == true/);
});

test('branch preflight bundles the same production Worker without secrets or a deploy', () => {
 const preflight = readFileSync(new URL('../.github/workflows/infrastructure-preflight.yml', import.meta.url), 'utf8');
 const smoke = readFileSync(new URL('../.github/workflows/ai-smoke.yml', import.meta.url), 'utf8');
 const bundle = file => file.split('\n').filter(line => line.includes('wrangler deploy --dry-run'));
 assert.equal(bundle(preflight).length, 1);
 assert.deepEqual(bundle(preflight), bundle(smoke));
 assert.doesNotMatch(preflight, /secrets\.|wrangler (?:versions |deploy (?!\-\-dry-run))/);
});
