const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

delete process.env.CGV_CATALOG_DIR;
const catalog = require('../config/catalog');

test('packaged films and cinemas match the source, with distinct IDs', () => {
  for (const name of ['movies', 'cinemas']) {
    const file = path.resolve(__dirname, '../../client/public/data', name + '.json');
    const source = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    assert.deepEqual(catalog[name], source, 'Run npm --prefix server run sync:catalog');
    assert.equal(new Set(source.map(row => row.id)).size, source.length);
  }
});

test('Quang Node entry exports Express without opening a connection', () => {
  const config = require('../vercel.json');
  assert.deepEqual(config.builds, [{ src: 'server.js', use: '@vercel/node' }]);
  assert.deepEqual(config.routes, [{ src: '/(.*)', dest: '/server.js' }]);
  const handler = require('../server');
  assert.equal(typeof handler, 'function');
  assert.equal(require('mongoose').connection.readyState, 0);
});
