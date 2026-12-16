// Run after building the client. Only use the loopback test database created here.
const { chromium } = require('playwright-core');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const test = require('node:test');
const serverRequire = createRequire(resolve(__dirname, '../../server/package.json'));
const { MongoMemoryServer } = serverRequire('mongodb-memory-server-core');
const mongoose = serverRequire('mongoose');
delete process.env.CGV_CATALOG_DIR;
delete process.env.MONGO_URI;
delete process.env.VERCEL;
const { connectDB } = serverRequire('./config/db');
const app = serverRequire('./server');

test('Edge: two browsers, booking, seat refresh and cinema administration', async t => {
  const mongo = await MongoMemoryServer.create();
  const http = app.listen(0, '127.0.0.1');
  let browser;
  t.after(async () => {
    await browser?.close();
    http.close();
    await mongoose.disconnect();
    await mongo.stop();
  });
  await once(http, 'listening');
  const origin = 'http://127.0.0.1:' + http.address().port;
  process.env.MONGO_URI = mongo.getUri('ui');
  process.env.JWT_SECRET = randomUUID();
  process.env.ADMIN_PASSCODE = randomUUID();
  await connectDB();
  const movie = serverRequire('../client/public/data/movies.json')[0];
  const slots = [];
  for (const city of ['rap-ha-noi', 'rap-hcm']) {
    const room = await mongoose.model('Room').create({
      name: 'Screen 1', rows: 4, cols: 5, vipRows: [1], cinemaId: city,
    });
    for (const day of [2, 3]) {
      const startTime = new Date(Date.now() + day * 86400000);
      slots.push(await mongoose.model('Showtime').create({
        movieId: movie.id, roomId: room.id, startTime,
        endTime: new Date(+startTime + 7200000), price: 80000, vipPrice: 100000,
      }));
    }
  }
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  async function pageFor(name) {
    const page = await browser.newPage({ timezoneId: 'America/New_York' });
    page.setDefaultTimeout(8000);
    page.on('pageerror', err => errors.push(err.name));
    await page.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
    await page.goto(origin + '/dang-ky');
    const pw = randomUUID();
    for (const [i, val] of [name, name + '@example.test', pw, pw].entries()) {
      await page.locator('form input').nth(i).fill(val);
    }
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(origin + '/');
    return page;
  }

  const alice = await pageFor('alice');
  const bob = await pageFor('bob');
  const phone = '0'.repeat(10);
  const bookingUrl = origin + '/dat-ve/' + movie.id;
  const free = 'button[title="Ghế thường A1"]';
  const occupied = 'button[title="Ghế A1 đã đặt"]';
  const filter = '.filter-bar select';
  await bob.clock.install();
  await bob.addInitScript(() => {
    const polling = new Set();
    const start = window.setInterval.bind(window);
    const clear = window.clearInterval.bind(window);
    window.setInterval = (fn, ms, ...args) => {
      const id = start(fn, ms, ...args);
      if (ms === 15000) polling.add(id);
      return id;
    };
    window.clearInterval = id => { polling.delete(id); clear(id); };
    window.pollCount = () => polling.size;
  });

  await t.test('cinema, date, expiry and restart', async () => {
    await bob.goto(bookingUrl + '?showtimeId=' + slots[2].id);
    await bob.locator(free).waitFor();
    assert.equal(await bob.locator(filter).inputValue(), 'rap-hcm');
    assert.equal(await bob.locator('.date-chip').count(), 2);
    await bob.locator('.date-chip').last().click();
    await bob.locator(free).waitFor();
    assert.equal(await bob.locator('.date-chip').last().getAttribute('aria-pressed'), 'true');
    for (let n = 0; n < 5; n++) {
      await bob.locator(free).click();
      await bob.clock.fastForward(301000);
      await bob.getByRole('button', { name: 'Bắt đầu lại' }).click();
      await bob.locator(free).waitFor();
      assert.equal(await bob.evaluate(() => window.pollCount()), 1);
      assert.equal(await bob.locator(free).getAttribute('aria-pressed'), 'false');
    }
    await bob.locator(filter).selectOption('rap-ha-noi');
    await bob.locator(free).waitFor();
    assert.equal(await bob.evaluate(() => window.pollCount()), 1);
  });

  await t.test('phone, booking, periodic synchronization and session reload', async () => {
    await alice.goto(bookingUrl + '?showtimeId=' + slots[0].id);
    await alice.locator(free).click();
    await bob.locator(free).click();
    await alice.locator('form button[type=submit]').click();
    await alice.getByText(/Số điện thoại phải/).waitFor();
    await alice.locator('input[type=tel]').fill(phone);
    await alice.locator('form button[type=submit]').click();
    await alice.waitForURL(origin + '/ve-cua-toi');
    await alice.locator('.ticket-card').waitFor();
    await alice.reload();
    await alice.locator('.ticket-card').filter({ hasText: phone }).waitFor();
    await bob.clock.fastForward(16000);
    await bob.locator(occupied).waitFor();
    assert.ok(await bob.locator(occupied).isDisabled());
    await alice.locator('.ticket-cancel-row button').first().click();
    await alice.getByRole('button', { name: 'Đồng ý hủy' }).click();
    await alice.locator('.ticket-status-cancelled').waitFor();
    await bob.evaluate(() => window.dispatchEvent(new Event('focus')));
    await bob.locator(free).waitFor();
    await bob.locator('a[href="/ve-cua-toi"]').first().click();
    await bob.waitForURL(origin + '/ve-cua-toi');
    assert.equal(await bob.evaluate(() => window.pollCount()), 0);
  });

  await t.test('two browsers submit the same seat and change showtimes', async () => {
    const pages = [alice, bob];
    await Promise.all(pages.map(async page => {
      await page.goto(bookingUrl + '?showtimeId=' + slots[2].id);
      await page.locator(free).click();
      await page.locator('input[type=tel]').fill(phone);
    }));
    const responses = pages.map(page => page.waitForResponse(r =>
      r.url() === origin + '/api/bookings' && r.request().method() === 'POST'));
    await Promise.all(pages.map(page => page.locator('form button[type=submit]').click()));
    assert.deepEqual((await Promise.all(responses)).map(r => r.status()).sort(), [201, 409]);
    for (const page of pages) {
      await page.goto(bookingUrl + '?showtimeId=' + slots[2].id);
      await page.locator(occupied).waitFor();
      await page.locator('.date-chip').last().click();
      await page.locator(free).waitFor();
    }
  });

  await t.test('admin cinema and filtered rooms', async () => {
    const admin = await mongoose.model('User').findOne({ name: 'alice' });
    admin.role = 'admin';
    await admin.save();
    await alice.goto(origin + '/admin/phong');
    await alice.locator('details summary').click();
    const form = alice.locator('details form');
    for (const [i, val] of ['Studio', 'Hà Nội', 'Test'].entries()) {
      await form.locator('input').nth(i).fill(val);
    }
    await form.getByRole('button', { name: 'Lưu rạp' }).click();
    await form.getByText('Đã lưu thông tin rạp.').waitFor();
    await alice.goto(origin + '/admin/suat-chieu');
    await alice.locator('form select').first().selectOption('rap-hcm');
    const options = alice.locator('form select').nth(2).locator('option');
    await options.first().waitFor({ state: 'attached' });
    assert.equal(await options.count(), 1);
    assert.equal(await options.first().getAttribute('value'), String(slots[2].roomId));
    assert.equal(await alice.locator('form select').nth(2).inputValue(), String(slots[2].roomId));
    await alice.goto(origin + '/rap');
    await alice.locator('.cinema-card').filter({ hasText: 'Studio' }).getByText(/0 phòng/).waitFor();
  });
  await t.test('public navigation and mobile view', async () => {
    await alice.setViewportSize({ width: 390, height: 844 });
    for (const path of ['/', '/phim', '/phim/' + movie.id, '/uu-dai', '/rap']) {
      await alice.goto(origin + path);
      await alice.locator('main').first().waitFor();
      assert.equal(new URL(alice.url()).pathname, path);
    }
  });
  assert.deepEqual(errors, []);
});
