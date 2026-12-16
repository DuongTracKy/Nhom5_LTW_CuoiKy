const fs = require('node:fs');
const path = require('node:path');

// Literal imports keep both assets in the server-only Function bundle.
const directory = process.env.CGV_CATALOG_DIR?.trim();
function read(name) {
  return JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8').replace(/^\uFEFF/, ''));
}

function validate(name, rows) {
  if (!Array.isArray(rows) || !rows.length ||
      rows.some(row => typeof row?.id !== 'string' || !row.id.trim()) ||
      new Set(rows.map(row => row.id.trim())).size !== rows.length) {
    throw new Error('Danh mục không hợp lệ hoặc trùng ID: ' + name);
  }
  return rows;
}

module.exports = {
  movies: validate('movies', directory ? read('movies.json') : require('../data/movies.json')),
  cinemas: validate('cinemas', directory ? read('cinemas.json') : require('../data/cinemas.json')),
};
