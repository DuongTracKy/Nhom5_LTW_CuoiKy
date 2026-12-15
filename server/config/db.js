const mongoose = require('mongoose');

function getJwtSecret() {
  const key = process.env.JWT_SECRET?.trim();
  if (!key) throw new Error('Thiếu cấu hình JWT');
  return key;
}

async function connectDB() {
  getJwtSecret();
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
}

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = { connectDB, isDbConnected, getJwtSecret };
