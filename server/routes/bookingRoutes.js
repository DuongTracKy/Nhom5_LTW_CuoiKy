const express = require('express');
const router = express.Router();
const {
  createBooking,
  getMyTickets,
  getAllBookings,
  getRevenueStats,
  cancelBooking,
} = require('../controllers/bookingController');
const { verifyToken, isAdmin } = require('../middleware/authMiddleware');

router.post('/', verifyToken, createBooking);
router.get('/my-tickets', verifyToken, getMyTickets);
router.get('/stats', verifyToken, isAdmin, getRevenueStats);
router.get('/', verifyToken, isAdmin, getAllBookings);
router.patch('/:id/cancel', verifyToken, cancelBooking);

module.exports = router;
