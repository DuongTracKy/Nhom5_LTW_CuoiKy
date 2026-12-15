const mongoose = require('mongoose');
const defaults = require('../config/catalog').cinemas;

const schema = new mongoose.Schema({
  _id: String,
  name: { type: String, required: true, trim: true, maxlength: 120 },
  city: { type: String, required: true, trim: true, maxlength: 100 },
  address: { type: String, required: true, trim: true, maxlength: 300 },
}, { toJSON: { virtuals: true, versionKey: false } });

// Insert only missing IDs. Never replace an admin's edits at startup.
schema.statics.seedDefaults = async function () {
  await this.bulkWrite(defaults.map(({ id, name, city, address }) => ({
    updateOne: {
      filter: { _id: id }, update: { $setOnInsert: { name, city, address } }, upsert: true,
    },
  })));
};

module.exports = mongoose.model('Cinema', schema);
