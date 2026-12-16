const test = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const { mongo: { MongoClient } } = require('mongoose');
const { seed, checkTarget } = require('../scripts/seedDemo');

delete process.env.CGV_CATALOG_DIR;
delete process.env.VERCEL;
delete process.env.VERCEL_ENV;
process.env.NODE_ENV = 'test';

test('demo refuses missing, unrelated, hosted and production targets', () => {
  const target = (hostname, database, protocol = 'mongodb') =>
    require('node:url').format({ protocol, slashes: true, hostname, pathname: '/' + database });
  const preview = target('test.mongodb.net', 'cgv_preview_test', 'mongodb+srv');
  assert.throws(() => checkTarget());
  assert.throws(() => checkTarget(target('127.0.0.1', 'other')));
  assert.throws(() => checkTarget(target('example.test', 'cgv_demo')));
  assert.throws(() => checkTarget(preview));
  assert.throws(() => checkTarget(target('test.mongodb.net', 'other', 'mongodb+srv'), true));
  assert.doesNotThrow(() => checkTarget(preview, true));
  process.env.NODE_ENV = 'production';
  try { assert.throws(() => checkTarget(target('127.0.0.1', 'cgv_demo'))); }
  finally { process.env.NODE_ENV = 'test'; }
});

test('demo week is repeatable and preserves existing records', async t => {
  const mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri('cgv_demo');
  const client = new MongoClient(uri);
  t.after(async () => { await client.close(); await mongo.stop(); });
  await client.connect();
  const db = client.db();
  const rooms = db.collection('rooms');
  const slots = db.collection('showtimes');
  const cinemas = db.collection('cinemas');
  const movies = require('../config/catalog').movies;
  const previews = new Set(['tt21357150', 'tt31378509']);
  assert.equal(movies.length, 27);
  assert.equal(movies.filter(m => !previews.has(m.id)).length, 25);
  await cinemas.insertOne({ _id: 'rap-ha-noi', name: 'Custom cinema' });
  const first = await seed(uri);
  assert.deepEqual([first.cinemas, first.rooms, first.showtimes], [2, 9, 249]);
  assert.equal(await cinemas.countDocuments(), 3);
  assert.equal((await cinemas.findOne({ _id: 'rap-ha-noi' })).name, 'Custom cinema');
  const dates = new Map();
  for (const cinema of await cinemas.find().toArray()) {
    const list = await rooms.find({ cinemaId: cinema._id }).toArray();
    assert.equal(list.length, 3);
    const films = new Set();
    for (const room of list) {
      let last = 0;
      const shows = await slots.find({ roomId: room._id }).sort({ startTime: 1 }).toArray();
      assert.equal(shows.filter(s => !previews.has(s.movieId)).length, 27);
      assert.equal(shows.length, room.name === 'Phòng 03' ? 27 : 28);
      for (const slot of shows) {
        assert.ok(+slot.startTime >= last);
        const movie = movies.find(m => m.id === slot.movieId);
        assert.equal(slot.endTime - slot.startTime, (movie.duration + 15) * 60000);
        assert.equal(slot.price, movie.price);
        assert.equal(slot.vipPrice, movie.price + 25000);
        films.add(movie.id);
        const day = new Date(+slot.startTime + 7 * 3600000).toISOString().slice(0, 10);
        if (!dates.has(day)) dates.set(day, new Set());
        dates.get(day).add(movie.id);
        last = +slot.endTime;
      }
    }
    assert.equal(films.size, 27);
  }
  assert.equal(dates.size, 7);
  for (const [date, films] of dates) {
    assert.equal(films.size, date === first.firstDay ? 27 : 25);
    assert.equal([...films].filter(id => !previews.has(id)).length, 25);
  }
  const prior = await slots.findOne();
  await slots.updateOne({ _id: prior._id }, { $set: { price: 12345 } });
  const original = await slots.find().sort({ _id: 1 }).toArray();
  const second = await seed(uri);
  assert.deepEqual([second.cinemas, second.rooms, second.showtimes], [0, 0, 0]);
  assert.equal(second.firstDay, first.firstDay);
  assert.deepEqual(await slots.find().sort({ _id: 1 }).toArray(), original);
  assert.equal(await rooms.countDocuments(), 9);
  assert.equal(await db.collection('movieoverrides').countDocuments(), 0);
});

test('legacy indexes and conflicting cinema IDs stop before any demo write', async t => {
  const mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri('cgv_demo');
  const client = new MongoClient(uri);
  t.after(async () => { await client.close(); await mongo.stop(); });
  await client.connect();
  const db = client.db();
  const name = require('../config/catalog').cinemas[0].name;
  await db.collection('cinemas').insertOne({ _id: 'custom', name });
  await assert.rejects(seed(uri), /ambiguous cinema/);
  await db.collection('rooms').createIndex({ name: 1 }, { unique: true });
  await assert.rejects(seed(uri), /room name index/);
  assert.equal(await db.collection('cinemas').countDocuments(), 1);
  for (const collection of ['rooms', 'showtimes', 'demoSeeds']) {
    assert.equal(await db.collection(collection).countDocuments(), 0);
  }
});

test('pre-existing showtimes and movie overrides win over the schedule', async t => {
  const mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri('cgv_demo');
  const client = new MongoClient(uri);
  t.after(async () => { await client.close(); await mongo.stop(); });
  await client.connect();
  const db = client.db();
  const { insertedId: roomId } = await db.collection('rooms').insertOne({
    cinemaId: 'rap-ha-noi', name: 'Phòng 01', rows: 6, cols: 10, vipRows: [3, 4],
  });
  const startTime = new Date(Date.now());
  const endTime = new Date(+startTime + 10 * 86400000);
  await db.collection('showtimes').insertOne({ roomId, startTime, endTime, movieId: '813477' });
  await db.collection('movieoverrides').insertOne({ _id: '557', deleted: true });
  await db.collection('movieoverrides').insertOne({ _id: '155', price: 123456 });
  await seed(uri);
  assert.equal(await db.collection('rooms').countDocuments(), 9);
  assert.equal(await db.collection('showtimes').countDocuments({ roomId }), 1);
  assert.equal(await db.collection('showtimes').countDocuments({ movieId: '557' }), 0);
  assert.equal((await db.collection('showtimes').findOne({ movieId: '155' })).price, 123456);
});
