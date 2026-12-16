// Model the two Vercel roots on different loopback ports, including a real Vite build.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { resolve, extname } = require('node:path');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright-core');
const backend = createRequire(resolve(__dirname, '../../server/package.json'));
const { MongoMemoryServer } = backend('mongodb-memory-server-core');
const mongoose = backend('mongoose');
const express = backend('express');
const root = resolve(__dirname, '..');

test('frontend and Function on separate origins', { timeout: 60000 }, async t => {
  const { build } = await import('vite');
  const mongo = await MongoMemoryServer.create();
  const web = express();
  const frontend = web.listen(0, '127.0.0.1');
  let api, browser;
  t.after(async () => {
    await browser?.close();
    frontend.close();
    api?.close();
    await mongoose.disconnect();
    await mongo.stop();
  });
  await once(frontend, 'listening');
  const origin = 'http://127.0.0.1:' + frontend.address().port;
  delete process.env.CGV_CATALOG_DIR;
  Object.assign(process.env, {
    VERCEL: '1', CLIENT_URL: origin, MONGO_URI: mongo.getUri('two_origins'),
    JWT_SECRET: randomUUID(), ADMIN_PASSCODE: randomUUID(),
  });
  api = backend('./server').listen(0, '127.0.0.1');
  await once(api, 'listening');
  const apiOrigin = 'http://127.0.0.1:' + api.address().port;
  const vite = () => build({ root, configLoader: 'runner', logLevel: 'silent', build: { write: false } });

  await t.test('Vercel build validates API URL and embeds the HTTPS endpoint', async () => {
    for (const bad of ['', 'https://api.example.test', 'http://localhost:5000/api']) {
      process.env.VITE_API_URL = bad;
      await assert.rejects(vite, /VITE_API_URL/);
    }
    process.env.VITE_API_URL = 'https://api.example.test/api';
    const { output } = await vite();
    assert.ok(output.some(file => file.code?.includes(process.env.VITE_API_URL)));
    assert.ok(output.every(file => !file.code?.includes(process.env.JWT_SECRET)));
  });

  // Loopback HTTP only for the local browser. The backend still runs as a Function.
  delete process.env.VERCEL;
  process.env.VITE_API_URL = apiOrigin + '/api/';
  const { output } = await vite();
  const files = new Map(output.map(file => ['/' + file.fileName, file.code ?? file.source]));
  const [rule] = require('../vercel.json').rewrites;
  const spa = new RegExp('^' + rule.source + '$');
  web.use(express.static(resolve(root, 'public')));
  web.get('*', (req, res) => {
    const file = files.has(req.path) ? req.path : spa.test(req.path) ? rule.destination : null;
    if (!file) return res.sendStatus(404);
    res.type(extname(file)).send(files.get(file));
  });

  await t.test('SPA fallback excludes API and missing assets', async () => {
    for (const path of ['/api', '/api/auth/me', '/assets/missing.js', '/data/missing.json']) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 404);
      assert.doesNotMatch(response.headers.get('content-type'), /html/);
    }
    assert.ok(Array.isArray(await (await fetch(origin + '/data/offers.json')).json()));
    const missing = await fetch(apiOrigin + '/api/unknown');
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get('content-type'), /json/);
  });

  const email = 'admin@example.test';
  const password = randomUUID();
  const setup = await fetch(apiOrigin + '/api/auth/admin-setup', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Admin', email, password, passcode: process.env.ADMIN_PASSCODE }),
  });
  assert.equal(setup.status, 201);
  const movie = backend('./config/catalog').movies[0];
  const room = await mongoose.model('Room').create({
    name: 'Test', cinemaId: 'rap-ha-noi', rows: 4, cols: 5,
  });
  const slot = await mongoose.model('Showtime').create({
    movieId: movie.id, roomId: room.id, startTime: new Date(Date.now() + 86400000),
    endTime: new Date(Date.now() + 93600000), price: 80000, vipPrice: 110000,
  });

  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.name));
  await page.route('**/*', route => [origin, apiOrigin].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  async function reload(path) {
    await page.goto(origin + path);
    const response = await page.reload();
    assert.equal(response.status(), 200);
    await page.locator('main').first().waitFor();
    assert.equal(new URL(page.url()).pathname, path.split('?')[0]);
  }
  await t.test('login, Admin, booking and ticket refresh over CORS', async () => {
    await reload('/dang-nhap');
    await page.locator('form input[type=email]').first().fill(email);
    await page.locator('form input[type=password]').first().fill(password);
    await page.locator('form button[type=submit]').first().click();
    await page.waitForURL(origin + '/admin');
    await reload('/admin/phong');
    await page.locator('details summary').waitFor();
    await reload('/phim/' + movie.id);
    await reload('/dat-ve/' + movie.id + '?showtimeId=' + slot.id);
    await page.locator('button[title="Ghế thường A1"]').click();
    await page.locator('input[type=tel]').fill('0'.repeat(10));
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(origin + '/ve-cua-toi');
    await page.reload();
    await page.locator('.ticket-card').first().waitFor();
    assert.equal(await mongoose.model('Booking').countDocuments({ status: 'paid' }), 1);
    assert.deepEqual(errors, []);
  });
});
