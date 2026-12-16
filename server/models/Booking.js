const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    showtimeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Showtime',
      required: true,
    },
    seats: {
      type: [String], // ví dụ: ["F5", "F6"]
      validate: {
        validator: (arr) => arr.length > 0,
        message: 'Phải có ít nhất 1 ghế',
      },
    },
    // Optional on existing tickets. The API validates phone for new purchases.
    phone: String,
    snapshot: {
      cinemaId: String, cinemaName: String, roomName: String, movieId: String,
      movieTitle: String, startTime: Date, name: String, email: String,
    },
    totalPrice: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['paid', 'cancelled'],
      default: 'paid',
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

bookingSchema.index(
  { showtimeId: 1, seats: 1 },
  { unique: true, partialFilterExpression: { status: 'paid' } }
);

// Old tickets may use A01 or lower-case seats. Do not rewrite their original data.
bookingSchema.statics.canonicalSeat = function (value) {
  return String(value).trim().toUpperCase().replace(/^([A-Z])0+([1-9]\d*)$/, '$1$2');
};

bookingSchema.statics.getBookedSeats = async function (showtimeId) {
  const bookings = await this.find({ showtimeId, status: 'paid' }).select('seats');
  return bookings.flatMap((b) => b.seats.map(this.canonicalSeat));
};

bookingSchema.set('toJSON', {
  virtuals: true,
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Booking', bookingSchema);
