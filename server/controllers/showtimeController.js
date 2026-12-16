const mongoose = require('mongoose');
const Showtime = require('../models/Showtime');
const Room = require('../models/Room');
const Booking = require('../models/Booking');

const Cinema = require('../models/Cinema');
const Movie = require('../models/Movie');
const { guard, slotKey, roomKey, movieKey } = require('../services/writeGuard');
const bookingVersion = require('../services/bookingVersion');
const CLEANUP_MINUTES = 15;

const getShowtimes = async (req, res, next) => {
  try {
    const { movieId, date, cinemaId } = req.query;

    const filter = {};
    if (typeof cinemaId === 'string' && cinemaId.trim()) {
      filter.roomId = { $in: await Room.find({ cinemaId: cinemaId.trim() }).distinct('_id') };
    }
    if (typeof movieId === 'string' && movieId.trim()) {
      filter.movieId = movieId.trim();
    }
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      const startOfDay = new Date(`${date.trim()}T00:00:00.000+07:00`);
      const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);
      filter.startTime = { $gte: startOfDay, $lt: endOfDay };
    }

    const docs = await Showtime.find(filter).populate('roomId').sort({ startTime: 1 });
    const showtimeIds = docs.map((d) => d._id);
    const paidBookings = showtimeIds.length
      ? await Booking.find({ showtimeId: { $in: showtimeIds }, status: 'paid' }).select('showtimeId seats')
      : [];

    const seatsByShowtime = new Map();
    for (const b of paidBookings) {
      const key = b.showtimeId.toString();
      const existing = seatsByShowtime.get(key) || [];
      existing.push(...b.seats.map(Booking.canonicalSeat));
      seatsByShowtime.set(key, existing);
    }

    const enriched = docs.map((doc) => {
      const obj = doc.toJSON();
      const populatedRoom = obj.roomId && typeof obj.roomId === 'object' ? obj.roomId : null;
      return {
        ...obj,
        roomId: populatedRoom ? populatedRoom.id || String(populatedRoom._id) : String(obj.roomId),
        room: populatedRoom,
        bookedSeats: seatsByShowtime.get(doc._id.toString()) || [],
      };
    });

    res.status(200).json(enriched);
  } catch (err) {
    next(err);
  }
};

const getShowtimeById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ message: 'Không tìm thấy suất chiếu' });
    }

    const showtime = await Showtime.findById(id);
    if (!showtime) {
      return res.status(404).json({ message: 'Không tìm thấy suất chiếu' });
    }

    const room = await Room.findById(showtime.roomId);
    if (!room) return res.status(404).json({ message: 'Phòng chiếu không còn tồn tại' });
    const bookedSeats = await Booking.getBookedSeats(id);

    res.status(200).json({ showtime, room, bookedSeats, version: bookingVersion(showtime, room) });
  } catch (err) {
    next(err);
  }
};

const createShowtime = async (req, res, next) => {
  try {
    const { movieId, roomId, startTime } = req.body;
    const price = Number(req.body.price);
    const vipPrice = req.body.vipPrice !== undefined ? Number(req.body.vipPrice) : price;

    if (typeof movieId !== 'string' || !movieId.trim() || typeof roomId !== 'string' || !roomId.trim()) {
      return res.status(400).json({ message: 'movieId hoặc roomId không hợp lệ' });
    }
    const movie = await Movie.lookup(movieId.trim());
    if (!movie) {
      return res.status(404).json({ message: 'Không tìm thấy phim' });
    }
    const duration = Number(movie.duration);
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
      return res.status(400).json({ message: 'Thời lượng phim không hợp lệ' });
    }
    const start = new Date(startTime);
    if (!startTime || Number.isNaN(start.getTime())) {
      return res.status(400).json({ message: 'Giờ bắt đầu (startTime) không hợp lệ' });
    }
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(vipPrice) || vipPrice < 0) {
      return res.status(400).json({ message: 'Giá vé phải là số không âm' });
    }

    const end = new Date(start.getTime() + (duration + CLEANUP_MINUTES) * 60000);

    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ message: 'roomId không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    if (!room) {
      return res.status(404).json({ message: 'Không tìm thấy phòng chiếu' });
    }

    if (!room.cinemaId || !(await Cinema.exists({ _id: room.cinemaId }))) {
      return res.status(400).json({ message: 'Cần gán rạp cho phòng trước khi xếp lịch' });
    }
    const overlap = await Showtime.findOne({
      roomId,
      startTime: { $lt: end },
      endTime: { $gt: start },
    });
    if (overlap) {
      return res.status(409).json({ message: 'Phòng chiếu bị trùng lịch' });
    }

    const showtime = await Showtime.create({
      movieId: movieId.trim(),
      roomId,
      startTime: start,
      endTime: end,
      price,
      vipPrice,
    });
    res.status(201).json({ ...showtime.toJSON(), room: room.toJSON(), bookedSeats: [] });
  } catch (err) {
    next(err);
  }
};

