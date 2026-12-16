import test from 'node:test';
import assert from 'node:assert/strict';
import { cinemaDate } from '../src/utils/cinemaTime';

test('Đổi ngày theo giờ Việt Nam, kể cả trên trình duyệt ở múi giờ khác', () => {
  assert.equal(cinemaDate('2026-12-15T16:59:59Z'), '2026-12-15');
  assert.equal(cinemaDate('2026-12-15T17:00:00Z'), '2026-12-16');
});
