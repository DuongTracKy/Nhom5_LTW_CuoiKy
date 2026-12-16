// Run from the repository checkout, never from a Function.
const fs = require('node:fs');
const path = require('node:path');
const target = path.resolve(__dirname, '../data');
const source = path.resolve(__dirname, '../../client/public/data');
process.env.CGV_CATALOG_DIR = source;
const catalog = require('../config/catalog');
fs.mkdirSync(target, { recursive: true });
for (const name of Object.keys(catalog)) {
  fs.copyFileSync(path.join(source, name + '.json'), path.join(target, name + '.json'));
}
