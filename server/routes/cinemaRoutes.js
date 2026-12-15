const router = require('express').Router();
const { randomUUID } = require('crypto');
const Cinema = require('../models/Cinema');
const Room = require('../models/Room');
const { verifyToken, isAdmin } = require('../middleware/authMiddleware');

router.get('/', async (req, res, next) => {
  try {
    const cinemas = await Cinema.find().sort({ name: 1 });
    const counts = await Room.aggregate([{ $group: { _id: '$cinemaId', count: { $sum: 1 } } }]);
    const rooms = new Map(counts.map(c => [c._id, c.count]));
    res.json(cinemas.map(c => ({ ...c.toJSON(), rooms: rooms.get(c.id) || 0 })));
  } catch (err) {
    next(err);
  }
});

async function saveCinema(req, res, next) {
  try {
    const { name, city, address } = req.body;
    if (![name, city, address].every(field => typeof field === 'string' && field.trim())) {
      return res.status(400).json({ message: 'Cần nhập tên rạp, thành phố và địa chỉ' });
    }
    const cinema = req.params.id ? await Cinema.findById(req.params.id) : new Cinema({ _id: randomUUID() });
    if (!cinema) return res.status(404).json({ message: 'Không tìm thấy rạp' });
    cinema.set({ name, city, address });
    await cinema.save();
    const rooms = await Room.countDocuments({ cinemaId: cinema.id });
    res.status(req.params.id ? 200 : 201).json({ ...cinema.toJSON(), rooms });
  } catch (err) {
    next(err);
  }
}

router.post('/', verifyToken, isAdmin, saveCinema);
router.put('/:id', verifyToken, isAdmin, saveCinema);
module.exports = router;
