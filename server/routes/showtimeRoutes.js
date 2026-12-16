const express = require('express');
const router = express.Router();
const {
  getShowtimes,
  getShowtimeById,
  createShowtime,
  updateShowtime,
  deleteShowtime,
} = require('../controllers/showtimeController');
const { verifyToken, isAdmin } = require('../middleware/authMiddleware');

router.get('/', getShowtimes);
router.get('/:id', getShowtimeById);
router.post('/', verifyToken, isAdmin, createShowtime);
router.put('/:id', verifyToken, isAdmin, updateShowtime);
router.delete('/:id', verifyToken, isAdmin, deleteShowtime);

module.exports = router;
