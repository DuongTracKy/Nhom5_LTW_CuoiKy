const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');

// MongoDB's unique _id serializes conflicting operations across API processes,
// including standalone MongoDB. Do not expire a lock while its writer may still run.
const Guard = mongoose.model('WriteGuard', new mongoose.Schema({
  _id: String, owner: String, acquiredAt: Date,
}, { bufferCommands: false }));
const roomKey = id => 'room:' + String(id).toLowerCase();
const slotKey = id => 'slot:' + String(id).toLowerCase();
const movieKey = id => 'movie:' + String(id).trim();

function guard(keys, handler) {
  return async (req, res, next) => {
    // Send the HTTP result only after release, including for nested guards.
    let send;
    let status = 200;
    const reply = {
      status(code) { status = code; return this; },
      json(body) { send = () => res.status(status).json(body); },
      end() { send = () => res.status(status).end(); },
    };
    const owner = randomUUID();
    const acquired = [];
    const deadline = Date.now() + 5000;
    try {
      // Stable order prevents circular waits. Booking takes the slot before
      // resolving its room. All schedule edits take the slot before the room too.
      for (const key of [...new Set(keys(req))]) {
        for (;;) {
          try {
            await Guard.collection.insertOne({ _id: key, owner, acquiredAt: new Date() },
              { writeConcern: { w: 'majority' } });
            acquired.push(key);
            break;
          } catch (err) {
            if (err.code !== 11000) throw err;
            if (Date.now() >= deadline) {
              throw Object.assign(new Error('Dữ liệu đang được cập nhật'), { busy: true });
            }
            await sleep(10 + Math.random() * 30);
          }
        }
      }
      await handler(req, reply, err => { send = () => next(err); });
    } catch (err) {
      if (err.busy) reply.status(503).json({ message: 'Dữ liệu đang được cập nhật, vui lòng thử lại' });
      else send = () => next(err);
    } finally {
      if (acquired.length) {
        try {
          await Guard.collection.deleteMany({ owner, _id: { $in: acquired } },
            { writeConcern: { w: 'majority' } });
        } catch {
          console.error('Không thể giải phóng khóa ghi MongoDB. Cần kiểm tra writeguards.');
        }
      }
    }
    if (send) send();
  };
}

const cinemaKey = id => 'cinema:' + String(id).trim();
module.exports = { guard, roomKey, slotKey, movieKey, cinemaKey };
