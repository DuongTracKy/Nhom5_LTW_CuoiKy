const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const { chromium } = require('playwright-core');
const backend = createRequire(resolve(__dirname, '../../server/package.json'));
const { MongoMemoryServer } = backend('mongodb-memory-server-core');
const mongoose = backend('mongoose');

test('Cinema coursework with the production client and isolated mongod', { timeout: 90000 }, async t => {
  const mongo = await MongoMemoryServer.create();
  let http, browser;
  t.after(async () => {
    await browser?.close();
    http?.close();
    await mongoose.disconnect();
    await mongo.stop();
  });
  for (const key of ['VERCEL', 'VERCEL_ENV', 'CGV_CATALOG_DIR']) delete process.env[key];
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGO_URI: mongo.getUri('cgv_demo'),
    JWT_SECRET: randomUUID(), ADMIN_PASSCODE: randomUUID(),
  });
  const { firstDay } = await backend('./scripts/seedDemo').seed(process.env.MONGO_URI);
  http = backend('./server').listen(0, '127.0.0.1');
  await once(http, 'listening');
  const host = 'http://127.0.0.1:' + http.address().port;
  const request = async (method, path, status, token, body) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = await fetch(host + '/api/' + path, { method, headers, body: JSON.stringify(body) });
    assert.equal(r.status, status, method + ' ' + path + ' returned ' + r.status);
    if (status !== 204) return r.json();
  };
  const password = randomUUID();
  const admin = (await request('POST', 'auth/admin-setup', 201, null, {
    name: 'Admin', email: 'admin@example.test', passcode: process.env.ADMIN_PASSCODE, password,
  })).token;
  const { token } = await request('POST', 'auth/register', 201, null, {
    name: 'Viewer', email: 'viewer@example.test', password,
  });
  const movie = (await request('GET', 'movies', 200))[0];
  const slots = await request('GET', 'showtimes?movieId=' + movie.id, 200);
  const slot = slots.at(-1);
  const phone = '0'.repeat(10);

  await t.test('JWT, bcrypt, cinema CRUD and room references', async () => {
    const payload = backend('jsonwebtoken').verify(token, process.env.JWT_SECRET);
    assert.deepEqual(Object.keys(payload).sort(), ['exp', 'iat', 'id', 'role']);
    assert.equal(payload.exp - payload.iat, 86400);
    const user = await mongoose.model('User').findById(payload.id).select('+password');
    assert.ok(await backend('bcryptjs').compare(password, user.password));
    const site = { name: 'Studio', address: 'Demo', city: 'Hà Nội' };
    const added = await request('POST', 'cinemas', 201, admin, site);
    const path = 'cinemas/' + added.id;
    await request('DELETE', path, 403, token);
    await request('DELETE', 'cinemas/' + slot.room.cinemaId, 409, admin);
    const changed = await request('PUT', path, 200, admin, { ...site, name: 'Edited' });
    assert.equal(changed.name, 'Edited');
    await request('DELETE', path, 204, admin);
    assert.equal((await request('GET', 'cinemas', 200)).length, 3);
    await request('DELETE', path, 404, admin);
  });

  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ timezoneId: 'America/New_York' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.name));
  await page.route('**/*', r => r.request().url().startsWith(host + '/') ? r.continue() : r.abort());
  const detail = host + '/phim/' + movie.id;
  const booking = host + '/dat-ve/' + movie.id + '?showtimeId=' + slot.id;
  const regular = page.locator('[title="Ghế thường A1"]');
  const vip = page.locator('[title="Ghế VIP D1"]');
  const amount = async () => Number((await page.locator('.total-line strong').innerText()).replace(/\D/g, ''));
  const stats = () => request('GET', 'bookings/stats', 200, admin);
  await t.test('guest filters, trailer URL, login preserves a non-default session, F5 and 404', async () => {
    await page.goto(host + '/missing-page');
    await page.locator('h1').filter({ hasText: '404' }).waitFor();
    await page.goto(host + '/phim');
    await page.locator('.movie-card').first().waitFor();
    await page.getByLabel('Tên phim').fill(movie.title.toLowerCase());
    await page.getByLabel('Thể loại').selectOption(movie.genre);
    await page.getByLabel('Lịch chiếu', { exact: false }).first().selectOption('Sắp chiếu');
    await page.locator('input[type=date]').fill('2000-01-01');
    assert.equal(await page.locator('.movie-card').count(), 0);
    await page.locator('input[type=date]').fill(firstDay);
    await page.getByText('Chi tiết', { exact: true }).click();
    await page.waitForURL(detail);
    assert.equal(await page.locator('.movie-trailer').getAttribute('src'),
      'https://www.youtube-nocookie.com/embed/' + movie.trailer_youtube_key);
    await page.locator('.showtime-chip-rich').last().click();
    await page.waitForURL(host + '/dang-nhap');
    await page.locator('form input[type=email]').first().fill('viewer@example.test');
    await page.locator('form input[type=password]').first().fill(password);
    await page.locator('form button[type=submit]').first().click();
    await page.waitForURL(booking);
    await page.reload();
    await vip.waitFor();
    assert.equal(await page.locator('.booking-summary .mini-poster img').getAttribute('src'), movie.poster_url);
    assert.equal(await page.locator('.filter-bar select').inputValue(), slot.room.cinemaId);
  });
  await t.test('VIP, eight-seat limit, total, confirmation, conflict, revenue and cancellation', async () => {
    await vip.click();
    for (let i = 1; i <= 8; i++) await page.locator('[title="Ghế thường A' + i + '"]').click();
    await page.getByText(/Chỉ được chọn tối đa 8/).waitFor();
    assert.equal(await page.locator('.seat.selected').count(), 8);
    assert.equal(await amount(), slot.price * 7 + slot.vipPrice);
    for (let i = 2; i <= 7; i++) await page.locator('[title="Ghế thường A' + i + '"]').click();
    assert.equal(await amount(), slot.price + slot.vipPrice);
    await page.locator('input[type=tel]').fill(phone);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(host + '/ve-cua-toi');
    await page.locator('.ticket-card').filter({ hasText: 'D1' }).waitFor();
    const conflict = await request('POST', 'bookings', 409, admin, { showtimeId: slot.id, seats: ['D1'], phone });
    assert.deepEqual(conflict.conflictSeats, ['D1']);
    assert.match(conflict.message, /D1/);
    const summary = await stats();
    assert.equal(summary.revenueByMovie[0].movieId, movie.id);
    assert.equal(summary.revenueByMovie[0].revenue, slot.price + slot.vipPrice);
    assert.equal(summary.revenueByDate[0].tickets, 2);
    await page.locator('.ticket-cancel-row button').first().click();
    await page.getByRole('button', { name: 'Đồng ý hủy' }).click();
    await page.locator('.ticket-status-cancelled').waitFor();
    assert.equal((await stats()).totalRevenue, 0);
  });
  await t.test('five-minute expiry returns to the movie and clears the selected seats', async () => {
    await page.clock.install();
    await page.goto(booking);
    await regular.click();
    await page.clock.fastForward(295000);
    assert.equal(page.url(), booking);
    await page.clock.fastForward(6000);
    await page.waitForURL(detail);
    await page.getByRole('button', { name: 'Bắt đầu lại' }).click();
    await page.waitForURL(booking);
    await regular.waitFor();
    assert.equal(await amount(), 0);
    assert.equal(await page.locator('.seat.selected').count(), 0);
    assert.deepEqual(errors, []);
  });
  await t.test('admin pagination is stable and the legacy list still works', async () => {
    await request('POST', 'bookings', 201, token, { showtimeId: slot.id, seats: ['D1'], phone });
    await request('GET', 'bookings?page=1', 403, token);
    for (const query of ['page=0', 'page=x', 'limit=51', 'limit=1&limit=2']) {
      await request('GET', 'bookings?' + query, 400, admin);
    }
    const all = await request('GET', 'bookings', 200, admin);
    const first = await request('GET', 'bookings?page=1&limit=1', 200, admin);
    const last = await request('GET', 'bookings?page=2&limit=1', 200, admin);
    assert.deepEqual([first.hasNext, last.hasNext], [true, false]);
    assert.deepEqual([...first.items, ...last.items], all);
  });
});
