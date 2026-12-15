const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const mongoose = require('mongoose');
const app = require('../server');
const { connectDB } = require('../config/db');

test('CGV API with isolated MongoDB', async t => {
  const mongo = await MongoMemoryServer.create();
  const http = app.listen(0, '127.0.0.1');
  t.after(async () => {
    http.close();
    await mongoose.disconnect();
    await mongo.stop();
  });
  await once(http, 'listening');
  const base = 'http://127.0.0.1:' + http.address().port + '/api';
  process.env.MONGO_URI = mongo.getUri('cgv_test');
  process.env.JWT_SECRET = randomUUID();
  process.env.ADMIN_PASSCODE = randomUUID();
  const password = randomUUID();

  async function api(method, path, token, data, expected) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(data) });
    if (expected) assert.equal(response.status, expected, method + ' ' + path + ' returned ' + response.status);
    return { status: response.status, data: response.status === 204 ? null : await response.json() };
  }

  await api('POST', '/bookings', null, {}, 503);
  await connectDB();
  const account = name => ({ name, email: name + '@example.test', password });
  await api('POST', '/auth/admin-setup', null, account('denied'), 403);
  const admin = (await api('POST', '/auth/admin-setup', null,
    { ...account('admin'), passcode: process.env.ADMIN_PASSCODE }, 201)).data.token;
  await api('POST', '/auth/register', null, { ...account('alice'), role: 'admin' }, 201);
  const alice = (await api('POST', '/auth/login', null, account('alice'), 200)).data.token;
  const bob = (await api('POST', '/auth/register', null, account('bob'), 201)).data.token;
  assert.equal((await api('GET', '/auth/me', alice)).data.role, 'user');
  await api('GET', '/bookings/stats', alice, undefined, 403);
  await api('POST', '/rooms', alice, {}, 403);

  const movie = { title: 'Test', genre: 'Action', price: 80000, age: 'P',
    duration: 90, description: 'Test', showtimes: ['10:00'] };
  const movieId = (await api('POST', '/movies', admin, movie, 201)).data.id;
  await api('PUT', '/movies/' + movieId, admin, { ...movie, title: 'Edited' }, 200);
  assert.equal((await api('GET', '/movies/' + movieId)).data.title, 'Edited');
  const layout = { name: 'Room 1', rows: 4, cols: 10, vipRows: [1] };
  const roomId = (await api('POST', '/rooms', admin, layout, 201)).data.id;
  const slot = { movieId, roomId, startTime: new Date(Date.now() + 86400000),
    duration: 90, price: 80000, vipPrice: 110000 };
  const showtimeId = (await api('POST', '/showtimes', admin, slot, 201)).data.id;
  await api('POST', '/showtimes', admin, slot, 409);
  await api('DELETE', '/movies/' + movieId, admin, undefined, 409);
  const reserve = (token, seats) => api('POST', '/bookings', token, { showtimeId, seats, totalPrice: 1 });
  assert.equal((await reserve(alice, ['A01'])).status, 400);
  const results = await Promise.all([alice, bob].map(token => reserve(token, ['a1', 'B1'])));
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
  const winner = results.findIndex(r => r.status === 201);
  const owner = [alice, bob][winner];
  const other = [bob, alice][winner];
  const booking = results[winner].data;
  assert.equal(booking.totalPrice, 190000);
  await api('PUT', '/rooms/' + roomId, admin, { ...layout, rows: 1, vipRows: [] }, 400);
  await api('DELETE', '/showtimes/' + showtimeId, admin, undefined, 400);
  const stats = async () => (await api('GET', '/bookings/stats', admin, undefined, 200)).data;
  assert.equal((await stats()).totalRevenue, 190000);
  await mongoose.disconnect();
  await api('GET', '/showtimes/' + showtimeId, null, undefined, 503);
  assert.equal((await reserve(other, ['C1'])).status, 503);
  await connectDB();
  const seats = async () => (await api('GET', '/showtimes/' + showtimeId)).data.bookedSeats;
  assert.deepEqual(await seats(), ['A1', 'B1']);
  assert.equal((await api('GET', '/bookings/my-tickets', owner)).data.length, 1);
  assert.equal((await api('GET', '/bookings/my-tickets', other)).data.length, 0);
  const cancel = '/bookings/' + booking.id + '/cancel';
  await api('PATCH', cancel, other, {}, 403);
  await api('PATCH', cancel, owner, {}, 200);
  assert.deepEqual(await seats(), []);
  assert.equal((await stats()).totalRevenue, 0);
  assert.equal((await reserve(other, ['A1'])).status, 201);
});
