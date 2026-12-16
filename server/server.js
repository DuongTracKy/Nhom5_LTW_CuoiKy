const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const errorHandler = require('./middleware/errorMiddleware');
const mongoose = require('mongoose');
const { connectDB, isDbConnected } = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const roomRoutes = require('./routes/roomRoutes');
const showtimeRoutes = require('./routes/showtimeRoutes');
const bookingRoutes = require('./routes/bookingRoutes');

const app = express();
const origins = (process.env.CLIENT_URL || '').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
app.use(cors({ origin: origins }));
app.use(express.json());

// Vercel loads this module directly, without running the local listener.
app.use('/api', async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  try {
    await connectDB();
  } catch {
    return res.status(503).json({ message: 'Cơ sở dữ liệu tạm thời không khả dụng' });
  }
  next();
});

app.use('/api/cinemas', require('./routes/cinemaRoutes'));
app.use('/api/movies', require('./routes/movieRoutes'));
app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/showtimes', showtimeRoutes);
app.use('/api/bookings', bookingRoutes);

app.get('/api/health', async (req, res) => {
  try {
    await mongoose.connection.db.command({ ping: 1 });
  } catch {
    return res.status(503).json({ message: 'Cơ sở dữ liệu tạm thời không khả dụng' });
  }
  res.status(200).json({ status: 'OK', message: 'Backend CGV Nhóm 5 đang hoạt động' });
});

app.use('/api', (req, res) => {
  res.status(404).json({ message: 'API route not found' });
});

app.use((err, req, res, next) => {
  if ((!isDbConnected() && !err.status) ||
      ['MongoNetworkError', 'MongoNetworkTimeoutError', 'MongoServerSelectionError',
        'MongoNotConnectedError', 'MongoTopologyClosedError'].includes(err.name)) {
    return res.status(503).json({ message: 'Cơ sở dữ liệu tạm thời không khả dụng' });
  }
  if (err.name === 'ValidationError' || err.name === 'CastError' || err.status === 400) {
    return res.status(400).json({ message: 'Dữ liệu không hợp lệ' });
  }
  next(err);
});

app.use(errorHandler);

const clientDist = path.resolve(__dirname, '../client/dist');
const clientIndexHtml = path.join(clientDist, 'index.html');

if (!process.env.VERCEL && fs.existsSync(clientIndexHtml)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    res.sendFile(clientIndexHtml);
  });
} else {
  app.get('/', (req, res) => {
    res.status(200).json({ status: 'OK', service: 'CGV Cinema API' });
  });
}

module.exports = app;