const updateShowtime = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { movieId, roomId, startTime } = req.body;
    const price = Number(req.body.price);
    const vipPrice = req.body.vipPrice !== undefined ? Number(req.body.vipPrice) : price;

    if (typeof movieId !== 'string' || !movieId.trim() || typeof roomId !== 'string' || !roomId.trim()) {
      return res.status(400).json({ message: 'movieId hoặc roomId không hợp lệ' });
    }
    const movie = await Movie.lookup(movieId.trim());
    if (!movie) {
      return res.status(404).json({ message: 'Không tìm thấy phim' });
    }
    const duration = Number(movie.duration);
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
      return res.status(400).json({ message: 'Thời lượng phim không hợp lệ' });
    }
    const start = new Date(startTime);
    if (!startTime || Number.isNaN(start.getTime())) {
      return res.status(400).json({ message: 'Giờ bắt đầu (startTime) không hợp lệ' });
    }
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(vipPrice) || vipPrice < 0) {
      return res.status(400).json({ message: 'Giá vé phải là số không âm' });
    }

    const end = new Date(start.getTime() + (duration + CLEANUP_MINUTES) * 60000);

    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(roomId)) {
      return res.status(404).json({ message: 'Không tìm thấy suất chiếu hoặc phòng chiếu' });
    }

    const showtime = await Showtime.findById(id);
    if (!showtime) {
      return res.status(404).json({ message: 'Không tìm thấy suất chiếu' });
    }

    const hasBookings = await Booking.exists({ showtimeId: id, status: 'paid' });
    if (hasBookings) {
      return res.status(400).json({ message: 'Suất chiếu đã có vé được đặt, không thể chỉnh sửa' });
    }

    const room = await Room.findById(roomId);
    if (!room) {
      return res.status(404).json({ message: 'Không tìm thấy phòng chiếu' });
    }

    if (!room.cinemaId || !(await Cinema.exists({ _id: room.cinemaId }))) {
      return res.status(400).json({ message: 'Cần gán rạp cho phòng trước khi xếp lịch' });
    }
    const overlap = await Showtime.findOne({
      _id: { $ne: id },
      roomId,
      startTime: { $lt: end },
      endTime: { $gt: start },
    });
    if (overlap) {
      return res.status(409).json({ message: 'Phòng chiếu bị trùng lịch' });
    }

    showtime.set({
      movieId: movieId.trim(),
      roomId,
      startTime: start,
      endTime: end,
      price,
      vipPrice,
    });
    await showtime.save();
    res.status(200).json({ ...showtime.toJSON(), room: room.toJSON(), bookedSeats: [] });
  } catch (err) {
    next(err);
  }
};

const deleteShowtime = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ message: 'Không tìm thấy suất chiếu' });
    }
    const showtime = await Showtime.findById(id);
    if (!showtime) {
      return res.status(404).json({ message: 'Không tìm thấy suất chiếu' });
    }
    if (await Booking.exists({ showtimeId: id, status: 'paid' })) {
      return res.status(400).json({ message: 'Suất chiếu đã có vé được đặt, không thể xóa' });
    }
    await showtime.deleteOne();
    res.status(200).json({ message: 'Đã xóa suất chiếu' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getShowtimes,
  getShowtimeById,
  createShowtime: guard(req => [roomKey(req.body.roomId), movieKey(req.body.movieId)], createShowtime),
  updateShowtime: guard(req => [
    slotKey(req.params.id), roomKey(req.body.roomId), movieKey(req.body.movieId),
  ], updateShowtime),
  deleteShowtime: guard(req => [slotKey(req.params.id)], deleteShowtime),
};
