const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Showtime = require('../models/Showtime');
const Room = require('../models/Room');

const Cinema = require('../models/Cinema');
const Movie = require('../models/Movie');
const { guard, slotKey, roomKey } = require('../services/writeGuard');

const bookingVersion = require('../services/bookingVersion');
const MAX_SEATS = 8;
const CANCEL_LIMIT_MS = 2 * 60 * 60 * 1000;

const parseSeat = (seat) => {
  const match = /^([A-Z])([1-9]\d?)$/.exec(seat);
  if (!match) return null;
  return { rowIndex: match[1].charCodeAt(0) - 65, col: Number(match[2]) };
};

const createBooking = guard(req => [slotKey(req.body.showtimeId)], async (req, res, next) => {
  const { showtimeId } = req.body;
  if (typeof showtimeId !== 'string' || !mongoose.isValidObjectId(showtimeId)) {
    return res.status(400).json({ message: 'showtimeId không hợp lệ' });
  }
  const slot = await Showtime.findById(showtimeId).select('roomId');
  if (!slot) return res.status(404).json({ message: 'Không tìm thấy suất chiếu' });
  return guard(() => [roomKey(slot.roomId)], bookInRoom)(req, res, next);
});

const bookInRoom = async (req, res, next) => {
  try {
    const { showtimeId, seats, phone } = req.body;
    if (typeof phone !== 'string' || !/^0\d{9}$/.test(phone.trim())) {
      return res.status(400).json({ message: 'Số điện thoại phải có 10 chữ số và bắt đầu bằng 0' });
    }

    if (!Array.isArray(seats) || seats.length === 0) {
      return res.status(400).json({ message: 'Vui lòng chọn ít nhất 1 ghế' });
    }

    if (seats.some((s) => typeof s !== 'string')) {
      return res.status(400).json({ message: 'Mã ghế không hợp lệ' });
    }
    const seatList = [...new Set(seats.map((s) => String(s).trim().toUpperCase()))];
    if (seatList.length > MAX_SEATS) {
      return res.status(400).json({ message: `Chỉ được đặt tối đa ${MAX_SEATS} ghế mỗi lần` });
    }

    const showtime = await Showtime.findById(showtimeId);
    if (!showtime) {
      return res.status(404).json({ message: 'Không tìm thấy suất chiếu' });
    }
    if (showtime.startTime.getTime() <= Date.now()) {
      return res.status(400).json({ message: 'Suất chiếu đã bắt đầu, không thể đặt vé' });
    }
    const room = await Room.findById(showtime.roomId);
    if (!room) {
      return res.status(404).json({ message: 'Không tìm thấy phòng chiếu' });
    }

    const cinema = room.cinemaId && await Cinema.findById(room.cinemaId);
    if (!cinema || !Number.isInteger(room.rows) || !Number.isInteger(room.cols)) {
      return res.status(409).json({ message: 'Phòng chưa có rạp hoặc sơ đồ ghế hợp lệ' });
    }
    if (req.body.version !== undefined && req.body.version !== bookingVersion(showtime, room)) {
      return res.status(409).json({ message: 'Suất chiếu hoặc giá đã đổi. Hãy kiểm tra lại trước khi đặt.' });
    }
    const movie = await Movie.lookup(String(showtime.movieId));
    if (!movie) return res.status(409).json({ message: 'Phim không còn trong danh mục' });

    let totalPrice = 0;
    const invalidSeats = [];
    for (const seat of seatList) {
      const pos = parseSeat(seat);
      if (!pos || pos.rowIndex >= room.rows || pos.col < 1 || pos.col > room.cols ||
          pos.rowIndex * room.cols + pos.col > (room.capacity ?? room.rows * room.cols)) {
        invalidSeats.push(seat);
        continue;
      }
      totalPrice += room.vipRows.includes(pos.rowIndex) ? showtime.vipPrice : showtime.price;
    }
    if (invalidSeats.length > 0) {
      return res
        .status(400)
        .json({ message: 'Ghế không tồn tại trong phòng chiếu', invalidSeats });
    }

    const bookedSeats = await Booking.getBookedSeats(showtimeId);
    const conflictSeats = seatList.filter((s) => bookedSeats.includes(s));
    if (conflictSeats.length > 0) {
      return res.status(409).json({
        message: `Ghế ${conflictSeats.join(', ')} vừa có người đặt`,
        conflictSeats,
      });
    }

    try {
      const booking = await Booking.create({
        userId: req.user.id,
        showtimeId,
        phone: phone.trim(),
        snapshot: {
          cinemaId: cinema.id, cinemaName: cinema.name, roomName: room.name,
          movieId: showtime.movieId, movieTitle: movie.title, startTime: showtime.startTime,
          name: req.user.name, email: req.user.email,
        },
        seats: seatList,
        totalPrice,
      });
      return res.status(201).json(booking);
    } catch (err) {
      if (err.code === 11000) {
        const nowBooked = await Booking.getBookedSeats(showtimeId);
        const conflicts = seatList.filter((s) => nowBooked.includes(s));
        const conflictList = conflicts.length > 0 ? conflicts : seatList;
        return res.status(409).json({
          message: `Ghế ${conflictList.join(', ')} vừa có người đặt`,
          conflictSeats: conflictList,
        });
      }
      throw err;
    }
  } catch (err) {
    next(err);
  }
};

