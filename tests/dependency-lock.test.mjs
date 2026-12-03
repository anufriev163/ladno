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
