import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup as render } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import SeatMap from '../src/components/SeatMap';
import MatrixSeatMap from '../src/components/MatrixSeatMap';
import CountdownTimer from '../src/components/CountdownTimer';
import AdminNav from '../src/components/AdminNav';
import MovieCard, { MoviePoster } from '../src/components/MovieCard';
import OfferCard from '../src/components/OfferCard';
import { Loading, ErrorMessage } from '../src/components/Status';
import { readFileSync } from 'node:fs';

test('original SeatMap supports partial rows and disabled seats', () => {
  const props = { selectedSeats: ['A2'], occupiedSeats: ['A1'], onToggle() {} };
  for (const capacity of [1, 53, 60, 67, 125, 260]) {
    const html = render(h(SeatMap, { ...props, capacity }));
    assert.equal(html.match(/<button/g)?.length, capacity);
    assert.equal(html.match(/disabled=/g)?.length, 1);
  }
  const vip = render(h(MatrixSeatMap, { ...props, capacity: 53, rows: 6, cols: 10, vipRows: [5] }));
  assert.equal(vip.match(/<button/g)?.length, 53);
  assert.match(vip, /VIP F3/);
  assert.doesNotMatch(vip, /VIP F4/);
});

test('original timer, navigation, loading, poster and offers still render', () => {
  assert.match(render(h(CountdownTimer, { onExpire() {} })), /05:00/);
  const data = (file: string) => JSON.parse(readFileSync(new URL('../public/data/' + file + '.json', import.meta.url), 'utf8'))[0];
  const movie = data('movies');
  const offer = data('offers');
  const html = render(h(StaticRouter, { location: '/admin' }, h(AdminNav),
    h(MovieCard, { movie }), h(OfferCard, { offer }), h(Loading), h(ErrorMessage, { message: 'retry', onRetry() {} })));
  for (const part of ['/admin/phong', '/admin/suat-chieu', '/admin/phim', '/dat-ve/' + movie.id,
    '/uu-dai/' + offer.id, 'poster-orbit', 'poster-emoji', 'spinner', 'Thử lại']) assert.ok(html.includes(part));
});

test('all 27 films supply a poster for the booking summary with the original fallback', () => {
  const films = JSON.parse(readFileSync(new URL('../public/data/movies.json', import.meta.url), 'utf8'));
  assert.equal(films.length, 27);
  for (const movie of films) {
    const html = render(h(MoviePoster, { movie, showImage: true }));
    assert.equal(new URL(movie.poster_url).protocol, 'https:');
    assert.ok(html.includes('src="' + movie.poster_url + '"'), movie.title);
    assert.match(html, /poster-emoji/);
  }
});
