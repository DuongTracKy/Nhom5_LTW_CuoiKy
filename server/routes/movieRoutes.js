const router = require('express').Router();
const { randomUUID } = require('crypto');
const Movie = require('../models/Movie');
const Showtime = require('../models/Showtime');
const { guard, movieKey } = require('../services/writeGuard');
const { verifyToken, isAdmin } = require('../middleware/authMiddleware');

const handle = fn => (req, res, next) => fn(req, res).catch(next);

router.get('/', handle(async (req, res) => res.json(await Movie.catalog())));
router.get('/:id', handle(async (req, res) => {
  const movie = await Movie.lookup(req.params.id);
  if (!movie) return res.status(404).json({ message: 'Không tìm thấy phim' });
  res.json(movie);
}));

const save = handle(async (req, res) => {
  const id = req.params.id || randomUUID();
  const current = req.params.id ? await Movie.lookup(id) : null;
  if (req.params.id && !current) {
    return res.status(404).json({ message: 'Không tìm thấy phim' });
  }
  const { title, genre, duration, age, price, description, showtimes } = { ...current, ...req.body };
  if (![title, genre, age, description].every(v => typeof v === 'string' && v.trim()) ||
      !Number.isInteger(duration) || duration < 1 || duration > 1440 ||
      !Number.isFinite(price) || price <= 0 || !Array.isArray(showtimes) ||
      !showtimes.length || !showtimes.every(t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) {
    return res.status(400).json({ message: 'Thông tin phim hoặc giờ chiếu không hợp lệ' });
  }
  await Movie.updateOne({ _id: id }, { $set: {
    title: title.trim(), genre: genre.trim(), duration, age, price, description, showtimes,
  } }, { upsert: true });
  res.status(req.params.id ? 200 : 201).json(await Movie.lookup(id));
});

router.post('/', verifyToken, isAdmin, save);
router.put('/:id', verifyToken, isAdmin, guard(req => [movieKey(req.params.id)], save));
router.delete('/:id', verifyToken, isAdmin, guard(req => [movieKey(req.params.id)], async (req, res) => {
  const { id } = req.params;
  if (!(await Movie.lookup(id))) return res.status(404).json({ message: 'Không tìm thấy phim' });
  if (await Showtime.exists({ movieId: id })) {
    return res.status(409).json({ message: 'Phim đang có suất chiếu, không thể xóa' });
  }
  await Movie.updateOne({ _id: id }, { $set: { deleted: true } }, { upsert: true });
  res.status(204).end();
}));

module.exports = router;
