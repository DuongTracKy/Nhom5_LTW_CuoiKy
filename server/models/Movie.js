const mongoose = require('mongoose');
const catalog = require('../../client/public/data/movies.json');

// Keep the original IDs and metadata. Only admin changes are stored in MongoDB.
const original = new Map(catalog.map(movie => [movie.id, movie]));
const schema = new mongoose.Schema({
  _id: String,
  title: String,
  genre: String,
  duration: Number,
  age: String,
  price: Number,
  description: String,
  showtimes: [String],
  deleted: { type: Boolean, default: false },
}, { timestamps: true });

function merge(row) {
  const { _id: id, title, genre, duration, age, price, description, showtimes } = row;
  return {
    ...(original.get(id) || {
      tagline: '', release: row.createdAt.toISOString().slice(0, 10),
      rating: 0, emoji: '🎬', poster: 'poster-space',
      director: 'Đang cập nhật', actors: 'Đang cập nhật',
    }),
    id, title, genre, duration, age, price, description, showtimes,
  };
}

schema.statics.catalog = async function () {
  const movies = new Map(original);
  for (const row of await this.find().lean()) {
    if (row.deleted) movies.delete(row._id);
    else movies.set(row._id, merge(row));
  }
  return [...movies.values()];
};

schema.statics.lookup = async function (id) {
  const row = await this.findById(id).lean();
  if (!row) return original.get(id);
  return row.deleted ? null : merge(row);
};

module.exports = mongoose.model('MovieOverride', schema);
