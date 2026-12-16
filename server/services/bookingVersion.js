const { createHash } = require('node:crypto');

// A change to another customer's seats must not invalidate an unrelated order.
module.exports = function bookingVersion(slot, room) {
  const fields = [
    slot.id, slot.movieId, slot.startTime, slot.price, slot.vipPrice,
    room.id, room.cinemaId, room.rows, room.cols, room.capacity ?? room.rows * room.cols, room.vipRows,
  ];
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
};
