// Manual, insert-only fixture for an isolated database. Never imported by the API.
const { createHash } = require('node:crypto');
const { mongo: { MongoClient, ObjectId } } = require('mongoose');
const plan = require('./demoSchedule.json');

function checkTarget(uri, preview) {
  if (!uri || process.env.NODE_ENV === 'production' || process.env.VERCEL ||
      process.env.VERCEL_ENV === 'production') throw Error('Use a local demo or separate Preview database');
  const url = new URL(uri);
  if (url.hash || url.searchParams.has('dbName') || url.searchParams.has('replicaSet')) {
    throw Error('Unexpected demo options');
  }
  const local = url.protocol === 'mongodb:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
  const atlas = preview && url.protocol === 'mongodb+srv:' && url.hostname.endsWith('.mongodb.net');
  if (!(local || atlas) || url.pathname !== (local ? '/cgv_demo' : '/cgv_preview_test')) {
    throw Error('Unexpected demo target');
  }
}

const stableId = key => new ObjectId(createHash('sha256').update('cgv-demo-v1/' + key).digest('hex').slice(0, 24));

function schedule(firstDay, movies) {
  const result = [];
  for (let day = 0; day < plan.days; day++) {
    const times = day === 0 ? plan.firstDay : plan.otherDays;
    for (const [site, cinemaId] of plan.cinemaIds.entries()) {
      for (const [i, room] of plan.rooms.entries()) {
        const number = site * plan.rooms.length + i;
        // Keep the original 243 IDs and film assignments stable across seed runs.
        const sessions = times.map((time, s) => ({
          key: [day, number, s].join('/'), time, offset: i * plan.roomOffsetMinutes,
          movieId: plan.movieIds[(day * 4 + number + s * 9) % plan.movieIds.length],
        }));
        if (day === 0) {
          for (const preview of plan.previews.filter(p => p.room === room.name)) {
            sessions.push({ ...preview, key: 'preview/' + cinemaId + '/' + preview.movieId, offset: 0 });
          }
        }
        for (const { key, time, offset, movieId } of sessions) {
          const movie = movies.get(movieId);
          if (!movie || movie.deleted) continue;
          const { price, duration } = movie;
          if (!Number.isInteger(duration) || duration <= 0 || !Number.isFinite(price) || price < 0) {
            throw Error('Invalid movie data');
          }
          const startTime = new Date(Date.parse(firstDay + 'T' + time + ':00+07:00') +
            (day * 1440 + offset) * 60000);
          const endTime = new Date(+startTime + (duration + 15) * 60000);
          result.push({ cinemaId, room, slot: {
            _id: stableId(key), movieId, startTime, endTime,
            price, vipPrice: price + plan.vipSupplement,
          } });
        }
      }
    }
  }
  return result;
}

async function seed(uri, preview = false) {
  checkTarget(uri, preview);
  const catalog = require('../config/catalog');
  const local = uri.startsWith('mongodb://');
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, directConnection: local });
  if (client.options.dbName !== (local ? 'cgv_demo' : 'cgv_preview_test')) {
    throw Error('Unexpected database name');
  }
  try {
    await client.connect();
    const db = client.db();
    const rooms = db.collection('rooms');
    const slots = db.collection('showtimes');
    // Check legacy databases before any write. Never drop an existing index or guess a cinema ID.
    if (await db.listCollections({ name: 'rooms' }).hasNext()) {
      const indexes = await rooms.listIndexes().toArray();
      if (indexes.some(i => i.unique && i.key.name && !i.key.cinemaId)) {
        throw Error('Existing global room name index');
      }
    }
    const sites = await db.collection('cinemas').find({}).toArray();
    const normalize = value => String(value).trim().normalize().toLowerCase();
    for (const id of plan.cinemaIds) {
      const site = catalog.cinemas.find(c => c.id === id);
      if (!site || sites.some(c => c._id !== id && normalize(c.name) === normalize(site.name))) {
        throw Error('Missing or ambiguous cinema ID');
      }
    }
    const runs = db.collection('demoSeeds');
    const movies = new Map(catalog.movies.map(m => [m.id, m]));
    for (const row of await db.collection('movieoverrides').find({}).toArray()) {
      movies.set(row._id, { ...movies.get(row._id), ...row });
    }
    // UTC + 7 hours for Vietnam, then one calendar day ahead.
    const tomorrow = new Date(Date.now() + (7 + 24) * 3600000).toISOString().slice(0, 10);
    const run = await runs.findOneAndUpdate({ _id: 'week-v1' },
      { $setOnInsert: { firstDay: tomorrow } }, { upsert: true, returnDocument: 'after' });
    const planned = schedule(run.firstDay, movies);
    const result = { firstDay: run.firstDay, cinemas: 0, rooms: 0, showtimes: 0, skipped: 0 };
    for (const cinemaId of plan.cinemaIds) {
      const cinema = catalog.cinemas.find(c => c.id === cinemaId);
      if (!cinema) throw Error('Unknown cinema ID');
      const { name, city, address } = cinema;
      const insert = await db.collection('cinemas').updateOne({ _id: cinemaId },
        { $setOnInsert: { name, city, address } }, { upsert: true });
      result.cinemas += insert.upsertedCount;
      for (const template of plan.rooms) {
        const key = { cinemaId, name: template.name };
        const id = stableId(cinemaId + '/' + template.name);
        let room = await rooms.findOne(key);
        if (!room) {
          const added = await rooms.updateOne({ _id: id },
            { $setOnInsert: { ...template, cinemaId } }, { upsert: true });
          result.rooms += added.upsertedCount;
          room = await rooms.findOne(key);
        }
        // Do not attach fixtures to a room with an incompatible or edited layout.
        if (!room || room.rows !== template.rows || room.cols !== template.cols ||
            (room.capacity ?? room.rows * room.cols) !== template.rows * template.cols ||
            JSON.stringify(room.vipRows) !== JSON.stringify(template.vipRows)) continue;
        const roomId = room._id;
        const existing = await slots.find({ roomId }).toArray();
        const additions = [];
        for (const entry of planned) {
          if (entry.cinemaId !== cinemaId || entry.room !== template) continue;
          const { slot } = entry;
          if (existing.some(x => x.startTime < slot.endTime && x.endTime > slot.startTime)) continue;
          existing.push(slot);
          additions.push({ updateOne: { filter: { _id: slot._id },
            update: { $setOnInsert: { ...slot, roomId } }, upsert: true } });
        }
        if (additions.length) result.showtimes += (await slots.bulkWrite(additions)).upsertedCount;
      }
    }
    result.skipped = planned.length - result.showtimes;
    return result;
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  seed(process.env.CGV_DEMO_URI, process.argv.includes('--preview')).then(console.log).catch(error => {
    console.error('Seed failed. Check CGV_DEMO_URI, cinema IDs, room indexes and catalog.', error.code || error.name);
    process.exitCode = 1;
  });
}
module.exports = { seed, schedule, checkTarget };
