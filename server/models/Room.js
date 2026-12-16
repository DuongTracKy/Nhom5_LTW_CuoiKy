const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema({
  // Legacy rooms may have no cinema until an administrator assigns one.
  cinemaId: { type: String, ref: 'Cinema' },
  name: {
    type: String,
    required: [true, 'Vui lòng nhập tên phòng'],
    trim: true,
  },
  capacity: {
    type: Number,
    validate: function (n) {
      return Number.isInteger(n) && n > (this.rows - 1) * this.cols && n <= this.rows * this.cols;
    },
  },
  rows: {
    type: Number,
    required: [true, 'Vui lòng nhập số hàng ghế'],
    min: [1, 'Số hàng tối thiểu là 1'],
    max: [26, 'Số hàng tối đa là 26 (A-Z)'],
    validate: { validator: Number.isInteger, message: 'Số hàng phải là số nguyên' },
  },
  cols: {
    type: Number,
    required: [true, 'Vui lòng nhập số ghế mỗi hàng'],
    min: [1, 'Số ghế mỗi hàng tối thiểu là 1'],
    max: [30, 'Số ghế mỗi hàng tối đa là 30'],
    validate: { validator: Number.isInteger, message: 'Số ghế mỗi hàng phải là số nguyên' },
  },

  vipRows: {
    type: [Number],
    default: [],
    validate: {
      validator: function (arr) {
        return arr.every((r) => Number.isInteger(r) && r >= 0 && r < this.rows);
      },
      message: 'vipRows chứa hàng không tồn tại trong phòng',
    },
  },
});

roomSchema.index({ cinemaId: 1, name: 1 }, { unique: true });

roomSchema.set('toJSON', {
  virtuals: true,
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Room', roomSchema);
