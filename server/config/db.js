const mongoose = require('mongoose');

function getJwtSecret() {
  const key = process.env.JWT_SECRET?.trim();
  if (!key) throw new Error('Thiếu cấu hình JWT');
  return key;
}

// One initialization per warm Function, including index creation and seeding.
let initializing;
let ready = false;
mongoose.connection.on('disconnected', () => { ready = false; });

async function initialize() {
  getJwtSecret();
  const uri = process.env.MONGO_URI?.trim();
  if (!uri) throw new Error('Thiếu cấu hình MongoDB');
  const local = /^mongodb:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//.test(uri) &&
    process.env.NODE_ENV !== 'production' && !process.env.VERCEL_ENV && !process.env.VERCEL;
  if (mongoose.connection.readyState !== 1) {
    // Retire a disconnected driver's pool before starting another one.
    if (mongoose.connection.getClient()) await mongoose.disconnect();
    // A local standalone mongod may be stopped immediately after a write.
    const options = { serverSelectionTimeoutMS: 5000, maxPoolSize: 10 };
    if (local) options.writeConcern = { w: 1, j: true };
    await mongoose.connect(uri, options);
  }
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const Room = require('../models/Room');
  const indexes = await Room.listIndexes();
  if (indexes.some(i => i.unique && i.key.name && !i.key.cinemaId)) {
    console.warn('Chỉ mục tên phòng cũ còn hiệu lực. Cần kiểm tra trước khi dùng tên phòng trùng giữa các rạp.');
  }
  // Production and hosted Preview data are provisioned explicitly.
  if (local) {
    await require('../models/Cinema').seedDefaults();
  }
  if (mongoose.connection.readyState !== 1) throw new Error('MongoDB disconnected');
  ready = true;
}

function connectDB() {
  if (initializing) return initializing;
  if (isDbConnected()) return Promise.resolve();
  ready = false;
  initializing = initialize().finally(() => { initializing = undefined; });
  return initializing;
}

function isDbConnected() {
  return ready && mongoose.connection.readyState === 1;
}

module.exports = { connectDB, isDbConnected, getJwtSecret };