const ticketDetails = { path: 'showtimeId', populate: { path: 'roomId', select: 'name cinemaId' } };

const getMyTickets = async (req, res, next) => {
  try {
    const bookings = await Booking.find({ userId: req.user.id })
      .populate(ticketDetails)
      .sort({ createdAt: -1 });

    res.status(200).json(bookings);
  } catch (err) {
    next(err);
  }
};

const getAllBookings = async (req, res, next) => {
  try {
    // Retain the original array response for clients that omit pagination.
    const paged = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 50);
    if (![req.query.page, req.query.limit].every(v => v === undefined || (typeof v === 'string' && /^[1-9]\d*$/.test(v))) ||
        !Number.isSafeInteger((page - 1) * limit) || limit > 50) {
      return res.status(400).json({ message: 'Trang không hợp lệ hoặc giới hạn vượt quá 50' });
    }
    const bookings = await Booking.find().select('-phone -snapshot.email')
      .populate('userId', 'name email')
      .populate(ticketDetails)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(paged ? limit + 1 : limit);

    res.json(paged ? { items: bookings.slice(0, limit), page, hasNext: bookings.length > limit } : bookings);
  } catch (err) {
    next(err);
  }
};

const getRevenueStats = async (req, res, next) => {
  try {
    const totals = {
      revenue: { $sum: '$totalPrice' },
      tickets: { $sum: { $size: { $ifNull: ['$seats', []] } } },
    };
    const [stats] = await Booking.aggregate([
      { $match: { status: 'paid' } },
      { $facet: {
        summary: [{ $group: { _id: null, ...totals, count: { $sum: 1 } } }],
        revenueByDate: [
          { $group: {
            _id: { $dateToString: {
              date: { $ifNull: ['$createdAt', { $toDate: '$_id' }] },
              format: '%Y-%m-%d', timezone: 'Asia/Ho_Chi_Minh',
            } },
            ...totals,
          } },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, date: '$_id', revenue: 1, tickets: 1 } },
        ],
        revenueByMovie: [
          { $lookup: { from: Showtime.collection.name, localField: 'showtimeId', foreignField: '_id', as: 'slot' } },
          { $group: {
            _id: { $ifNull: ['$snapshot.movieId', { $arrayElemAt: ['$slot.movieId', 0] }, 'unknown'] },
            ...totals,
          } },
          { $sort: { revenue: -1 } },
          { $project: { _id: 0, movieId: '$_id', title: '$_id', revenue: 1, tickets: 1 } },
        ],
      } },
    ]);
    const summary = stats.summary[0];
    res.status(200).json({
      totalRevenue: summary?.revenue ?? 0,
      totalBookings: summary?.count ?? 0,
      totalTickets: summary?.tickets ?? 0,
      revenueByDate: stats.revenueByDate,
      revenueByMovie: stats.revenueByMovie,
    });
  } catch (err) {
    next(err);
  }
};

const cancelBooking = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ message: 'Không tìm thấy vé' });
    }

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy vé' });
    }

    if (booking.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Bạn không có quyền hủy vé này' });
    }
    if (booking.status === 'cancelled') {
      return res.status(400).json({ message: 'Vé này đã được hủy trước đó' });
    }

    const showtime = await Showtime.findById(booking.showtimeId);
    if (!showtime) {
      return res.status(404).json({ message: 'Không tìm thấy suất chiếu của vé' });
    }
    if (showtime.startTime.getTime() - Date.now() < CANCEL_LIMIT_MS) {
      return res
        .status(400)
        .json({ message: 'Chỉ được hủy vé trước giờ chiếu ít nhất 2 tiếng' });
    }

    const cancelled = await Booking.findOneAndUpdate(
      { _id: id, userId: req.user.id, status: 'paid' },
      { $set: { status: 'cancelled' } },
      { new: true }
    );
    if (!cancelled) return res.status(409).json({ message: 'Vé đã được xử lý' });

    res.status(200).json({ message: 'Hủy vé thành công', booking: cancelled });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createBooking,
  getMyTickets,
  getAllBookings,
  getRevenueStats,
  cancelBooking,
};
