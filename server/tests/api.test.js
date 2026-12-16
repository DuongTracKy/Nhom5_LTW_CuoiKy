const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const mongoose = require('mongoose');
delete process.env.CGV_CATALOG_DIR;
delete process.env.MONGO_URI;
const app = require('../server');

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

  await api('POST', '/bookings', null, {}, 401);
  const account = name => ({ name, email: name + '@example.test', password });
  await api('POST', '/auth/admin-setup', null, account('denied'), 403);
  const attempts = await Promise.all(['admin', 'second'].map(name =>
    api('POST', '/auth/admin-setup', null, { ...account(name), passcode: process.env.ADMIN_PASSCODE })));
  const admins = attempts.filter(result => result.status === 201);
  assert.equal(admins.length, 1);
  assert.ok(attempts.some(result => [403, 409].includes(result.status)));
  const admin = admins[0].data.token;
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
  const layout = { cinemaId: 'rap-ha-noi', name: 'Room 1', rows: 4, cols: 10, vipRows: [1] };
  const roomId = (await api('POST', '/rooms', admin, layout, 201)).data.id;
  const slot = { movieId, roomId, startTime: new Date(Date.now() + 86400000),
    duration: 90, price: 80000, vipPrice: 110000 };
  const showtimeId = (await api('POST', '/showtimes', admin, slot, 201)).data.id;
  await api('POST', '/showtimes', admin, slot, 409);
  await api('DELETE', '/movies/' + movieId, admin, undefined, 409);
  const reserve = (token, seats) => api('POST', '/bookings', token, { showtimeId, seats, phone: '0'.repeat(10), totalPrice: 1 });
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
  // The next request reconnects without a call from the local listener.
  await api('GET', '/showtimes/' + showtimeId, null, undefined, 200);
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

  const Booking = mongoose.model('Booking');
  const Showtime = mongoose.model('Showtime');
  const Room = mongoose.model('Room');
  const phone = '0'.repeat(10);
  const buy = (id, seats, contact = phone) =>
    api('POST', '/bookings', alice, { showtimeId: id, seats, phone: contact });
  const atDay = days => new Date(Date.now() + days * 86400000);
  const addSlot = async (days, changes = {}) =>
    (await api('POST', '/showtimes', admin, { ...slot, startTime: atDay(days), ...changes }, 201)).data.id;
  const codes = results => results.map(r => r.status).sort();

  await t.test('JWT and cinema administration', async () => {
    await api('POST', '/auth/login', null, { ...account('alice'), password: randomUUID() }, 401);
    await api('POST', '/auth/register', null, account('alice'), 400);
    await api('POST', '/cinemas', alice, {}, 403);
    await api('GET', '/auth/me', randomUUID(), undefined, 401);
    await api('POST', '/auth/admin-setup', null, account('late'), 403);
    const cinema = { name: 'Test', city: 'Hà Nội', address: 'Demo' };
    const created = (await api('POST', '/cinemas', admin, cinema, 201)).data;
    await api('PUT', '/cinemas/' + created.id, admin, { ...cinema, name: 'Updated' }, 200);
    const local = { ...layout, cinemaId: created.id };
    const second = (await api('POST', '/rooms', admin, local, 201)).data.id;
    await api('POST', '/rooms', admin, local, 400);
    await api('POST', '/rooms', admin, { ...layout, cinemaId: 'missing' }, 400);
    await api('PUT', '/rooms/' + second, admin, { ...local, name: 'Renamed' }, 200);
    const cinemas = (await api('GET', '/cinemas')).data;
    assert.equal(cinemas.find(c => c.id === created.id).rooms, 1);
    assert.equal(cinemas.find(c => c.id === created.id).name, 'Updated');
    const list = (await api('GET', '/rooms?cinemaId=' + created.id)).data;
    assert.deepEqual(list.map(r => r.id), [second]);
    const otherSlot = await addSlot(1, { roomId: second });
    const filter = '/showtimes?cinemaId=' + created.id;
    assert.deepEqual((await api('GET', filter)).data.map(s => s.id), [otherSlot]);
    await api('DELETE', '/rooms/' + second, admin, undefined, 400);
    await api('PUT', '/showtimes/' + otherSlot, admin, { ...slot, roomId: second, startTime: atDay(2) }, 200);
    await api('DELETE', '/showtimes/' + otherSlot, admin, undefined, 200);
    await api('DELETE', '/rooms/' + second, admin, undefined, 200);
    const tmp = (await api('POST', '/movies', admin, movie, 201)).data.id;
    await api('DELETE', '/movies/' + tmp, admin, undefined, 204);
    await api('GET', '/movies/' + tmp, null, undefined, 404);
  });

  await t.test('partial movie edits retain original metadata and other fields', async () => {
    const original = require('../config/catalog').movies[0];
    const path = '/movies/' + original.id;
    await api('PUT', path, alice, { title: 'Denied' }, 403);
    const edited = await api('PUT', path, admin, { title: 'New title' }, 200);
    assert.deepEqual(edited.data, { ...original, title: 'New title' });
    await api('PUT', path, admin, { duration: -1 }, 400);
    assert.deepEqual((await api('GET', path)).data, edited.data);
  });

  await t.test('capacity-only room rejects seats outside a partial final row', async () => {
    const legacy = { name: '53 seats', cinemaId: layout.cinemaId, capacity: 53 };
    const room = (await api('POST', '/rooms', admin, legacy, 201)).data;
    assert.deepEqual([room.rows, room.cols, room.capacity], [6, 10, 53]);
    const id = await addSlot(14, { roomId: room.id });
    assert.equal((await buy(id, ['F4'])).status, 400);
    assert.equal((await buy(id, ['F3'])).status, 201);
    await api('PUT', '/rooms/' + room.id, admin, { ...legacy, capacity: 52 }, 400);
  });

  await t.test('invalid contact, room limits, prices and cancellation window', async () => {
    const id = await addSlot(3);
    for (const contact of ['', 'invalid', null]) assert.equal((await buy(id, ['A2'], contact)).status, 400);
    await api('POST', '/bookings', alice, { showtimeId: id, seats: ['A1'] }, 400);
    assert.equal((await buy(id, ['Z1'])).status, 400);
    const eight = Array.from({ length: 8 }, (_, i) => 'A' + (i + 1));
    assert.equal((await buy(id, [...eight, 'A9'])).status, 400);
    const ticket = (await buy(id, eight)).data;
    assert.equal(ticket.totalPrice, 8 * slot.price);
    assert.equal(ticket.phone, phone);
    assert.equal(ticket.snapshot.cinemaId, layout.cinemaId);
    assert.equal(ticket.snapshot.movieTitle, 'Edited');
    const oldSlot = await addSlot(-1);
    assert.equal((await buy(oldSlot, ['B1'])).status, 400);
    const near = await addSlot(0, { startTime: new Date(Date.now() + 3600000) });
    const nearTicket = (await buy(near, ['B1'])).data;
    await api('PATCH', '/bookings/' + nearTicket.id + '/cancel', alice, {}, 400);
  });

  await t.test('legacy seat A01, ticket without phone and unassigned room', async () => {
    const id = await addSlot(4);
    const user = (await api('GET', '/auth/me', alice)).data;
    const old = await Booking.create({ showtimeId: id, userId: user.id, totalPrice: 80000, seats: ['A01'] });
    assert.deepEqual((await api('GET', '/showtimes/' + id)).data.bookedSeats, ['A1']);
    assert.equal((await buy(id, ['A1'])).status, 409);
    await api('PATCH', '/bookings/' + old.id + '/cancel', alice, {}, 200);
    assert.equal((await buy(id, ['A1'])).status, 201);
    const legacy = await Room.create({ name: 'Legacy', rows: 3, cols: 4 });
    await api('POST', '/showtimes', admin, { ...slot, roomId: legacy.id }, 400);
    await api('PUT', '/rooms/' + legacy.id, admin, { ...layout, name: 'Legacy' }, 200);
    assert.equal((await Room.findById(legacy.id)).cinemaId, layout.cinemaId);
  });

  await t.test('overlapping schedules and blocked room reassignment', async () => {
    const first = atDay(5);
    const second = new Date(first.getTime() + 3600000);
    const requests = [first, second].map(startTime =>
      api('POST', '/showtimes', admin, { ...slot, startTime, duration: 1 }));
    assert.deepEqual(codes(await Promise.all(requests)), [201, 409]);
    await api('PUT', '/rooms/' + roomId, admin, { ...layout, cinemaId: 'rap-hcm' }, 409);
  });

  await t.test('partial overlap and concurrent buyers', async () => {
    const id = await addSlot(6);
    const pair = await Promise.all([buy(id, ['A1', 'A2']), buy(id, ['A2', 'A3'])]);
    assert.deepEqual(codes(pair), [201, 409]);
    assert.equal((await Booking.getBookedSeats(id)).length, 2);
    const results = await Promise.all(Array.from({ length: 16 }, () => buy(id, ['B1'])));
    assert.equal(results.filter(r => r.status === 201).length, 1);
    assert.equal(results.filter(r => r.status === 409).length, 15);
    assert.equal(await Booking.countDocuments({ showtimeId: id, seats: 'B1', status: 'paid' }), 1);
    const cancel = '/bookings/' + results.find(r => r.status === 201).data.id + '/cancel';
    const cancelled = await Promise.all([0, 1].map(() => api('PATCH', cancel, alice, {})));
    assert.equal(cancelled.filter(r => r.status === 200).length, 1);
  });

  await t.test('no dangling tickets when showtime is being removed', async () => {
    for (let day = 7; day < 12; day++) {
      const id = await addSlot(day);
      const remove = () => api('DELETE', '/showtimes/' + id, admin);
      const results = await Promise.all(day % 2 ? [buy(id, ['C1']), remove()] : [remove(), buy(id, ['C1'])]);
      const exists = Boolean(await Showtime.exists({ _id: id }));
      assert.deepEqual(codes(results), exists ? [201, 400] : [200, 404]);
      assert.equal(await Booking.countDocuments({ showtimeId: id }), exists ? 1 : 0);
    }
  });

  await t.test('Vietnam revenue day boundary and cancelled tickets', async () => {
    const user = (await api('GET', '/auth/me', alice)).data;
    for (const [seat, time, totalPrice, status] of [
      ['D1', '16:59', 80000, 'paid'], ['D2', '17:01', 100000, 'paid'],
      ['D3', '17:03', 90000, 'cancelled'],
    ]) {
      await Booking.create({ showtimeId, userId: user.id, seats: [seat], status,
        totalPrice, createdAt: new Date('2001-12-15T' + time + ':00Z') });
    }
    const daily = (await stats()).revenueByDate;
    assert.equal(daily.find(day => day.date === '2001-12-15').revenue, 80000);
    assert.equal(daily.find(day => day.date === '2001-12-16').revenue, 100000);
  });
  await t.test('price changed between seat selection and confirmation', async () => {
    const id = await addSlot(12);
    const detail = (await api('GET', '/showtimes/' + id)).data;
    await api('PUT', '/showtimes/' + id, admin, { ...slot, startTime: atDay(12), price: 90000 }, 200);
    await api('POST', '/bookings', alice, { showtimeId: id, seats: ['A1'], phone, version: detail.version }, 409);
    assert.equal(await Booking.countDocuments({ showtimeId: id }), 0);
  });
  assert.equal(await mongoose.model('WriteGuard').countDocuments(), 0);
});
