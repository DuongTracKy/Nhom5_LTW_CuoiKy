const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { Worker } = require('node:worker_threads');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server-core');

delete process.env.CGV_CATALOG_DIR;
delete process.env.MONGO_URI;
delete process.env.JWT_SECRET;
process.env.NODE_ENV = 'production';
process.env.VERCEL = '1';
process.env.CLIENT_URL = 'https://web.example.test/';
const app = require('../server');
const { isDbConnected } = require('../config/db');
const catalog = require('../config/catalog');

test('Function entry without index.js', { timeout: 60000 }, async t => {
  const mongo = await MongoMemoryServer.create();
  const http = app.listen(0, '127.0.0.1');
  t.after(async () => {
    http.close();
    await mongoose.disconnect();
    await mongo.stop();
  });
  await once(http, 'listening');
  const api = 'http://127.0.0.1:' + http.address().port + '/api';
  const health = () => fetch(api + '/health');
  const uri = mongo.getUri('function_test');
  assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:/);

  await t.test('preflight precedes DB, allowlisted origins only', async () => {
    for (const origin of ['https://web.example.test', 'https://other.example.test']) {
      const response = await fetch(api + '/bookings', { method: 'OPTIONS', headers: {
        origin, 'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      } });
      assert.equal(response.status, 204);
      assert.equal(response.headers.get('access-control-allow-origin'),
        origin.includes('web.') ? origin : null);
    }
    assert.equal(mongoose.connection.readyState, 0);
  });

  await t.test('missing JWT and URI fail closed, initialization can retry', async () => {
    process.env.MONGO_URI = uri;
    assert.equal((await health()).status, 503);
    process.env.JWT_SECRET = randomUUID();
    delete process.env.MONGO_URI;
    assert.equal((await health()).status, 503);
    process.env.MONGO_URI = uri;
  });

  await t.test('20 parallel requests share connect and indexes without seeding production', async t => {
    const connect = t.mock.method(mongoose, 'connect');
    const cinema = mongoose.model('Cinema');
    const seed = t.mock.method(cinema, 'seedDefaults');
    const responses = await Promise.all(Array.from({ length: 20 }, health));
    for (const r of responses) {
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('cache-control'), 'no-store');
    }
    assert.equal((await health()).status, 200);
    assert.equal(connect.mock.callCount(), 1);
    assert.equal(seed.mock.callCount(), 0);
    assert.equal(await cinema.countDocuments(), 0);
    await cinema.seedDefaults();
    assert.equal(await cinema.countDocuments(), catalog.cinemas.length);
    const missing = await fetch(api + '/missing');
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get('content-type'), /json/);
  });

  await t.test('seed failure after connection blocks requests until full retry', async t => {
    delete process.env.VERCEL;
    process.env.NODE_ENV = 'test';
    const Cinema = mongoose.model('Cinema');
    await Cinema.updateOne({ _id: catalog.cinemas[0].id }, { name: 'Edited' });
    const movie = catalog.movies[0];
    await mongoose.model('MovieOverride').create({ ...movie, _id: movie.id, title: 'Local edit' });
    await mongoose.disconnect();
    t.mock.method(Cinema, 'seedDefaults', async () => { throw new Error('private detail'); }, { times: 1 });
    const failure = await health();
    assert.equal(failure.status, 503);
    assert.doesNotMatch(await failure.text(), /private detail/);
    assert.equal(isDbConnected(), false);
    assert.equal((await health()).status, 200);
    assert.equal((await Cinema.findById(catalog.cinemas[0].id)).name, 'Edited');
  });

  await t.test('real mongod outage rejects writes, restart recovers without manual connect', async () => {
    const disconnected = once(mongoose.connection, 'disconnected');
    await mongo.stop({ doCleanup: false });
    await disconnected;
    const [read, write] = await Promise.all([health(), fetch(api + '/bookings', { method: 'POST' })]);
    assert.equal(read.status, 503);
    assert.equal(write.status, 503);
    await mongo.start(true);
    assert.equal(mongo.getUri('function_test'), uri);
    assert.equal((await health()).status, 200);
    assert.equal(await mongoose.model('Booking').countDocuments(), 0);
    assert.equal((await mongoose.model('Cinema').findById(catalog.cinemas[0].id)).name, 'Edited');
  });

  await t.test('two isolated Express instances share JWT, catalog and seat protection', async t => {
    const worker = new Worker(`
      const { workerData, parentPort } = require('node:worker_threads');
      const server = require(workerData).listen(0, '127.0.0.1', () => parentPort.postMessage(server.address().port));
    `, { eval: true, workerData: require.resolve('../server') });
    t.after(() => worker.terminate());
    const [port] = await once(worker, 'message');
    const second = 'http://127.0.0.1:' + port + '/api';
    const json = { 'Content-Type': 'application/json' };
    const reg = await fetch(api + '/auth/register', { method: 'POST', headers: json,
      body: JSON.stringify({ name: 'User', email: 'user@example.test', password: randomUUID() }) });
    const { token } = await reg.json();
    const headers = { ...json, Authorization: 'Bearer ' + token };
    assert.equal((await fetch(second + '/auth/me', { headers })).status, 200);
    const cinemaId = catalog.cinemas[0].id;
    const cinemas = await (await fetch(second + '/cinemas')).json();
    assert.equal(cinemas.length, catalog.cinemas.length);
    assert.equal(cinemas.find(row => row.id === cinemaId).name, 'Edited');
    const movieId = catalog.movies[0].id;
    const movies = await (await fetch(second + '/movies')).json();
    assert.equal(movies.length, catalog.movies.length);
    assert.equal(movies.find(row => row.id === movieId).title, 'Local edit');
    const room = await mongoose.model('Room').create({ name: 'Room', cinemaId, rows: 4, cols: 5 });
    const slot = await mongoose.model('Showtime').create({ movieId, roomId: room.id,
      startTime: new Date(Date.now() + 86400000), endTime: new Date(Date.now() + 93600000),
      price: 80000, vipPrice: 100000 });
    const body = JSON.stringify({ showtimeId: slot.id, seats: ['A1'], phone: '0'.repeat(10) });
    const responses = await Promise.all([api, second].map(base =>
      fetch(base + '/bookings', { method: 'POST', headers, body })));
    assert.deepEqual(responses.map(r => r.status).sort(), [201, 409]);
    assert.equal(await mongoose.model('Booking').countDocuments(), 1);
    const Guard = mongoose.model('WriteGuard');
    assert.equal(await Guard.countDocuments(), 0);

    await t.test('interrupted writer blocks writes until verified owner recovery', async t => {
      // Use only the isolated MongoDB instance created above. Interrupt after lock acquisition.
      const writer = new Worker(`
        const { parentPort, workerData } = require('node:worker_threads');
        const { guard, slotKey } = require(workerData.guard);
        require(workerData.mongoose).connect(workerData.uri).then(() =>
          guard(() => [slotKey(workerData.id)], async () => {
            parentPort.postMessage('locked');
            await new Promise(() => {});
          })({}, {}, err => { throw err; })
        );
      `, { eval: true, workerData: {
        id: slot.id, uri, mongoose: require.resolve('mongoose'), guard: require.resolve('../services/writeGuard'),
      } });
      t.after(() => writer.terminate());
      await once(writer, 'message');
      const lock = await Guard.findById('slot:' + slot.id);
      assert.ok(lock?.owner);
      await writer.terminate();
      const submit = () => fetch(api + '/bookings', { method: 'POST', headers,
        body: JSON.stringify({ showtimeId: slot.id, seats: ['A2'], phone: '0'.repeat(10) }) });
      assert.equal((await submit()).status, 503);
      assert.equal(await mongoose.model('Booking').countDocuments(), 1);
      // Test cleanup is safe only because this worker is known to have stopped.
      const removed = await Guard.deleteOne({ _id: lock.id, owner: lock.owner });
      assert.equal(removed.deletedCount, 1);
      assert.equal((await submit()).status, 201);
      assert.equal(await Guard.countDocuments(), 0);
    });
  });
});
