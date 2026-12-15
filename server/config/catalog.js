const fs = require('node:fs');
const path = require('node:path');

// A separate server deployment can supply the same two JSON assets via CGV_CATALOG_DIR.
const directory = process.env.CGV_CATALOG_DIR || path.resolve(__dirname, '../../client/public/data');

function load(name) {
  const data = JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(data) || data.some(item => typeof item.id !== 'string' || !item.id)) {
    throw new Error('Danh mục không hợp lệ: ' + name);
  }
  return data;
}

module.exports = { movies: load('movies.json'), cinemas: load('cinemas.json') };
